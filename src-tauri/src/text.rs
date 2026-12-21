//! Text and document conversion, ported from `mini-converter/src/main/convert/text.ts`.

use crate::data::decode_text_bytes;
use crate::entities;
use crate::error::AppError;
use crate::i18n::tr;
use crate::names::natural_compare;
use crate::zip::read_zip;
use encoding_rs::WINDOWS_1252;
use regex::{Captures, Regex};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

fn re(pattern: &str) -> Regex {
    Regex::new(pattern).expect("valid regex")
}

fn tidy(text: &str) -> String {
    let mut cleaned = text.replace("\r\n", "\n").replace('\r', "\n");
    cleaned = re(r"[ \t]+\n").replace_all(&cleaned, "\n").into_owned();
    cleaned = re(r"\n{3,}").replace_all(&cleaned, "\n\n").into_owned();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        String::new()
    } else {
        format!("{trimmed}\n")
    }
}

fn html_to_text(html: &str) -> String {
    let mut text = re(r"(?s)<!--.*?-->").replace_all(html, "").into_owned();
    for tag in ["script", "style", "head"] {
        let pattern = format!(r"(?is)<{tag}\b[^>]*>.*?</{tag}\s*>");
        text = re(&pattern).replace_all(&text, "").into_owned();
    }
    text = re(r"(?i)<br\s*/?>").replace_all(&text, "\n").into_owned();
    text = re(r"(?i)</t[dh]>").replace_all(&text, "\t").into_owned();
    text = re(r"(?i)<li[^>]*>").replace_all(&text, "- ").into_owned();
    text = re(r"(?i)</(p|div|h[1-6]|li|tr|section|article|blockquote|pre|table|ul|ol|dt|dd)>")
        .replace_all(&text, "\n")
        .into_owned();
    text = re(r"(?i)<hr\s*/?>").replace_all(&text, "\n").into_owned();
    text = re(r"<[^>]+>").replace_all(&text, "").into_owned();
    tidy(&entities::decode_html(&text))
}

fn docx_to_text(xml: &str) -> String {
    let paragraphs: Vec<String> = xml
        .split("</w:p>")
        .map(|paragraph| {
            let mut text = paragraph.replace("<w:tab/>", "\t");
            text = re(r"<w:(?:br|cr)/>(?:</w:r>)?").replace_all(&text, "\n").into_owned();
            text = re(r"<[^>]+>").replace_all(&text, "").into_owned();
            entities::decode_html(&text)
        })
        .collect();
    tidy(&paragraphs.join("\n"))
}

fn odt_to_text(xml: &str) -> String {
    let mut text = xml
        .replace("<text:line-break/>", "\n")
        .replace("<text:tab/>", "\t")
        .replace("<text:s/>", " ")
        .replace("</text:p>", "\n")
        .replace("</text:h>", "\n");
    for tag in ["script", "style"] {
        let pattern = format!(r"(?is)<{tag}\b[^>]*>.*?</{tag}\s*>");
        text = re(&pattern).replace_all(&text, "").into_owned();
    }
    text = re(r"<[^>]+>").replace_all(&text, "").into_owned();
    tidy(&entities::decode_html(&text))
}

fn parse_rtf_unicode(chars: &[char], start: usize, uc_skip: usize) -> Option<(u32, usize)> {
    if start + 1 >= chars.len() || chars[start] != '\\' || chars[start + 1] != 'u' {
        return None;
    }
    let mut k = start + 2;
    let mut negative = false;
    if k < chars.len() && chars[k] == '-' {
        negative = true;
        k += 1;
    }
    let digits_start = k;
    while k < chars.len() && chars[k].is_ascii_digit() {
        k += 1;
    }
    if k == digits_start {
        return None;
    }
    let num_text: String = chars[digits_start..k].iter().collect();
    let value = num_text.parse::<i64>().ok()?;
    let value = if negative { -value } else { value };
    if k < chars.len() && chars[k] == ' ' {
        k += 1;
    }
    let unit = if value < 0 {
        (value + 65536) as u32
    } else {
        value as u32
    };
    let mut skip = uc_skip;
    while skip > 0 && k < chars.len() {
        if k + 3 < chars.len()
            && chars[k] == '\\'
            && chars[k + 1] == '\''
            && chars[k + 2].is_ascii_hexdigit()
            && chars[k + 3].is_ascii_hexdigit()
        {
            k += 4;
        } else if chars[k] == '\\' && k + 1 < chars.len() {
            k += 2;
        } else {
            k += 1;
        }
        skip -= 1;
    }
    Some((unit, k))
}

fn rtf_to_text(rtf: &str) -> String {
    let chars: Vec<char> = rtf.chars().collect();
    let mut out = String::new();
    let mut i = 0usize;
    let mut uc_skip = 1usize;
    let mut ignorable = 0usize;
    let mut stack: Vec<usize> = Vec::new();

    while i < chars.len() {
        let ch = chars[i];
        if ch == '{' {
            stack.push(ignorable);
            i += 1;
            continue;
        }
        if ch == '}' {
            ignorable = stack.pop().unwrap_or(0);
            i += 1;
            continue;
        }
        if ch == '\\' {
            if i + 3 < chars.len()
                && chars[i + 1] == '\''
                && chars[i + 2].is_ascii_hexdigit()
                && chars[i + 3].is_ascii_hexdigit()
            {
                if ignorable == 0 {
                    let hex: String = chars[i + 2..i + 4].iter().collect();
                    if let Ok(byte) = u8::from_str_radix(&hex, 16) {
                        out.push_str(&WINDOWS_1252.decode(&[byte]).0);
                    }
                }
                i += 4;
                continue;
            }
            if i + 1 < chars.len() && chars[i + 1] == '*' {
                ignorable += 1;
                i += 2;
                continue;
            }
            if i + 1 < chars.len() && chars[i + 1].is_ascii_alphabetic() {
                let mut j = i + 1;
                while j < chars.len() && chars[j].is_ascii_alphabetic() {
                    j += 1;
                }
                let word: String = chars[i + 1..j].iter().collect();
                let mut k = j;
                if k < chars.len() && (chars[k] == '-' || chars[k].is_ascii_digit()) {
                    if chars[k] == '-' {
                        k += 1;
                    }
                    while k < chars.len() && chars[k].is_ascii_digit() {
                        k += 1;
                    }
                }
                let num_text: String = chars[j..k].iter().collect();
                let num = if num_text.is_empty() || num_text == "-" {
                    None
                } else {
                    num_text.parse::<i64>().ok()
                };
                if k < chars.len() && chars[k] == ' ' {
                    k += 1;
                }
                i = k;
                match word.as_str() {
                    "par" | "line" => {
                        if ignorable == 0 {
                            out.push('\n');
                        }
                    }
                    "tab" => {
                        if ignorable == 0 {
                            out.push('\t');
                        }
                    }
                    "uc" => {
                        if let Some(value) = num {
                            uc_skip = value.max(0) as usize;
                        }
                    }
                    "u" => {
                        if let Some(value) = num {
                            let unit = if value < 0 {
                                (value + 65536) as u32
                            } else {
                                value as u32
                            };
                            // Skip the fallback characters (\ucN), including `\'hh` escapes as one character.
                            let mut skip = uc_skip;
                            while skip > 0 && i < chars.len() {
                                if i + 3 < chars.len()
                                    && chars[i] == '\\'
                                    && chars[i + 1] == '\''
                                    && chars[i + 2].is_ascii_hexdigit()
                                    && chars[i + 3].is_ascii_hexdigit()
                                {
                                    i += 4;
                                } else if chars[i] == '\\' && i + 1 < chars.len() {
                                    i += 2;
                                } else {
                                    i += 1;
                                }
                                skip -= 1;
                            }
                            if ignorable == 0 {
                                if (0xD800..=0xDBFF).contains(&unit) {
                                    // Non-BMP characters are stored as two UTF-16 surrogate `\uN` units.
                                    if let Some((low, next_i)) = parse_rtf_unicode(&chars, i, uc_skip) {
                                        if (0xDC00..=0xDFFF).contains(&low) {
                                            let combined =
                                                0x10000 + ((unit - 0xD800) << 10) + (low - 0xDC00);
                                            if let Some(c) = char::from_u32(combined) {
                                                out.push(c);
                                            }
                                            i = next_i;
                                            continue;
                                        }
                                    }
                                    out.push('\u{FFFD}');
                                } else if (0xDC00..=0xDFFF).contains(&unit) {
                                    out.push('\u{FFFD}');
                                } else if let Some(c) = char::from_u32(unit) {
                                    out.push(c);
                                }
                            }
                        }
                    }
                    "fonttbl" | "colortbl" | "stylesheet" | "info" | "pict" | "object"
                    | "header" | "footer" | "field" => {
                        ignorable += 1;
                    }
                    _ => {}
                }
                continue;
            }
            if i + 1 < chars.len() && matches!(chars[i + 1], '\\' | '{' | '}') {
                if ignorable == 0 {
                    out.push(chars[i + 1]);
                }
                i += 2;
                continue;
            }
            i += 1;
            continue;
        }
        if ch == '\r' || ch == '\n' {
            i += 1;
            continue;
        }
        if ignorable == 0 {
            out.push(ch);
        }
        i += 1;
    }
    tidy(&out)
}

fn escape_html(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn inline_markdown(text: &str) -> String {
    let mut s = escape_html(text);
    s = re(r"`([^`]+)`").replace_all(&s, "<code>$1</code>").into_owned();
    s = re(r"!\[([^\]]*)\]\(([^)\s]+)\)").replace_all(&s, "$1").into_owned();
    s = re(r"\[([^\]]+)\]\(([^)\s]+)\)")
        .replace_all(&s, |caps: &Captures| {
            let label = &caps[1];
            let url = &caps[2];
            let lower = url.to_ascii_lowercase();
            if lower.starts_with("http:") || lower.starts_with("https:") || lower.starts_with("mailto:") {
                format!("<a href=\"{}\">{}</a>", url.replace('"', "%22"), label)
            } else {
                label.to_string()
            }
        })
        .into_owned();
    s = re(r"\*\*([^*]+)\*\*").replace_all(&s, "<strong>$1</strong>").into_owned();
    s = re(r"__([^_]+)__").replace_all(&s, "<strong>$1</strong>").into_owned();
    s = re(r"(^|[^*])\*([^*\n]+)\*").replace_all(&s, "$1<em>$2</em>").into_owned();
    s = re(r"~~([^~]+)~~").replace_all(&s, "<del>$1</del>").into_owned();
    s
}

fn markdown_to_html(markdown: &str) -> String {
    let normalized = markdown.replace("\r\n", "\n").replace('\r', "\n");
    let lines: Vec<&str> = normalized.split('\n').collect();
    let mut out: Vec<String> = Vec::new();
    let mut list_type: Option<&'static str> = None;
    let mut in_code = false;
    let mut paragraph: Vec<String> = Vec::new();

    let flush_paragraph = |out: &mut Vec<String>, paragraph: &mut Vec<String>| {
        if !paragraph.is_empty() {
            let joined = paragraph
                .iter()
                .map(|line| inline_markdown(line))
                .collect::<Vec<_>>()
                .join("<br>");
            out.push(format!("<p>{joined}</p>"));
            paragraph.clear();
        }
    };
    let close_list = |out: &mut Vec<String>, list_type: &mut Option<&'static str>| {
        if let Some(kind) = list_type.take() {
            out.push(format!("</{kind}>"));
        }
    };

    for line in lines {
        let trimmed = line.trim();
        if trimmed.starts_with("```") {
            flush_paragraph(&mut out, &mut paragraph);
            close_list(&mut out, &mut list_type);
            if in_code {
                out.push("</code></pre>".to_string());
                in_code = false;
            } else {
                out.push("<pre><code>".to_string());
                in_code = true;
            }
            continue;
        }
        if in_code {
            out.push(escape_html(line));
            continue;
        }
        if trimmed.is_empty() {
            flush_paragraph(&mut out, &mut paragraph);
            close_list(&mut out, &mut list_type);
            continue;
        }
        if let Some(caps) = re(r"^(#{1,6})\s+(.*)$").captures(trimmed) {
            flush_paragraph(&mut out, &mut paragraph);
            close_list(&mut out, &mut list_type);
            let level = caps[1].len();
            out.push(format!(
                "<h{level}>{}</h{level}>",
                inline_markdown(&caps[2])
            ));
            continue;
        }
        if re(r"^(-{3,}|\*{3,}|_{3,})$").is_match(trimmed) {
            flush_paragraph(&mut out, &mut paragraph);
            close_list(&mut out, &mut list_type);
            out.push("<hr>".to_string());
            continue;
        }
        let bullet = re(r"^[-*+]\s+(.*)$").captures(trimmed);
        let ordered = re(r"^\d+[.)]\s+(.*)$").captures(trimmed);
        if bullet.is_some() || ordered.is_some() {
            flush_paragraph(&mut out, &mut paragraph);
            let next_type = if bullet.is_some() { "ul" } else { "ol" };
            if list_type != Some(next_type) {
                close_list(&mut out, &mut list_type);
                list_type = Some(next_type);
                out.push(format!("<{next_type}>"));
            }
            let content = bullet
                .as_ref()
                .or(ordered.as_ref())
                .map(|caps| caps[1].to_string())
                .unwrap_or_default();
            out.push(format!("<li>{}</li>", inline_markdown(&content)));
            continue;
        }
        if let Some(caps) = re(r"^>\s?(.*)$").captures(trimmed) {
            flush_paragraph(&mut out, &mut paragraph);
            close_list(&mut out, &mut list_type);
            out.push(format!("<blockquote>{}</blockquote>", inline_markdown(&caps[1])));
            continue;
        }
        if list_type.is_some() {
            close_list(&mut out, &mut list_type);
        }
        paragraph.push(trimmed.to_string());
    }

    flush_paragraph(&mut out, &mut paragraph);
    close_list(&mut out, &mut list_type);
    if in_code {
        out.push("</code></pre>".to_string());
    }
    out.join("\n")
}

fn markdown_to_text(markdown: &str) -> String {
    let normalized = markdown.replace("\r\n", "\n").replace('\r', "\n");
    let text = normalized
        .split('\n')
        .filter(|line| !re(r"^\s*```").is_match(line))
        .map(|line| {
            let mut s = re(r"^\s{0,3}#{1,6}\s+").replace(line, "").into_owned();
            s = re(r"^\s*>\s?").replace(&s, "").into_owned();
            s = re(r"!\[([^\]]*)\]\(([^)\s]+)\)").replace_all(&s, "$1").into_owned();
            s = re(r"\[([^\]]+)\]\(([^)\s]+)\)").replace_all(&s, "$1").into_owned();
            for pattern in [r"\*\*(.*?)\*\*", r"__(.*?)__", r"~~(.*?)~~", r"`(.*?)`"] {
                s = re(pattern).replace_all(&s, "$1").into_owned();
            }
            s = re(r"(^|[^*])\*([^*\n]+)\*").replace_all(&s, "$1$2").into_owned();
            s
        })
        .collect::<Vec<_>>()
        .join("\n");
    tidy(&text)
}

fn text_to_html(text: &str, title: &str) -> String {
    let normalized = text.replace("\r\n", "\n").replace('\r', "\n");
    let blocks = re(r"\n{2,}")
        .split(&normalized)
        .map(str::trim)
        .filter(|block| !block.is_empty())
        .map(|block| {
            let lines = block
                .split('\n')
                .map(escape_html)
                .collect::<Vec<_>>()
                .join("<br>");
            format!("<p>{lines}</p>")
        })
        .collect::<Vec<_>>()
        .join("\n");
    wrapper(&blocks, title)
}

fn wrapper(body: &str, title: &str) -> String {
    format!(
        "<!doctype html>\n<html lang=\"de\">\n<head>\n<meta charset=\"utf-8\">\n<title>{}</title>\n</head>\n<body>\n{}\n</body>\n</html>\n",
        escape_html(title),
        body
    )
}

fn extract_zip_entry(buffer: &[u8], entry: &str, error_text: &str) -> Result<String, AppError> {
    let files = read_zip(buffer).map_err(|_| AppError::user(error_text))?;
    let data = files.get(entry).ok_or_else(|| AppError::user(error_text))?;
    Ok(String::from_utf8_lossy(data).into_owned())
}

fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or("");
            if let Ok(value) = u8::from_str_radix(hex, 16) {
                out.push(value);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn attr(attrs: &str, name: &str) -> Option<String> {
    let pattern = format!(r#"\b{}="([^"]*)""#, regex::escape(name));
    re(&pattern).captures(attrs).map(|caps| caps[1].to_string())
}

fn push_chapter(files: &HashMap<String, Vec<u8>>, name: &str, chapters: &mut Vec<String>) {
    let Some(data) = files.get(name) else {
        return;
    };
    let text = html_to_text(&String::from_utf8_lossy(data));
    if !text.trim().is_empty() {
        chapters.push(text);
    }
}

fn epub_to_text(buffer: &[u8]) -> Result<String, AppError> {
    let files = read_zip(buffer).map_err(|_| {
        AppError::user(tr(
            "Die EPUB-Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt.",
            "The EPUB file could not be read. It may be damaged.",
        ))
    })?;
    let mut chapters: Vec<String> = Vec::new();

    let container = files
        .get("META-INF/container.xml")
        .map(|data| String::from_utf8_lossy(data).into_owned())
        .unwrap_or_default();
    let opf_path = re(r#"full-path="([^"]+)""#)
        .captures(&container)
        .map(|caps| caps[1].to_string());
    if let Some(opf_path) = opf_path {
        if let Some(opf_bytes) = files.get(&opf_path) {
            let opf = String::from_utf8_lossy(opf_bytes).into_owned();
            let base_dir = match opf_path.rfind('/') {
                Some(index) => opf_path[..=index].to_string(),
                None => String::new(),
            };
            let mut manifest: HashMap<String, (String, bool)> = HashMap::new();
            for caps in re(r"<item\b([^>]*)/?>").captures_iter(&opf) {
                let attrs = &caps[1];
                let Some(id) = attr(attrs, "id") else { continue };
                let Some(href) = attr(attrs, "href") else { continue };
                let properties = attr(attrs, "properties").unwrap_or_default();
                let skip = re(r"\bnav\b").is_match(&properties)
                    || re(r"(?i)(^|/)(nav|toc)\.(x?html?|htm)$").is_match(&href);
                manifest.insert(id, (href, skip));
            }
            for caps in re(r"<itemref\b([^>]*)/?>").captures_iter(&opf) {
                let attrs = &caps[1];
                let Some(idref) = attr(attrs, "idref") else { continue };
                if attr(attrs, "linear").as_deref() == Some("no") {
                    continue;
                }
                let Some((href, skip)) = manifest.get(&idref) else {
                    continue;
                };
                if *skip || !re(r"(?i)\.(x?html?|htm)$").is_match(href) {
                    continue;
                }
                let raw_href = href.split('#').next().unwrap_or("");
                let decoded = percent_decode(raw_href);
                let resolved = format!("{base_dir}{decoded}").replace("/./", "/");
                if files.contains_key(&resolved) {
                    push_chapter(&files, &resolved, &mut chapters);
                } else if files.contains_key(&decoded) {
                    push_chapter(&files, &decoded, &mut chapters);
                } else {
                    let cleaned = re(r"[^/]+/\.\./").replace_all(&resolved, "").into_owned();
                    push_chapter(&files, &cleaned, &mut chapters);
                }
            }
        }
    }

    if chapters.is_empty() {
        let mut names: Vec<String> = files
            .keys()
            .filter(|name| {
                re(r"(?i)\.(x?html?|htm)$").is_match(name)
                    && !name.starts_with("__MACOSX/")
                    && !re(r"(?i)(^|/)(nav|toc)\.(x?html?|htm)$").is_match(name)
            })
            .cloned()
            .collect();
        names.sort_by(|a, b| natural_compare(a, b));
        for name in names {
            push_chapter(&files, &name, &mut chapters);
        }
    }

    if chapters.is_empty() {
        return Err(AppError::user(tr(
            "Die EPUB-Datei enthält keinen lesbaren Text.",
            "The EPUB file contains no readable text.",
        )));
    }
    Ok(chapters.join("\n"))
}

fn pptx_to_text(buffer: &[u8]) -> Result<String, AppError> {
    let files = read_zip(buffer).map_err(|_| {
        AppError::user(tr(
            "Die PowerPoint-Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder kein PPTX.",
            "The PowerPoint file could not be read. It may be damaged or not a PPTX.",
        ))
    })?;
    let mut slides: Vec<(String, u32)> = files
        .keys()
        .filter_map(|name| {
            re(r"^ppt/slides/slide(\d+)\.xml$")
                .captures(name)
                .and_then(|caps| caps[1].parse::<u32>().ok())
                .map(|index| (name.clone(), index))
        })
        .collect();
    slides.sort_by_key(|(_, index)| *index);
    if slides.is_empty() {
        return Err(AppError::user(tr(
            "Die PowerPoint-Datei enthält keine lesbaren Folien.",
            "The PowerPoint file contains no readable slides.",
        )));
    }

    let mut parts: Vec<String> = Vec::new();
    for (name, _) in slides {
        let Some(data) = files.get(&name) else { continue };
        let xml = String::from_utf8_lossy(data);
        let paragraphs: Vec<String> = xml
            .split("</a:p>")
            .map(|paragraph| {
                let mut text = re(r"<a:br[^>]*/>").replace_all(paragraph, "\n").into_owned();
                text = text.replace("<a:tab/>", "\t");
                text = re(r"<[^>]+>").replace_all(&text, "").into_owned();
                entities::decode_html(&text)
            })
            .collect();
        let text = tidy(&paragraphs.join("\n"));
        if !text.trim().is_empty() {
            parts.push(text);
        }
    }
    if parts.is_empty() {
        return Err(AppError::user(tr(
            "Die PowerPoint-Datei enthält keinen lesbaren Text.",
            "The PowerPoint file contains no readable text.",
        )));
    }
    Ok(parts.join("\n"))
}

fn load_source_text(buffer: &[u8], input: &str) -> Result<(String, bool), AppError> {
    if input == "epub" {
        return Ok((epub_to_text(buffer)?, false));
    }
    if input == "pptx" {
        return Ok((pptx_to_text(buffer)?, false));
    }
    if input == "docx" {
        let xml = extract_zip_entry(
            buffer,
            "word/document.xml",
            tr(
                "Die Word-Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder kein DOCX.",
                "The Word file could not be read. It may be damaged or not a DOCX.",
            ),
        )?;
        return Ok((docx_to_text(&xml), false));
    }
    if input == "odt" {
        let xml = extract_zip_entry(
            buffer,
            "content.xml",
            tr(
                "Die OpenDocument-Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder kein ODT.",
                "The OpenDocument file could not be read. It may be damaged or not an ODT.",
            ),
        )?;
        return Ok((odt_to_text(&xml), false));
    }

    let raw = decode_text_bytes(buffer);
    if input == "html" {
        return Ok((html_to_text(&raw), false));
    }
    if input == "rtf" {
        return Ok((rtf_to_text(&raw), false));
    }
    if input == "md" {
        return Ok((raw, true));
    }
    Ok((raw, false))
}

/// Convert a text or document file and return the output path.
pub fn convert_text(
    input_path: &Path,
    input_format: &str,
    target_format: &str,
    base_name: &str,
    out_dir: &Path,
    progress: &dyn Fn(u8, Option<&str>),
) -> Result<PathBuf, AppError> {
    let input = crate::formats::normalize_format(input_format);
    let target = crate::formats::normalize_format(target_format);

    progress(15, Some("Text wird gelesen…"));
    let buffer = std::fs::read(input_path).map_err(|error| AppError::other(error.to_string()))?;
    let (source_text, markdown) = load_source_text(&buffer, &input)?;

    progress(55, Some("Text wird umgewandelt…"));
    let output = if target == "txt" {
        tidy(&if markdown {
            markdown_to_text(&source_text)
        } else {
            source_text
        })
    } else if target == "md" {
        tidy(&source_text)
    } else if target == "html" {
        if markdown {
            wrapper(&markdown_to_html(&source_text), base_name)
        } else {
            text_to_html(&source_text, base_name)
        }
    } else {
        return Err(AppError::user(tr(
            "Dieses Textformat wird als Ziel nicht unterstützt.",
            "This text format is not supported as a target.",
        )));
    };

    let destination = out_dir.join(format!("{base_name}.{target}"));
    std::fs::write(&destination, output.as_bytes())
        .map_err(|error| AppError::other(error.to_string()))?;
    progress(100, None);
    Ok(destination)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_html_rtf_and_markdown() {
        let html = "<html><head><style>p{color:red}</style></head><body><h1>Titel</h1><p>Hallo &amp; Welt</p><ul><li>Eins</li></ul></body></html>";
        assert_eq!(html_to_text(html), "Titel\nHallo & Welt\n- Eins\n");
        let rtf = r"{\rtf1\ansi{\fonttbl\f0 Arial;}\f0 Hallo\par Welt\tab 2 \'e4}";
        assert_eq!(rtf_to_text(rtf), "Hallo\nWelt\t2 ä\n");
        let unicode_rtf = r"{\rtf1\ansi\uc1 Hallo \u228\'e4 und \u8364\'80!}";
        assert_eq!(rtf_to_text(unicode_rtf), "Hallo ä und €!\n");
        let emoji_rtf = r"{\rtf1\ansi\uc1 \u-10179?\u-8704? ok}";
        assert_eq!(rtf_to_text(emoji_rtf), "😀 ok\n");
        let md = "# Titel\n\n**fett** und *kursiv* mit [Link](https://example.com)\n\n- Eins\n- Zwei\n";
        let html = markdown_to_html(md);
        assert!(html.contains("<h1>Titel</h1>"));
        assert!(html.contains("<strong>fett</strong>"));
        assert!(html.contains("<a href=\"https://example.com\">Link</a>"));
        assert!(html.contains("<ul>\n<li>Eins</li>\n<li>Zwei</li>\n</ul>"));
        assert_eq!(
            markdown_to_text("# Titel\n\n**fett** und *kursiv*\n"),
            "Titel\n\nfett und kursiv\n"
        );
        assert_eq!(
            markdown_to_text("![Alt](bild.png) und [Link](https://example.com)\n"),
            "Alt und Link\n"
        );
    }
}
