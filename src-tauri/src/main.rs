#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio;
mod cli;
mod commands;
mod convert;
mod data;
mod entities;
mod error;
mod ffmpeg;
mod formats;
mod i18n;
mod imaging;
mod media;
mod names;
mod pdf;
mod subtitle;
mod text;
mod types;
mod video;
mod video_gpu;
mod zip;

use std::sync::Mutex;
use tauri::{Emitter, Manager, RunEvent};

/// Paths passed to the GUI from Explorer or the command line.
pub struct PendingFiles(pub Mutex<Vec<String>>);

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if cli::is_cli_invocation(&args) {
        cli::attach_parent_console();
        let cli_root = std::env::temp_dir()
            .join(format!("MiniConverter-cli-{}", std::process::id()));
        convert::set_temp_root(cli_root.clone());
        let code = cli::run(&args);
        let _ = std::fs::remove_dir_all(&cli_root);
        std::process::exit(code);
    }
    let startup_files = cli::gui_file_args(args.iter());

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            let files = cli::gui_file_args(args.iter().skip(1));
            if !files.is_empty() {
                if let Some(pending) = app.try_state::<PendingFiles>() {
                    let mut guard = pending
                        .0
                        .lock()
                        .unwrap_or_else(|poisoned| poisoned.into_inner());
                    guard.extend(files);
                    drop(guard);
                    let _ = app.emit("mini:files", ());
                }
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(move |app| {
            convert::reset_temp_root();
            app.manage(PendingFiles(Mutex::new(startup_files)));
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::select_files,
            commands::describe_paths,
            commands::take_pending_files,
            commands::video_gpu_info,
            commands::begin_conversion,
            commands::convert_file,
            commands::cancel_conversion,
            commands::save_output,
            commands::save_outputs,
            commands::reveal_in_explorer,
            commands::open_formats,
            commands::set_language
        ]);

    let app = builder
        .build(tauri::generate_context!())
        .expect("Mini Converter konnte nicht gestartet werden.");

    app.run(|_app_handle, event| {
        if let RunEvent::Exit = event {
            media::cancel_jobs();
            convert::cleanup_temp_root();
        }
    });
}
