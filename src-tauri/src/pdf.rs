//! Image → PDF writer and PDF → image renderer (pure Rust via hayro).

use crate::error::AppError;
use crate::i18n::{is_english, tr};
use crate::imaging::{encode_image_to_file, encode_jpeg, encode_png, fit_width, is_high_bit_depth, rgba_planes};
use crate::types::{OutputFile, Settings};
use hayro::hayro_interpret::InterpreterSettings;
use hayro::hayro_syntax::page::Page;
use hayro::hayro_syntax::{LoadPdfError, Pdf};
use hayro::vello_cpu::color::palette::css::WHITE;
use hayro::{render, PixmapSettings, RenderCache, RenderSettings};
use image::DynamicImage;
use std::io::Write;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::time::Duration;

/// PDF pages can be at most 200 inches (14400 points) per side.
const PDF_MAX_PAGE_SIDE: f64 = 14_400.0;
/// Image PDFs use the same 288 dpi as the default PDF render scale, so a round trip keeps every pixel.
const PDF_POINTS_PER_PIXEL: f64 = 72.0 / 288.0;

const PASSWORD_MESSAGE: &str =
    "Das PDF ist passwortgeschützt. Entferne den Schutz und versuche es erneut.";
const PASSWORD_MESSAGE_EN: &str =
    "The PDF is password-protected. Remove the protection and try again.";
const PDF_BROKEN_MESSAGE: &str =
    "Das PDF konnte nicht in Bilder umgewandelt werden. Möglicherweise ist es beschädigt.";
const PDF_BROKEN_MESSAGE_EN: &str =
    "The PDF could not be converted to images. It may be damaged.";

fn password_message() -> &'static str {
    tr(PASSWORD_MESSAGE, PASSWORD_MESSAGE_EN)
}

fn pdf_broken_message() -> &'static str {
    tr(PDF_BROKEN_MESSAGE, PDF_BROKEN_MESSAGE_EN)
}

fn deflate(data: &[u8]) -> Result<Vec<u8>, AppError> {
    let mut encoder = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::new(6));
    encoder
        .write_all(data)
        .map_err(|error| AppError::other(error.to_string()))?;
    encoder
        .finish()
        .map_err(|error| AppError::other(error.to_string()))
}

fn pdf_text_string(text: &str) -> String {
    let is_ascii_printable = text.chars().all(|c| (0x20..=0x7e).contains(&(c as u32)));
    if is_ascii_printable {
        let mut out = String::from("(");
        for c in text.chars() {
            match c {
                '\\' => out.push_str("\\\\"),
                '(' => out.push_str("\\("),
                ')' => out.push_str("\\)"),
                _ => out.push(c),
            }
        }
        out.push(')');
        out
    } else {
        let mut out = String::from("<FEFF");
        for unit in text.encode_utf16() {
            out.push_str(&format!("{unit:04X}"));
        }
        out.push('>');
        out
    }
}

fn format_number(value: f64) -> String {
    let text = format!("{value:.6}");
    let trimmed = text.trim_end_matches('0').trim_end_matches('.');
    if trimmed.is_empty() || trimmed == "-0" {
        "0".to_string()
    } else {
        trimmed.to_string()
    }
}

fn stream_object(dict_entries: &str, data: &[u8]) -> Vec<u8> {
    let mut object = Vec::with_capacity(data.len() + 128);
    object.extend_from_slice(
        format!("<< {dict_entries} /Length {} >>\nstream\n", data.len()).as_bytes(),
    );
    object.extend_from_slice(data);
    object.extend_from_slice(b"\nendstream");
    object
}

fn image_object(
    width: u32,
    height: u32,
    bits: u8,
    jpeg: Option<&[u8]>,
    rgb_flate: Option<&[u8]>,
    has_smask: bool,
    color_space: &str,
) -> Vec<u8> {
    let mut entries = format!(
        "/Type /XObject /Subtype /Image /Width {width} /Height {height} /ColorSpace {color_space} /BitsPerComponent {bits}"
    );
    match (jpeg, rgb_flate) {
        (Some(data), _) => {
            entries.push_str(" /Filter /DCTDecode");
            stream_object(&entries, data)
        }
        (None, Some(data)) => {
            entries.push_str(" /Filter /FlateDecode");
            if has_smask {
                entries.push_str(" /SMask 7 0 R");
            }
            stream_object(&entries, data)
        }
        (None, None) => {
            entries.push_str(" /Filter /FlateDecode");
            if has_smask {
                entries.push_str(" /SMask 7 0 R");
            }
            stream_object(&entries, &[])
        }
    }
}

fn assemble_pdf(mut objects: Vec<Vec<u8>>) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend_from_slice(b"%PDF-1.7\n%\xE2\xE3\xCF\xD3\n");
    let mut offsets = Vec::with_capacity(objects.len());
    for (index, object) in objects.drain(..).enumerate() {
        offsets.push(out.len());
        out.extend_from_slice(format!("{} 0 obj\n", index + 1).as_bytes());
        out.extend_from_slice(&object);
        out.extend_from_slice(b"\nendobj\n");
    }
    let xref_offset = out.len();
    let size = offsets.len() + 1;
    out.extend_from_slice(format!("xref\n0 {size}\n0000000000 65535 f \n").as_bytes());
    for offset in offsets {
        out.extend_from_slice(format!("{offset:010} 00000 n \n").as_bytes());
    }
    out.extend_from_slice(
        format!(
            "trailer\n<< /Size {size} /Root 1 0 R /Info 6 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n"
        )
        .as_bytes(),
    );
    out
}

/// Build a single-page PDF from an image at 288 dpi, so a 4x PDF render restores
/// the original pixel dimensions. Raw JPEG data is embedded unchanged when possible,
/// JPEG inputs that need rotation/resize are re-encoded at the chosen quality, and
/// PNG/other non-alpha images are stored losslessly with Flate.
pub fn write_image_pdf(
    image: &DynamicImage,
    has_alpha: bool,
    icc_profile: Option<&[u8]>,
    input_is_jpeg: bool,
    raw_jpeg: Option<&[u8]>,
    settings: &Settings,
    title: &str,
    destination: &Path,
) -> Result<(), AppError> {
    let resized = fit_width(image, settings.max_width);
    let source = resized.as_ref().unwrap_or(image);
    let image_width = source.width();
    let image_height = source.height();
    let quality = settings.quality.clamp(1, 100);

    let page_scale = PDF_POINTS_PER_PIXEL
        .min(PDF_MAX_PAGE_SIDE / f64::from(image_width))
        .min(PDF_MAX_PAGE_SIDE / f64::from(image_height));
    let page_width = (f64::from(image_width) * page_scale).max(3.0);
    let page_height = (f64::from(image_height) * page_scale).max(3.0);

    let content = format!(
        "q\n{} 0 0 {} 0 0 cm\n/Im0 Do\nQ\n",
        format_number(page_width),
        format_number(page_height)
    );

    let mut objects: Vec<Vec<u8>> = Vec::with_capacity(7);
    objects.push(b"<< /Type /Catalog /Pages 2 0 R >>".to_vec());
    objects.push(b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>".to_vec());
    objects.push(
        format!(
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {} {}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>",
            format_number(page_width),
            format_number(page_height)
        )
        .into_bytes(),
    );

    // Raw JPEG data is embedded unchanged, so colour space and ICC profile must
    // match its samples: grayscale JPEGs use DeviceGray, colour JPEGs DeviceRGB or ICCBased.
    let icc = icc_profile.filter(|profile| !profile.is_empty());
    let raw_gray = !has_alpha
        && raw_jpeg.is_some()
        && matches!(source, DynamicImage::ImageLuma8(_));
    let components: u8 = if raw_gray { 1 } else { 3 };
    let icc_object_number = if has_alpha { 8 } else { 7 };
    let color_space = if icc.is_some() {
        format!("[/ICCBased {icc_object_number} 0 R]")
    } else if raw_gray {
        "/DeviceGray".to_string()
    } else {
        "/DeviceRGB".to_string()
    };

    let wide = is_high_bit_depth(source);
    let wide_alpha = || -> Result<(u32, u32, Vec<u8>, Vec<u8>), AppError> {
        let rgba = source.to_rgba16();
        let width = rgba.width();
        let height = rgba.height();
        let mut rgb = Vec::with_capacity((width as usize) * (height as usize) * 6);
        let mut alpha = Vec::with_capacity((width as usize) * (height as usize) * 2);
        for pixel in rgba.pixels() {
            for channel in 0..3 {
                rgb.extend_from_slice(&pixel[channel].to_be_bytes());
            }
            alpha.extend_from_slice(&pixel[3].to_be_bytes());
        }
        Ok((width, height, rgb, alpha))
    };
    let (image_obj, alpha_obj) = if has_alpha {
        let (width, height, rgb, alpha, bits) = if wide {
            let (width, height, rgb, alpha) = wide_alpha()?;
            (width, height, rgb, alpha, 16)
        } else {
            let (width, height, rgb, alpha) = rgba_planes(source);
            (width, height, rgb, alpha, 8)
        };
        let rgb_compressed = deflate(&rgb)?;
        let alpha_compressed = deflate(&alpha)?;
        let image_obj = image_object(
            width,
            height,
            bits,
            None,
            Some(&rgb_compressed),
            true,
            &color_space,
        );
        let alpha_entries = format!(
            "/Type /XObject /Subtype /Image /Width {width} /Height {height} /ColorSpace /DeviceGray /BitsPerComponent {bits} /Filter /FlateDecode"
        );
        let alpha_obj = stream_object(&alpha_entries, &alpha_compressed);
        (image_obj, Some(alpha_obj))
    } else if let Some(raw) = raw_jpeg {
        (
            image_object(
                image_width,
                image_height,
                8,
                Some(raw),
                None,
                false,
                &color_space,
            ),
            None,
        )
    } else if input_is_jpeg {
        let jpeg = encode_jpeg(source, quality, icc)?;
        (
            image_object(
                image_width,
                image_height,
                8,
                Some(&jpeg),
                None,
                false,
                &color_space,
            ),
            None,
        )
    } else if wide {
        let rgb = source.to_rgb16();
        let mut raw = Vec::with_capacity((image_width as usize) * (image_height as usize) * 6);
        for pixel in rgb.pixels() {
            for channel in 0..3 {
                raw.extend_from_slice(&pixel[channel].to_be_bytes());
            }
        }
        let compressed = deflate(&raw)?;
        (
            image_object(
                image_width,
                image_height,
                16,
                None,
                Some(&compressed),
                false,
                &color_space,
            ),
            None,
        )
    } else {
        let rgb = source.to_rgb8();
        let compressed = deflate(rgb.as_raw())?;
        (
            image_object(
                image_width,
                image_height,
                8,
                None,
                Some(&compressed),
                false,
                &color_space,
            ),
            None,
        )
    };
    objects.push(image_obj);
    objects.push(stream_object("", content.as_bytes()));
    objects.push(
        format!(
            "<< /Title {} /Creator (Converter) /Producer (Converter) >>",
            pdf_text_string(title)
        )
        .into_bytes(),
    );
    if let Some(alpha) = alpha_obj {
        objects.push(alpha);
    }
    if let Some(icc) = icc {
        let compressed = deflate(icc)?;
        let alternate = if components == 1 {
            "/DeviceGray"
        } else {
            "/DeviceRGB"
        };
        let entries = format!("/N {components} /Alternate {alternate} /Filter /FlateDecode");
        objects.push(stream_object(&entries, &compressed));
    }

    let bytes = assemble_pdf(objects);
    std::fs::write(destination, bytes).map_err(|error| AppError::other(error.to_string()))
}

/// True when the raw PDF bytes contain an `/Encrypt` name token.
fn mentions_encryption(bytes: &[u8]) -> bool {
    const NEEDLE: &[u8] = b"/Encrypt";
    bytes
        .windows(NEEDLE.len())
        .enumerate()
        .any(|(index, window)| {
            window == NEEDLE
                && bytes.get(index + NEEDLE.len()).is_none_or(|byte| {
                    byte.is_ascii_whitespace() || matches!(byte, b'<' | b'[' | b'(' | b'/' | b'%')
                })
        })
}

/// Map a hayro load error to a user message. Some encrypted PDFs fail
/// as `Invalid` inside hayro (for example pdf.js `encrypted-attachment.pdf`), so
/// an unreadable file with an `/Encrypt` entry is reported as password-protected.
fn classify_pdf_load_error(error: LoadPdfError, encrypted_hint: bool) -> AppError {
    match error {
        LoadPdfError::Decryption(_) => AppError::user(password_message()),
        LoadPdfError::Invalid if encrypted_hint => AppError::user(password_message()),
        LoadPdfError::Invalid => AppError::user(pdf_broken_message()),
    }
}

fn render_pdf_page<'a>(
    page: &'a Page<'a>,
    cache: &RenderCache<'a>,
    interpreter: &InterpreterSettings,
    render_settings: &RenderSettings,
    pixmap_settings: &PixmapSettings,
) -> Result<DynamicImage, AppError> {
    let rendered = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        render(page, cache, interpreter, render_settings, pixmap_settings)
    }))
    .map_err(|_| AppError::user(pdf_broken_message()))?;
    let width = u32::from(rendered.width());
    let height = u32::from(rendered.height());
    if width == 0 || height == 0 {
        return Err(AppError::user(pdf_broken_message()));
    }
    let image = image::RgbaImage::from_raw(width, height, rendered.data_as_u8_slice().to_vec())
        .ok_or_else(|| AppError::user(pdf_broken_message()))?;
    Ok(DynamicImage::ImageRgba8(image))
}

/// Render every PDF page to an image file in `out_dir`.
pub fn convert_pdf_to_images(
    input_path: &Path,
    target: &str,
    settings: &Settings,
    base_name: &str,
    out_dir: &Path,
    progress: &dyn Fn(u8, Option<&str>),
) -> Result<(Vec<OutputFile>, String), AppError> {
    progress(6, Some("PDF wird geöffnet…"));

    let bytes = std::fs::read(input_path).map_err(|error| AppError::other(error.to_string()))?;
    let encrypted_hint = mentions_encryption(&bytes);
    let pdf = match Pdf::new(bytes) {
        Ok(pdf) => pdf,
        Err(error) => return Err(classify_pdf_load_error(error, encrypted_hint)),
    };

    let total = pdf.pages().len();
    if total == 0 {
        return Err(AppError::user(tr(
            "Das PDF enthält keine Seiten.",
            "The PDF has no pages.",
        )));
    }

    let scale = f32::from(settings.pdf_scale.clamp(1, 4));
    let pad = std::cmp::max(2, total.to_string().len());
    let interpreter = InterpreterSettings::default();
    let render_settings = RenderSettings::default();
    let pixmap_settings = PixmapSettings {
        x_scale: scale,
        y_scale: scale,
        bg_color: WHITE,
    };
    let page_label = |page_number: usize| -> Option<String> {
        if total > 1 {
            Some(if is_english() {
                format!("Page {page_number} of {total}")
            } else {
                format!("Seite {page_number} von {total}")
            })
        } else {
            None
        }
    };
    let progress_for = |finished: usize| -> u8 {
        (8.0 + (finished as f64 / total as f64) * 88.0)
            .round()
            .clamp(0.0, 100.0) as u8
    };

    let finish_page = |index: usize, dynamic: &DynamicImage| -> Result<OutputFile, AppError> {
        let page_number = index + 1;
        let suffix = if total > 1 {
            format!("-{page_number:0pad$}")
        } else {
            String::new()
        };
        let output_name = format!("{base_name}{suffix}.{target}");
        let destination = out_dir.join(&output_name);

        if target == "png" && settings.max_width.is_none() {
            let bytes = encode_png(dynamic, false, None)?;
            std::fs::write(&destination, bytes)
                .map_err(|error| AppError::other(error.to_string()))?;
        } else {
            encode_image_to_file(dynamic, false, None, target, settings, &destination, out_dir)?;
        }

        let size = std::fs::metadata(&destination)
            .map_err(|error| AppError::other(error.to_string()))?
            .len();
        Ok(OutputFile {
            name: output_name,
            path: destination.to_string_lossy().to_string(),
            size,
        })
    };

    let cores = std::thread::available_parallelism()
        .map(|count| count.get())
        .unwrap_or(1);
    let worker_count = (cores / 2).clamp(1, 4).min(total);
    let mut outputs: Vec<OutputFile> = Vec::with_capacity(total);

    if worker_count <= 1 {
        let pages = pdf.pages();
        let cache = RenderCache::new();
        for index in 0..total {
            crate::convert::ensure_not_cancelled()?;
            let dynamic = render_pdf_page(
                &pages[index],
                &cache,
                &interpreter,
                &render_settings,
                &pixmap_settings,
            )?;
            outputs.push(finish_page(index, &dynamic)?);
            let finished = index + 1;
            progress(progress_for(finished), page_label(finished).as_deref());
        }
    } else {
        enum PageMessage {
            Finished(usize, Result<OutputFile, AppError>),
            WorkerDone,
        }
        let (sender, receiver) = mpsc::channel::<PageMessage>();
        let next_page = AtomicUsize::new(0);
        let stop = AtomicBool::new(false);
        let mut slots: Vec<Option<Result<OutputFile, AppError>>> =
            (0..total).map(|_| None).collect();

        std::thread::scope(|scope| {
            for _ in 0..worker_count {
                let sender = sender.clone();
                let pdf = &pdf;
                let finish_page = &finish_page;
                let interpreter = &interpreter;
                let render_settings = &render_settings;
                let pixmap_settings = &pixmap_settings;
                let next_page = &next_page;
                let stop = &stop;
                scope.spawn(move || {
                    let pages = pdf.pages();
                    let cache = RenderCache::new();
                    loop {
                        if stop.load(Ordering::Relaxed) || crate::convert::is_cancelled() {
                            break;
                        }
                        let index = next_page.fetch_add(1, Ordering::Relaxed);
                        if index >= total {
                            break;
                        }
                        let result = render_pdf_page(
                            &pages[index],
                            &cache,
                            interpreter,
                            render_settings,
                            pixmap_settings,
                        )
                        .and_then(|dynamic| finish_page(index, &dynamic));
                        let failed = result.is_err();
                        if sender.send(PageMessage::Finished(index, result)).is_err() {
                            break;
                        }
                        if failed {
                            break;
                        }
                    }
                    let _ = sender.send(PageMessage::WorkerDone);
                });
            }
            drop(sender);

            let mut workers_left = worker_count;
            let mut finished = 0usize;
            let mut last_progress = 6u8;
            while workers_left > 0 {
                if crate::convert::is_cancelled() {
                    stop.store(true, Ordering::Relaxed);
                }
                match receiver.recv_timeout(Duration::from_millis(100)) {
                    Ok(PageMessage::Finished(index, result)) => {
                        let failed = result.is_err();
                        slots[index] = Some(result);
                        finished += 1;
                        let value = progress_for(finished);
                        if value > last_progress {
                            last_progress = value;
                            progress(value, page_label(finished).as_deref());
                        }
                        if failed {
                            stop.store(true, Ordering::Relaxed);
                        }
                    }
                    Ok(PageMessage::WorkerDone) => workers_left -= 1,
                    Err(RecvTimeoutError::Timeout) => {}
                    Err(RecvTimeoutError::Disconnected) => break,
                }
            }
        });

        if crate::convert::is_cancelled() {
            crate::convert::ensure_not_cancelled()?;
        }
        let mut first_error: Option<AppError> = None;
        for slot in slots {
            match slot {
                Some(Ok(output)) => outputs.push(output),
                Some(Err(error)) => {
                    if first_error.is_none() {
                        first_error = Some(error);
                    }
                }
                None => {}
            }
        }
        if let Some(error) = first_error {
            return Err(error);
        }
        if outputs.len() != total {
            return Err(AppError::user(pdf_broken_message()));
        }
    }

    progress(100, None);
    let meta = format!(
        "{total} {}",
        if total == 1 {
            tr("Seite", "page")
        } else {
            tr("Seiten", "pages")
        }
    );
    Ok((outputs, meta))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quotes_pdf_strings() {
        assert_eq!(pdf_text_string("Bild (1)"), "(Bild \\(1\\))");
        assert!(pdf_text_string("Größe").starts_with("<FEFF"));
    }

    #[test]
    fn formats_numbers_compactly() {
        assert_eq!(format_number(595.28), "595.28");
        assert_eq!(format_number(0.0), "0");
        assert_eq!(format_number(12.500000), "12.5");
    }

    #[test]
    fn classifies_encrypted_pdfs_as_password_protected() {
        let encrypted = include_bytes!("../tests/fixtures/encrypted-attachment.pdf");
        let error = match Pdf::new(encrypted.to_vec()) {
            Ok(_) => panic!("encrypted fixture without password must fail"),
            Err(error) => error,
        };
        match classify_pdf_load_error(error, mentions_encryption(encrypted)) {
            AppError::User(message) => assert_eq!(message, PASSWORD_MESSAGE),
            other => panic!("unexpected error classification: {other:?}"),
        }
        match classify_pdf_load_error(
            LoadPdfError::Decryption(hayro::hayro_syntax::DecryptionError::UnsupportedAlgorithm),
            false,
        ) {
            AppError::User(message) => assert_eq!(message, PASSWORD_MESSAGE),
            other => panic!("unexpected error classification: {other:?}"),
        }
        match classify_pdf_load_error(LoadPdfError::Invalid, false) {
            AppError::User(message) => assert_eq!(message, PDF_BROKEN_MESSAGE),
            other => panic!("unexpected error classification: {other:?}"),
        }
        assert!(mentions_encryption(b"trailer << /Encrypt 12 0 R >>"));
        assert!(!mentions_encryption(b"trailer << /Encrypted false >>"));
    }

    fn multipage_pdf(pages: usize) -> Vec<u8> {
        const COLORS: [(u8, u8, u8); 5] = [
            (255, 0, 0),
            (0, 255, 0),
            (0, 0, 255),
            (255, 255, 0),
            (255, 0, 255),
        ];
        let mut objects: Vec<Vec<u8>> = Vec::new();
        objects.push(b"<< /Type /Catalog /Pages 2 0 R >>".to_vec());
        let kids = (0..pages)
            .map(|index| format!("{} 0 R", index + 3))
            .collect::<Vec<_>>()
            .join(" ");
        objects.push(format!("<< /Type /Pages /Kids [{kids}] /Count {pages} >>").into_bytes());
        let content_start = pages + 3;
        for index in 0..pages {
            objects.push(
                format!(
                    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 64 64] /Contents {} 0 R >>",
                    content_start + index
                )
                .into_bytes(),
            );
        }
        for index in 0..pages {
            let (red, green, blue) = COLORS[index % COLORS.len()];
            let content = format!(
                "{:.4} {:.4} {:.4} rg 0 0 64 64 re f",
                red as f64 / 255.0,
                green as f64 / 255.0,
                blue as f64 / 255.0
            );
            objects.push(stream_object("", content.as_bytes()));
        }

        let mut out = Vec::new();
        out.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
        let mut offsets = Vec::with_capacity(objects.len());
        for (index, object) in objects.iter().enumerate() {
            offsets.push(out.len());
            out.extend_from_slice(format!("{} 0 obj\n", index + 1).as_bytes());
            out.extend_from_slice(object);
            out.extend_from_slice(b"\nendobj\n");
        }
        let xref_offset = out.len();
        let size = offsets.len() + 1;
        out.extend_from_slice(format!("xref\n0 {size}\n0000000000 65535 f \n").as_bytes());
        for offset in offsets {
            out.extend_from_slice(format!("{offset:010} 00000 n \n").as_bytes());
        }
        out.extend_from_slice(
            format!(
                "trailer\n<< /Size {size} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n"
            )
            .as_bytes(),
        );
        out
    }

    #[test]
    fn renders_multipage_pdf_outputs_in_page_order() {
        let dir = std::env::temp_dir().join(format!(
            "converter-pdf-pages-test-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        let out_dir = dir.join("out");
        std::fs::create_dir_all(&out_dir).expect("create output dir");
        let input = dir.join("mehrseitig.pdf");
        std::fs::write(&input, multipage_pdf(5)).expect("write pdf");

        let progress = std::sync::Mutex::new(Vec::new());
        let (outputs, _) = convert_pdf_to_images(
            &input,
            "png",
            &Settings::default(),
            "seite",
            &out_dir,
            &|value, label| {
                progress
                    .lock()
                    .expect("progress lock")
                    .push((value, label.map(str::to_string)));
            },
        )
        .expect("convert multipage pdf");

        let expected_colors = [
            [255u8, 0, 0],
            [0, 255, 0],
            [0, 0, 255],
            [255, 255, 0],
            [255, 0, 255],
        ];
        assert_eq!(outputs.len(), 5);
        for (index, output) in outputs.iter().enumerate() {
            let expected = format!("seite-{:02}.png", index + 1);
            assert_eq!(output.name, expected);
            let bytes = std::fs::read(&output.path).expect("read page png");
            assert!(bytes.starts_with(&[0x89, 0x50, 0x4e, 0x47]));
            assert_eq!(output.size, bytes.len() as u64);
            let decoded = image::load_from_memory(&bytes)
                .expect("decode output page")
                .to_rgb8();
            let pixel = decoded.get_pixel(decoded.width() / 2, decoded.height() / 2).0;
            let channels = expected_colors[index];
            for channel in 0..3 {
                let high = channels[channel] > 128;
                if high {
                    assert!(pixel[channel] > 200, "page {} pixel {:?}", index + 1, pixel);
                } else {
                    assert!(pixel[channel] < 55, "page {} pixel {:?}", index + 1, pixel);
                }
            }
        }
        let events = progress.into_inner().expect("progress into inner");
        assert!(events.iter().any(|(value, _)| *value == 100));
        assert!(events.windows(2).all(|pair| pair[0].0 <= pair[1].0));

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn reports_pdf_page_write_errors() {
        let dir = std::env::temp_dir().join(format!(
            "converter-pdf-write-error-test-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("create test dir");
        let input = dir.join("mehrseitig.pdf");
        std::fs::write(&input, multipage_pdf(5)).expect("write pdf");
        let not_a_folder = dir.join("kein-ordner");
        std::fs::write(&not_a_folder, b"x").expect("write blocker file");

        let result = convert_pdf_to_images(
            &input,
            "png",
            &Settings::default(),
            "seite",
            &not_a_folder,
            &|_, _| {},
        );
        assert!(result.is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn embeds_icc_profiles_as_icc_based_color_space() {
        let dir = std::env::temp_dir().join(format!(
            "converter-pdf-test-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("create test dir");
        let destination = dir.join("icc.pdf");
        let image = DynamicImage::ImageRgb8(image::RgbImage::from_pixel(
            2,
            2,
            image::Rgb([10, 20, 30]),
        ));
        write_image_pdf(
            &image,
            false,
            Some(b"ICC-TEST-PROFILE"),
            false,
            None,
            &Settings::default(),
            "test",
            &destination,
        )
        .expect("write pdf");
        let bytes = std::fs::read(&destination).expect("read pdf");
        assert!(bytes.windows(10).any(|window| window == b"/ICCBased "));
        assert!(bytes.windows(6).any(|window| window == b"/N 3 /"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn embeds_grayscale_jpeg_unchanged_with_device_gray() {
        let dir = std::env::temp_dir().join(format!(
            "converter-pdf-gray-test-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("create test dir");
        let destination = dir.join("gray.pdf");
        let gray = image::GrayImage::from_pixel(4, 4, image::Luma([128]));
        let mut jpeg = Vec::new();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 90)
            .encode(gray.as_raw(), 4, 4, image::ExtendedColorType::L8)
            .expect("encode grayscale jpeg");
        write_image_pdf(
            &DynamicImage::ImageLuma8(gray),
            false,
            None,
            true,
            Some(&jpeg),
            &Settings::default(),
            "grau",
            &destination,
        )
        .expect("write pdf");
        let bytes = std::fs::read(&destination).expect("read pdf");
        assert!(bytes
            .windows(b"/ColorSpace /DeviceGray".len())
            .any(|window| window == b"/ColorSpace /DeviceGray"));
        assert!(bytes.windows(jpeg.len()).any(|window| window == jpeg.as_slice()));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
