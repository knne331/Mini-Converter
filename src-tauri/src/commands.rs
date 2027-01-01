//! Tauri commands: dialogs, file description, conversions, saving and the formats window.

use crate::convert;
use crate::i18n::tr;
use crate::formats::{
    self, format_label, normalize_format, CATEGORY_IDS,
};
use crate::names::{basename, extname, sanitize_output_name, unique_destination};
use crate::types::{
    ConvertRequest, ConvertResult, ProgressEvent, SaveItem, SaveResult,
};
use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

const FORMATS_INNER_SIZE: (f64, f64) = (480.0, 760.0);
const FORMATS_MIN_INNER_SIZE: (f64, f64) = (340.0, 360.0);

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MiniFile {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub ext: String,
    pub category: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum SelectFilesResult {
    Ok { files: Vec<MiniFile>, skipped: usize },
    Canceled,
    Unsupported,
}

fn describe_file(raw_path: &str) -> Option<MiniFile> {
    if raw_path.is_empty() {
        return None;
    }
    let target = std::path::absolute(Path::new(raw_path)).ok()?;
    let info = std::fs::metadata(&target).ok()?;
    if !info.is_file() {
        return None;
    }
    let ext = normalize_format(&extname(&target.to_string_lossy()));
    let category = formats::category_for_format(&ext)?;
    Some(MiniFile {
        path: target.to_string_lossy().to_string(),
        name: basename(&target.to_string_lossy()),
        size: info.len(),
        ext,
        category: category.to_string(),
    })
}

fn default_save_dir(app: &AppHandle) -> PathBuf {
    if let Ok(dir) = app.path().document_dir() {
        if !dir.as_os_str().is_empty() {
            return dir;
        }
    }
    if let Ok(dir) = app.path().download_dir() {
        if !dir.as_os_str().is_empty() {
            return dir;
        }
    }
    if let Ok(dir) = app.path().home_dir() {
        if !dir.as_os_str().is_empty() {
            return dir;
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

fn resolve_absolute(path: &Path) -> Result<PathBuf, String> {
    std::path::absolute(path).map_err(|error| error.to_string())
}

/// Only files inside the app's temp root may be saved.
fn resolve_temp_file(candidate: &str) -> Result<PathBuf, String> {
    if candidate.is_empty() {
        return Err(tr("Ungültiger Dateipfad.", "Invalid file path.").to_string());
    }
    let target = resolve_absolute(Path::new(candidate))?;
    let root = convert::temp_root();
    let _ = std::fs::create_dir_all(&root);
    let root_canon =
        std::fs::canonicalize(&root).map_err(|_| tr("Ungültiger Dateipfad.", "Invalid file path.").to_string())?;
    let target_canon =
        std::fs::canonicalize(&target).map_err(|_| tr("Ungültiger Dateipfad.", "Invalid file path.").to_string())?;
    if target_canon == root_canon || !target_canon.starts_with(&root_canon) {
        return Err(tr("Ungültiger Dateipfad.", "Invalid file path.").to_string());
    }
    Ok(target)
}

#[tauri::command]
pub async fn select_files() -> SelectFilesResult {
    let mut extensions: Vec<String> = Vec::new();
    for category in CATEGORY_IDS {
        let (_, list) = formats::open_filter(category);
        for extension in list {
            if !extensions.iter().any(|item| item == extension) {
                extensions.push((*extension).to_string());
            }
        }
    }
    let dialog = rfd::AsyncFileDialog::new()
        .set_title(tr("Dateien auswählen", "Select files"))
        .add_filter(tr("Unterstützte Dateien", "Supported files"), &extensions)
        .add_filter(tr("Alle Dateien", "All files"), &["*"]);
    let Some(handles) = dialog.pick_files().await else {
        return SelectFilesResult::Canceled;
    };
    let paths: Vec<String> = handles
        .into_iter()
        .map(|handle| handle.path().to_string_lossy().to_string())
        .collect();
    let (files, skipped) = tauri::async_runtime::spawn_blocking(move || {
        let mut files = Vec::new();
        let mut skipped = 0usize;
        for path in paths {
            match describe_file(&path) {
                Some(file) => files.push(file),
                None => skipped += 1,
            }
        }
        (files, skipped)
    })
    .await
    .unwrap_or_default();
    if files.is_empty() {
        SelectFilesResult::Unsupported
    } else {
        SelectFilesResult::Ok { files, skipped }
    }
}

#[tauri::command]
pub async fn describe_paths(paths: Vec<String>) -> Vec<MiniFile> {
    if paths.is_empty() {
        return Vec::new();
    }
    tauri::async_runtime::spawn_blocking(move || {
        paths
            .into_iter()
            .filter_map(|path| describe_file(&path))
            .collect()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
pub fn take_pending_files(state: tauri::State<'_, crate::PendingFiles>) -> Vec<String> {
    let mut pending = state
        .0
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    std::mem::take(&mut *pending)
}

#[derive(Clone, Copy)]
struct Rect {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

fn window_rect(window: &WebviewWindow) -> tauri::Result<Rect> {
    let position = window.outer_position()?;
    let size = window.outer_size()?;
    Ok(Rect {
        x: position.x,
        y: position.y,
        width: size.width,
        height: size.height,
    })
}

/// Center the formats window over the main window and clamp it to the work area.
fn formats_position(main: Rect, formats: (u32, u32), work_area: Option<Rect>) -> (i32, i32) {
    let width = formats.0 as i64;
    let height = formats.1 as i64;
    let mut x = main.x as i64 + (main.width as i64 - width) / 2;
    let mut y = main.y as i64 + (main.height as i64 - height) / 2;
    if let Some(area) = work_area {
        let min_x = area.x as i64;
        let min_y = area.y as i64;
        let max_x = min_x + (area.width as i64 - width).max(0);
        let max_y = min_y + (area.height as i64 - height).max(0);
        x = x.clamp(min_x, max_x);
        y = y.clamp(min_y, max_y);
    }
    (x as i32, y as i32)
}

/// Shrink the formats window to fit the work area, but keep its minimum inner size.
fn fit_inner_size(
    inner: (f64, f64),
    frame: (f64, f64),
    work_area: Rect,
    target_scale: f64,
) -> (f64, f64) {
    let available_width = work_area.width as f64 / target_scale - frame.0;
    let available_height = work_area.height as f64 / target_scale - frame.1;
    (
        inner.0.min(available_width.max(FORMATS_MIN_INNER_SIZE.0)),
        inner.1.min(available_height.max(FORMATS_MIN_INNER_SIZE.1)),
    )
}

fn place_formats_window(window: &WebviewWindow, main: &WebviewWindow) -> tauri::Result<()> {
    let main_rect = window_rect(main)?;
    let monitor = main
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    let work_area = monitor.as_ref().map(|monitor| {
        let area = monitor.work_area();
        Rect {
            x: area.position.x,
            y: area.position.y,
            width: area.size.width,
            height: area.size.height,
        }
    });
    let current_scale = window.scale_factor().unwrap_or(1.0);
    let target_scale = main.scale_factor().unwrap_or_else(|_| {
        monitor
            .as_ref()
            .map(|monitor| monitor.scale_factor())
            .unwrap_or(current_scale)
    });
    let outer = window.outer_size()?;
    let inner = window.inner_size()?;
    let frame = (
        (outer.width as f64 - inner.width as f64) / current_scale,
        (outer.height as f64 - inner.height as f64) / current_scale,
    );
    let mut inner_logical = (
        inner.width as f64 / current_scale,
        inner.height as f64 / current_scale,
    );
    if let Some(area) = work_area {
        let fitted = fit_inner_size(inner_logical, frame, area, target_scale);
        if fitted.0 < inner_logical.0 - 0.01 || fitted.1 < inner_logical.1 - 0.01 {
            window.set_size(LogicalSize::new(fitted.0, fitted.1))?;
            inner_logical = fitted;
        }
    }
    let same_scale = (current_scale - target_scale).abs() <= 0.001;
    let target_size = if same_scale {
        let actual = window.outer_size()?;
        (actual.width, actual.height)
    } else {
        (
            ((inner_logical.0 + frame.0) * target_scale).round() as u32,
            ((inner_logical.1 + frame.1) * target_scale).round() as u32,
        )
    };
    let (x, y) = formats_position(main_rect, target_size, work_area);
    window.set_position(PhysicalPosition::new(x, y))?;

    // On mixed-DPI setups Windows can resize the window when it enters the
    // main window's monitor. Fit it again once the target scale is active.
    if !same_scale {
        let active_scale = window.scale_factor().unwrap_or(current_scale);
        if (active_scale - target_scale).abs() <= 0.001 {
            let actual = window.outer_size()?;
            let fitted = formats_position(main_rect, (actual.width, actual.height), work_area);
            if fitted != (x, y) {
                window.set_position(PhysicalPosition::new(fitted.0, fitted.1))?;
            }
        }
    }
    Ok(())
}

fn show_formats_window(window: &WebviewWindow, main: &WebviewWindow) -> tauri::Result<()> {
    if window.is_minimized().unwrap_or(false) {
        window.unminimize()?;
    }
    if place_formats_window(window, main).is_err() {
        window.center()?;
    }
    window.show()?;
    let _ = window.set_focus();
    Ok(())
}

static FORMATS_OPEN_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[tauri::command]
pub async fn open_formats(app: AppHandle) -> Result<(), String> {
    // Two quick clicks must not build the window twice. The second call waits
    // and then finds the window from the first call.
    let _guard = FORMATS_OPEN_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let Some(main) = app.get_webview_window("main") else {
        return Ok(());
    };
    if let Some(window) = app.get_webview_window("formats") {
        show_formats_window(&window, &main).map_err(|error| error.to_string())?;
        return Ok(());
    }
    let window = WebviewWindowBuilder::new(&app, "formats", WebviewUrl::App("index.html".into()))
        .title(tr("Unterstützte Formate", "Supported formats"))
        .inner_size(FORMATS_INNER_SIZE.0, FORMATS_INNER_SIZE.1)
        .min_inner_size(FORMATS_MIN_INNER_SIZE.0, FORMATS_MIN_INNER_SIZE.1)
        .visible(false)
        .initialization_script("window.__miniFormatsWindow = true;")
        .build()
        .map_err(|error| error.to_string())?;
    if let Err(error) = show_formats_window(&window, &main) {
        let _ = window.close();
        return Err(error.to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn set_language(app: AppHandle, language: String) {
    crate::i18n::set_language(&language);
    if let Some(window) = app.get_webview_window("formats") {
        let _ = window.set_title(tr("Unterstützte Formate", "Supported formats"));
    }
    let _ = app.emit("mini:language", language);
}

#[tauri::command]
pub async fn video_gpu_info() -> crate::video_gpu::VideoGpuInfo {
    tauri::async_runtime::spawn_blocking(crate::video_gpu::info)
        .await
        .unwrap_or(crate::video_gpu::VideoGpuInfo {
            available: false,
            name: None,
        })
}

#[tauri::command]
pub fn begin_conversion() {
    convert::reset_cancel();
}

#[tauri::command]
pub async fn convert_file(app: AppHandle, request: ConvertRequest) -> ConvertResult {
    let id = request.id.clone();
    let emit_app = app.clone();
    let emit_id = id.clone();
    let joined = tauri::async_runtime::spawn_blocking(move || {
        convert::convert_file(request, &move |progress, label| {
            let _ = emit_app.emit(
                "mini:progress",
                ProgressEvent {
                    id: emit_id.clone(),
                    progress,
                    label: label.map(str::to_string),
                },
            );
        })
    })
    .await;

    match joined {
        Ok(result) => result,
        Err(_) => ConvertResult {
            id,
            ok: false,
            outputs: None,
            error: Some(
                tr(
                    "Bei der Umwandlung ist ein unerwarteter Fehler aufgetreten.",
                    "An unexpected error occurred during conversion.",
                )
                .to_string(),
            ),
            meta: None,
        },
    }
}

#[tauri::command]
pub fn cancel_conversion() {
    convert::request_cancel();
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
    if path.is_empty() {
        return Err(tr("Kein Speicherort vorhanden.", "No save location available.").to_string());
    }
    let target = resolve_absolute(Path::new(&path))?;
    let info = std::fs::metadata(&target)
        .map_err(|_| tr("Der Speicherort wurde nicht gefunden.", "The save location was not found.").to_string())?;
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut command = std::process::Command::new("explorer.exe");
        if info.is_dir() {
            command.arg(&target);
        } else {
            let escaped = target.to_string_lossy().replace('"', "");
            command.raw_arg(format!("/select,\"{escaped}\""));
        }
        command.spawn().map_err(|error| error.to_string())?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = info;
        Err(tr("Der Explorer ist nur unter Windows verfügbar.", "Explorer is only available on Windows.").to_string())
    }
}

fn existing_start_dir(start_dir: Option<String>, app: &AppHandle) -> PathBuf {
    if let Some(raw) = start_dir {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            if let Ok(path) = std::path::absolute(Path::new(trimmed)) {
                if path.is_dir() {
                    return path;
                }
            }
        }
    }
    default_save_dir(app)
}

fn checked_temp_items(
    items: Vec<SaveItem>,
    missing_message: &str,
) -> Result<Vec<(PathBuf, String, Option<PathBuf>)>, String> {
    let mut checked = Vec::new();
    for item in items {
        let source = resolve_temp_file(&item.path)?;
        let info = std::fs::metadata(&source).map_err(|_| missing_message.to_string())?;
        if !info.is_file() {
            return Err(missing_message.to_string());
        }
        let name = if item.name.is_empty() {
            basename(&source.to_string_lossy())
        } else {
            item.name
        };
        let directory = match item.directory.as_deref().map(str::trim) {
            Some(dir) if !dir.is_empty() => Some(resolve_absolute(Path::new(dir))?),
            _ => None,
        };
        checked.push((source, name, directory));
    }
    Ok(checked)
}

/// Remove job folders whose outputs were all saved successfully.
fn cleanup_saved_job_dirs(saved: &[PathBuf], failed: &[PathBuf]) {
    let Ok(root) = std::fs::canonicalize(convert::temp_root()) else {
        return;
    };
    let job_dir = |source: &Path| -> Option<PathBuf> {
        let canonical = std::fs::canonicalize(source).ok()?;
        let relative = canonical.strip_prefix(&root).ok()?;
        let mut parts = relative.components();
        let first = parts.next()?;
        if first.as_os_str().is_empty() || parts.next().is_none() {
            return None;
        }
        Some(root.join(first.as_os_str()))
    };
    let mut jobs: HashSet<PathBuf> = saved.iter().filter_map(|source| job_dir(source)).collect();
    for source in failed {
        if let Some(job) = job_dir(source) {
            jobs.remove(&job);
        }
    }
    for job in jobs {
        let _ = std::fs::remove_dir_all(job);
    }
}

fn copy_checked_items(
    checked: Vec<(PathBuf, String, Option<PathBuf>)>,
    dialog_folder: Option<PathBuf>,
) -> Result<SaveResult, String> {
    let direct = checked.iter().all(|(_, _, directory)| directory.is_some());
    if direct {
        for (_, _, directory) in &checked {
            if let Some(folder) = directory {
                std::fs::create_dir_all(folder).map_err(|error| error.to_string())?;
            }
        }
    }
    let mut reserved: HashSet<String> = HashSet::new();
    let mut count = 0usize;
    let mut failed = 0usize;
    let mut first_path: Option<String> = None;
    let mut saved_sources: Vec<PathBuf> = Vec::new();
    let mut failed_sources: Vec<PathBuf> = Vec::new();
    for (source, name, directory) in checked {
        let Some(folder) = directory.or_else(|| dialog_folder.clone()) else {
            continue;
        };
        let destination = unique_destination(&folder, &name, &mut reserved);
        match std::fs::copy(&source, &destination) {
            Ok(_) => {
                count += 1;
                saved_sources.push(source);
                if first_path.is_none() {
                    first_path = Some(destination.to_string_lossy().to_string());
                }
            }
            Err(_) => {
                failed += 1;
                failed_sources.push(source);
            }
        }
    }
    if count == 0 {
        return Err(
            tr("Keine Datei konnte gespeichert werden.", "No file could be saved.").to_string(),
        );
    }
    cleanup_saved_job_dirs(&saved_sources, &failed_sources);
    let folder_result = first_path
        .as_deref()
        .and_then(|path| Path::new(path).parent())
        .map(|parent| parent.to_string_lossy().to_string());
    Ok(SaveResult {
        saved: true,
        path: first_path,
        folder: folder_result,
        count: Some(count),
        failed: if failed > 0 { Some(failed) } else { None },
    })
}

#[tauri::command]
pub async fn save_output(
    output: SaveItem,
    app: AppHandle,
    start_dir: Option<String>,
) -> Result<SaveResult, String> {
    let mut checked = checked_temp_items(vec![output], tr("Die Datei wurde nicht gefunden.", "The file was not found."))?;
    let Some((source, raw_name, directory)) = checked.pop() else {
        return Err(tr("Die Datei wurde nicht gefunden.", "The file was not found.").to_string());
    };
    let suggested_name = sanitize_output_name(&raw_name);
    if let Some(folder) = directory {
        let result = copy_checked_items(
            vec![(source, suggested_name, Some(folder))],
            None,
        )?;
        return Ok(result);
    }

    let ext_dot = extname(&suggested_name);
    let mut ext = normalize_format(&ext_dot);
    if ext.is_empty() {
        ext = ext_dot.trim_start_matches('.').to_lowercase();
    }
    let mut dialog = rfd::AsyncFileDialog::new()
        .set_title(tr("Datei speichern", "Save file"))
        .set_directory(existing_start_dir(start_dir, &app))
        .set_file_name(&suggested_name);
    if !ext.is_empty() {
        let filter_name = if crate::i18n::is_english() {
            format!("{} file", format_label(&ext))
        } else {
            format!("{}-Datei", format_label(&ext))
        };
        dialog = dialog.add_filter(filter_name, &[ext.as_str()]);
    }

    let Some(handle) = dialog.save_file().await else {
        return Ok(SaveResult::default());
    };
    let destination = handle.path().to_path_buf();
    std::fs::copy(&source, &destination).map_err(|error| error.to_string())?;
    cleanup_saved_job_dirs(std::slice::from_ref(&source), &[]);
    Ok(SaveResult {
        saved: true,
        path: Some(destination.to_string_lossy().to_string()),
        folder: destination
            .parent()
            .map(|parent| parent.to_string_lossy().to_string()),
        count: Some(1),
        failed: None,
    })
}

#[tauri::command]
pub async fn save_outputs(
    outputs: Vec<SaveItem>,
    app: AppHandle,
    start_dir: Option<String>,
) -> Result<SaveResult, String> {
    if outputs.is_empty() {
        return Err(tr("Keine Dateien zum Speichern.", "No files to save.").to_string());
    }
    let checked = checked_temp_items(
        outputs,
        tr("Eine der Dateien wurde nicht gefunden.", "One of the files was not found."),
    )?;
    if checked.is_empty() {
        return Err(tr("Keine Dateien zum Speichern.", "No files to save.").to_string());
    }
    let has_direct = checked.iter().any(|(_, _, directory)| directory.is_some());
    let all_direct = checked.iter().all(|(_, _, directory)| directory.is_some());
    if has_direct && !all_direct {
        return Err(tr("Ungültige Speicherauswahl.", "Invalid save selection.").to_string());
    }

    let dialog_folder = if all_direct {
        None
    } else {
        let dialog = rfd::AsyncFileDialog::new()
            .set_title(tr("Zielordner wählen", "Choose destination folder"))
            .set_directory(existing_start_dir(start_dir, &app));
        let Some(handle) = dialog.pick_folder().await else {
            return Ok(SaveResult::default());
        };
        let folder = handle.path().to_path_buf();
        std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
        Some(folder)
    };

    copy_checked_items(checked, dialog_folder)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_paths_outside_the_temp_root() {
        let outside = std::env::temp_dir().join("mini-converter-not-inside.txt");
        std::fs::write(&outside, b"x").ok();
        assert!(resolve_temp_file(&outside.to_string_lossy()).is_err());
        assert!(resolve_temp_file("").is_err());
        assert!(resolve_temp_file("../secret.txt").is_err());
        let _ = std::fs::remove_file(&outside);

        let root = convert::temp_root();
        std::fs::create_dir_all(&root).expect("create temp root");
        let inside = root.join("save-test.txt");
        std::fs::write(&inside, b"ok").expect("write inside");
        let resolved = resolve_temp_file(&inside.to_string_lossy()).expect("inside is allowed");
        assert_eq!(
            resolved.to_string_lossy().to_lowercase(),
            inside.to_string_lossy().to_lowercase()
        );
        let _ = std::fs::remove_file(&inside);
    }

    #[test]
    fn saves_directly_into_source_folders_without_overwriting() {
        let root = convert::temp_root();
        std::fs::create_dir_all(&root).expect("create temp root");
        let stamp = format!("{}-direct", std::process::id());
        let source_a = root.join(format!("save-{stamp}-a.txt"));
        let source_b = root.join(format!("save-{stamp}-b.txt"));
        std::fs::write(&source_a, b"eins").expect("write source a");
        std::fs::write(&source_b, b"zwei").expect("write source b");
        let destination = std::env::temp_dir().join(format!("mini-save-direct-{stamp}"));
        let _ = std::fs::remove_dir_all(&destination);
        std::fs::create_dir_all(&destination).expect("create destination");
        std::fs::write(destination.join("name.txt"), b"alt").expect("write existing");

        let items = vec![
            SaveItem {
                name: "name.txt".to_string(),
                path: source_a.to_string_lossy().to_string(),
                directory: Some(destination.to_string_lossy().to_string()),
            },
            SaveItem {
                name: "name.txt".to_string(),
                path: source_b.to_string_lossy().to_string(),
                directory: Some(destination.to_string_lossy().to_string()),
            },
        ];
        let checked = checked_temp_items(items, "fehlt").expect("check items");
        let result = copy_checked_items(checked, None).expect("copy items");
        assert!(result.saved);
        assert_eq!(result.count, Some(2));
        assert_eq!(result.failed, None);
        assert!(result.path.is_some());
        assert_eq!(std::fs::read(destination.join("name.txt")).unwrap(), b"alt");
        assert_eq!(std::fs::read(destination.join("name (1).txt")).unwrap(), b"eins");
        assert_eq!(std::fs::read(destination.join("name (2).txt")).unwrap(), b"zwei");

        let _ = std::fs::remove_file(&source_a);
        let _ = std::fs::remove_file(&source_b);
        let _ = std::fs::remove_dir_all(&destination);
    }

    #[test]
    fn removes_saved_job_folders_but_keeps_jobs_with_failed_items() {
        let root = convert::temp_root();
        let stamp = format!("{}-", std::process::id());
        let job_a = root.join(format!("clean-job-a-{stamp}"));
        let job_b = root.join(format!("clean-job-b-{stamp}"));
        let _ = std::fs::remove_dir_all(&job_a);
        let _ = std::fs::remove_dir_all(&job_b);
        std::fs::create_dir_all(&job_a).expect("create job a");
        std::fs::create_dir_all(&job_b).expect("create job b");
        let source_a = job_a.join("a.txt");
        let source_b = job_b.join("b.txt");
        let source_c = job_b.join("c.txt");
        std::fs::write(&source_a, b"a").unwrap();
        std::fs::write(&source_b, b"b").unwrap();
        std::fs::write(&source_c, b"c").unwrap();

        cleanup_saved_job_dirs(&[source_a], &[]);
        assert!(!job_a.exists());
        cleanup_saved_job_dirs(&[source_b.clone()], &[source_c.clone()]);
        assert!(job_b.exists());

        let direct = root.join(format!("clean-root-file-{stamp}.txt"));
        std::fs::write(&direct, b"x").unwrap();
        cleanup_saved_job_dirs(std::slice::from_ref(&direct), &[]);
        assert!(direct.exists());
        let _ = std::fs::remove_file(&direct);
        let _ = std::fs::remove_dir_all(&job_b);
    }

    fn rect(x: i32, y: i32, width: u32, height: u32) -> Rect {
        Rect {
            x,
            y,
            width,
            height,
        }
    }

    #[test]
    fn centers_formats_over_main_and_clamps_to_work_area() {
        let work = Some(rect(0, 0, 1920, 1040));
        let main = rect(779, 350, 362, 332);
        assert_eq!(formats_position(main, (482, 792), work), (719, 120));
        assert_eq!(formats_position(rect(-200, -100, 362, 332), (482, 792), work), (0, 0));
        assert_eq!(formats_position(rect(1800, 950, 362, 332), (482, 792), work), (1438, 248));
        let secondary = Some(rect(-1920, 0, 1920, 1040));
        assert_eq!(
            formats_position(rect(-1500, 300, 362, 332), (482, 792), secondary),
            (-1560, 70)
        );
        assert_eq!(formats_position(main, (3000, 2000), work), (0, 0));
        assert_eq!(formats_position(rect(0, 0, 362, 332), (482, 792), None), (-60, -230));
    }

    #[test]
    fn fits_formats_window_into_smaller_work_areas() {
        let frame = (2.0, 32.0);
        let normal = rect(0, 0, 1920, 1040);
        assert_eq!(
            fit_inner_size((480.0, 760.0), frame, normal, 1.0),
            (480.0, 760.0)
        );
        assert_eq!(
            fit_inner_size((480.0, 760.0), frame, rect(0, 0, 1366, 728), 1.0),
            (480.0, 696.0)
        );
        let scaled = fit_inner_size((480.0, 760.0), frame, normal, 1.5);
        assert_eq!(scaled.0, 480.0);
        assert!((scaled.1 - (1040.0 / 1.5 - 32.0)).abs() < 1e-9);
        assert_eq!(
            fit_inner_size((480.0, 760.0), frame, rect(0, 0, 300, 300), 1.0),
            (340.0, 360.0)
        );
        assert_eq!(
            fit_inner_size((400.0, 500.0), frame, normal, 1.0),
            (400.0, 500.0)
        );
    }
}
