//! Command-line conversion and file arguments passed to the GUI.

use crate::convert;
use crate::formats::{
    category_for_format, default_target_for, format_label, normalize_format, output_options_for,
};
use crate::names::{basename, extname, unique_destination};
use crate::types::ConvertRequest;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

const HELP: &str = "\
Mini Converter - Kommandozeile

Aufruf:
  mini-converter.exe --convert <Datei>... [--to <Format>] [--out <Ordner>]

Optionen:
  --convert <Datei>...  Eine oder mehrere Dateien ohne Fenster umwandeln.
  --to <Format>         Zielformat, z. B. png, mp3 oder pdf.
                        Standard: passendes Zielformat wie im Fenster.
  --out <Ordner>        Zielordner. Standard: Ordner der Ausgangsdatei.
  -h, --help            Diese Hilfe anzeigen.
  -V, --version         Version anzeigen.

Ohne --convert öffnet Mini Converter Dateien im Fenster.
Vorhandene Dateien werden nicht überschrieben; es wird ein freier Name gewählt.
";

#[derive(Debug, PartialEq)]
enum ParsedArgs {
    Help,
    Version,
    Convert(CliOptions),
}

#[derive(Debug, PartialEq)]
struct CliOptions {
    inputs: Vec<String>,
    target: Option<String>,
    out_dir: Option<String>,
}

fn set_target(slot: &mut Option<String>, raw: &str) -> Result<(), String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Das Zielformat ist leer.".to_string());
    }
    if slot.is_some() {
        return Err("--to wurde mehrfach angegeben.".to_string());
    }
    *slot = Some(trimmed.to_string());
    Ok(())
}

fn set_out_dir(slot: &mut Option<String>, raw: &str) -> Result<(), String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Der Zielordner ist leer.".to_string());
    }
    if slot.is_some() {
        return Err("--out wurde mehrfach angegeben.".to_string());
    }
    *slot = Some(trimmed.to_string());
    Ok(())
}

fn parse_args(args: &[String]) -> Result<ParsedArgs, String> {
    let mut converting = false;
    let mut inputs = Vec::new();
    let mut target: Option<String> = None;
    let mut out_dir: Option<String> = None;
    let mut index = 0usize;
    while index < args.len() {
        let arg = args[index].as_str();
        match arg {
            "--help" | "-h" => return Ok(ParsedArgs::Help),
            "--version" | "-V" => return Ok(ParsedArgs::Version),
            "--convert" => {
                if converting {
                    return Err("--convert wurde mehrfach angegeben.".to_string());
                }
                converting = true;
            }
            "--to" => {
                index += 1;
                let value = args
                    .get(index)
                    .ok_or_else(|| "Nach --to fehlt das Zielformat.".to_string())?;
                set_target(&mut target, value)?;
            }
            "--out" => {
                index += 1;
                let value = args
                    .get(index)
                    .ok_or_else(|| "Nach --out fehlt der Zielordner.".to_string())?;
                set_out_dir(&mut out_dir, value)?;
            }
            "--" => {
                if !converting {
                    return Err("Nutze --convert <Datei>..., um Dateien umzuwandeln.".to_string());
                }
                inputs.extend(args[index + 1..].iter().cloned());
                break;
            }
            _ if arg.starts_with("--to=") => {
                set_target(&mut target, &arg["--to=".len()..])?;
            }
            _ if arg.starts_with("--out=") => {
                set_out_dir(&mut out_dir, &arg["--out=".len()..])?;
            }
            _ if arg.starts_with('-') => {
                return Err(format!("Unbekannte Option: {arg}"));
            }
            _ => {
                if !converting {
                    return Err(format!(
                        "Unerwarteter Aufruf: {arg}. Nutze --convert <Datei>."
                    ));
                }
                inputs.push(arg.to_string());
            }
        }
        index += 1;
    }
    if !converting {
        return Err("Nutze --convert <Datei>..., um Dateien ohne Fenster umzuwandeln.".to_string());
    }
    if inputs.is_empty() {
        return Err("Nach --convert fehlt mindestens eine Datei.".to_string());
    }
    Ok(ParsedArgs::Convert(CliOptions {
        inputs,
        target,
        out_dir,
    }))
}

pub fn is_cli_invocation(args: &[String]) -> bool {
    args.iter().any(|arg| arg.starts_with('-') && arg.len() > 1)
}

/// File paths from the command line that should be loaded into the GUI queue.
pub fn gui_file_args<'a>(args: impl Iterator<Item = &'a String>) -> Vec<String> {
    args.filter(|arg| !arg.is_empty() && !arg.starts_with('-'))
        .cloned()
        .collect()
}

static CONSOLE_ATTACHED: AtomicBool = AtomicBool::new(false);

/// Give CLI output a console in a GUI-subsystem Windows binary.
#[cfg(windows)]
pub fn attach_parent_console() {
    const ATTACH_PARENT_PROCESS: u32 = 0xFFFF_FFFF;
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn AttachConsole(process_id: u32) -> i32;
        fn SetConsoleOutputCP(code_page: u32) -> i32;
    }
    let attached = unsafe { AttachConsole(ATTACH_PARENT_PROCESS) != 0 };
    if attached {
        CONSOLE_ATTACHED.store(true, Ordering::SeqCst);
        unsafe {
            let _ = SetConsoleOutputCP(65001);
        }
    }
}

#[cfg(not(windows))]
pub fn attach_parent_console() {}

fn has_console() -> bool {
    CONSOLE_ATTACHED.load(Ordering::SeqCst)
}

/// Show errors from Explorer quick actions, where no console window exists.
fn show_error_box(message: &str) {
    #[cfg(all(windows, not(test)))]
    {
        #[link(name = "user32")]
        unsafe extern "system" {
            fn MessageBoxW(
                window: *mut core::ffi::c_void,
                text: *const u16,
                caption: *const u16,
                kind: u32,
            ) -> i32;
        }
        let text: Vec<u16> = message.encode_utf16().chain(std::iter::once(0)).collect();
        let caption: Vec<u16> = "Mini Converter"
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        const MB_OK: u32 = 0x0000_0000;
        const MB_ICONWARNING: u32 = 0x0000_0030;
        const MB_SETFOREGROUND: u32 = 0x0001_0000;
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                caption.as_ptr(),
                MB_OK | MB_ICONWARNING | MB_SETFOREGROUND,
            );
        }
    }
    #[cfg(not(all(windows, not(test))))]
    {
        let _ = message;
    }
}

fn note_error(first_error: &mut Option<String>, message: String) {
    eprintln!("{message}");
    if first_error.is_none() {
        *first_error = Some(message);
    }
}

fn fail_now(message: String) -> i32 {
    eprintln!("{message}");
    if !has_console() {
        show_error_box(&message);
    }
    1
}

static JOB_COUNTER: AtomicU64 = AtomicU64::new(0);

fn next_job_id() -> String {
    let count = JOB_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("cli-{}-{count}", std::process::id())
}

fn cleanup_job(id: &str) {
    let _ = std::fs::remove_dir_all(convert::temp_root().join(id));
}

/// Run the command-line interface and return the process exit code.
pub fn run(args: &[String]) -> i32 {
    match parse_args(args) {
        Ok(ParsedArgs::Help) => {
            print!("{HELP}");
            0
        }
        Ok(ParsedArgs::Version) => {
            println!("Mini Converter {}", env!("CARGO_PKG_VERSION"));
            0
        }
        Ok(ParsedArgs::Convert(options)) => run_convert(options),
        Err(message) => {
            eprintln!("Fehler: {message}\n");
            eprint!("{HELP}");
            if !has_console() {
                show_error_box(&format!("Fehler: {message}"));
            }
            2
        }
    }
}

fn run_convert(options: CliOptions) -> i32 {
    let mut first_error: Option<String> = None;
    let out_dir = match options.out_dir.as_deref() {
        Some(raw) => match std::path::absolute(Path::new(raw)) {
            Ok(path) => {
                if let Err(error) = std::fs::create_dir_all(&path) {
                    return fail_now(format!(
                        "Fehler: Zielordner konnte nicht angelegt werden: {error}"
                    ));
                }
                if !path.is_dir() {
                    return fail_now("Fehler: Der Zielordner ist kein Ordner.".to_string());
                }
                Some(path)
            }
            Err(error) => {
                return fail_now(format!("Fehler: Zielordner ist ungültig: {error}"));
            }
        },
        None => None,
    };
    let target_choice = options.target.as_deref().map(normalize_format);
    let total = options.inputs.len();
    let mut failures = 0usize;
    let mut reserved: HashSet<String> = HashSet::new();

    for (index, raw_input) in options.inputs.iter().enumerate() {
        let input_path = match std::path::absolute(Path::new(raw_input)) {
            Ok(path) => path,
            Err(error) => {
                note_error(
                    &mut first_error,
                    format!("Fehler: Ungültiger Pfad {raw_input}: {error}"),
                );
                failures += 1;
                continue;
            }
        };
        let path_text = input_path.to_string_lossy().to_string();
        let name = basename(&path_text);
        if !std::fs::metadata(&input_path).is_ok_and(|meta| meta.is_file()) {
            note_error(
                &mut first_error,
                format!("Fehler: {name}: Die Datei wurde nicht gefunden."),
            );
            failures += 1;
            continue;
        }
        let ext = normalize_format(&extname(&path_text));
        let Some(category) = category_for_format(&ext) else {
            note_error(
                &mut first_error,
                format!("Fehler: {name}: Dieses Format wird nicht unterstützt."),
            );
            failures += 1;
            continue;
        };
        let target = target_choice
            .clone()
            .unwrap_or_else(|| default_target_for(category, &ext));
        if !output_options_for(category, &ext)
            .iter()
            .any(|item| *item == target)
        {
            note_error(
                &mut first_error,
                format!(
                    "Fehler: {name}: Die Umwandlung nach {} wird nicht unterstützt.",
                    format_label(&target)
                ),
            );
            failures += 1;
            continue;
        }
        let Some(folder) = out_dir
            .clone()
            .or_else(|| input_path.parent().map(Path::to_path_buf))
        else {
            note_error(
                &mut first_error,
                format!("Fehler: {name}: Kein Zielordner gefunden."),
            );
            failures += 1;
            continue;
        };

        let id = next_job_id();
        println!(
            "[{}/{}] {} -> {}",
            index + 1,
            total,
            name,
            format_label(&target)
        );
        let request = ConvertRequest {
            id: id.clone(),
            path: path_text,
            name: name.clone(),
            category: category.to_string(),
            input_format: ext,
            target_format: target,
            settings: None,
        };
        convert::reset_cancel();
        let result = convert::convert_file(request, &|_, _| {});
        if !result.ok {
            note_error(
                &mut first_error,
                format!(
                    "Fehler bei {name}: {}",
                    result
                        .error
                        .unwrap_or_else(|| "Die Datei konnte nicht umgewandelt werden.".to_string())
                ),
            );
            cleanup_job(&id);
            failures += 1;
            continue;
        }
        if let Err(error) = std::fs::create_dir_all(&folder) {
            note_error(
                &mut first_error,
                format!("Fehler: Zielordner konnte nicht angelegt werden: {error}"),
            );
            cleanup_job(&id);
            failures += 1;
            continue;
        }
        let outputs = result.outputs.unwrap_or_default();
        if outputs.is_empty() {
            note_error(
                &mut first_error,
                format!("Fehler bei {name}: Keine Ausgabedatei erzeugt."),
            );
            cleanup_job(&id);
            failures += 1;
            continue;
        }
        for output in outputs {
            let source = PathBuf::from(&output.path);
            let destination = unique_destination(&folder, &output.name, &mut reserved);
            match std::fs::copy(&source, &destination) {
                Ok(_) => println!("Gespeichert: {}", destination.display()),
                Err(error) => {
                    note_error(
                        &mut first_error,
                        format!(
                            "Fehler: {} konnte nicht gespeichert werden: {error}",
                            output.name
                        ),
                    );
                    failures += 1;
                }
            }
        }
        cleanup_job(&id);
    }

    if failures > 0 {
        if !has_console() {
            let detail = first_error
                .unwrap_or_else(|| "Die Datei konnte nicht umgewandelt werden.".to_string());
            let message = if total == 1 {
                detail
            } else {
                format!(
                    "{failures} von {total} Dateien konnten nicht umgewandelt werden.\n\n{detail}"
                )
            };
            show_error_box(&message);
        }
        1
    } else {
        0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(items: &[&str]) -> Vec<String> {
        items.iter().map(|item| item.to_string()).collect()
    }

    #[test]
    fn parses_cli_arguments() {
        let parsed = parse_args(&args(&[
            "--to", "png", "--convert", "a.jpg", "b.webp", "--out", "ziel", "--",
            "--nicht-option",
        ]))
        .expect("valid arguments");
        assert_eq!(
            parsed,
            ParsedArgs::Convert(CliOptions {
                inputs: vec![
                    "a.jpg".to_string(),
                    "b.webp".to_string(),
                    "--nicht-option".to_string()
                ],
                target: Some("png".to_string()),
                out_dir: Some("ziel".to_string()),
            })
        );
        assert_eq!(
            parse_args(&args(&["--convert=foo"])).expect_err("--convert= is not supported"),
            "Unbekannte Option: --convert=foo"
        );
        assert_eq!(
            parse_args(&args(&["--convert", "a.txt", "--to=md", "--out=out"]))
                .expect("inline values"),
            ParsedArgs::Convert(CliOptions {
                inputs: vec!["a.txt".to_string()],
                target: Some("md".to_string()),
                out_dir: Some("out".to_string()),
            })
        );
        assert_eq!(
            parse_args(&args(&["--help"])).expect("help"),
            ParsedArgs::Help
        );
        assert_eq!(
            parse_args(&args(&["--version"])).expect("version"),
            ParsedArgs::Version
        );
    }

    #[test]
    fn rejects_invalid_cli_arguments() {
        assert!(parse_args(&args(&["a.png"])).is_err());
        assert!(parse_args(&args(&["--convert"])).is_err());
        assert!(parse_args(&args(&["--convert", "a.png", "--to"])).is_err());
        assert!(parse_args(&args(&["--convert", "a.png", "--out"])).is_err());
        assert!(parse_args(&args(&["--convert", "a.png", "--to", "png", "--to", "jpg"])).is_err());
        assert!(parse_args(&args(&["--convert", "a.png", "--out", "a", "--out", "b"])).is_err());
        assert!(parse_args(&args(&["--unbekannt"])).is_err());
        assert!(parse_args(&args(&["--convert", "a.png", "--to="])).is_err());
    }

    #[test]
    fn identifies_cli_and_gui_arguments() {
        assert!(is_cli_invocation(&args(&["--convert", "a.png"])));
        assert!(is_cli_invocation(&args(&["--help"])));
        assert!(is_cli_invocation(&args(&["--to", "png"])));
        assert!(is_cli_invocation(&args(&["--unbekannt"])));
        assert!(is_cli_invocation(&args(&["--convert=a.png"])));
        assert!(!is_cli_invocation(&args(&["C:\\Bild.png"])));
        assert!(!is_cli_invocation(&args(&["C:\\Bild.png", "C:\\zwei.jpg"])));
        assert_eq!(run(&args(&["--to", "png"])), 2);
        assert_eq!(run(&args(&["--unbekannt"])), 2);
        assert_eq!(run(&args(&["--convert=a.png"])), 2);
        assert_eq!(
            gui_file_args(args(&["--flag", "C:\\eins.png", "C:\\zwei.jpg"]).iter()),
            vec!["C:\\eins.png".to_string(), "C:\\zwei.jpg".to_string()]
        );
    }

    #[test]
    fn converts_files_from_command_line() {
        let dir = std::env::temp_dir().join(format!("mini-cli-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let input_dir = dir.join("ein");
        let out_dir = dir.join("aus");
        std::fs::create_dir_all(&input_dir).expect("create input dir");
        let first = input_dir.join("eins.json");
        let second = input_dir.join("zwei.json");
        std::fs::write(&first, r#"{"name":"Anna"}"#).expect("write first input");
        std::fs::write(&second, r#"{"name":"Ben"}"#).expect("write second input");

        let code = run(&args(&[
            "--convert",
            &first.to_string_lossy(),
            &second.to_string_lossy(),
            "--out",
            &out_dir.to_string_lossy(),
        ]));
        assert_eq!(code, 0);
        let first_out = out_dir.join("eins.csv");
        assert!(first_out.is_file());
        assert!(out_dir.join("zwei.csv").is_file());
        let first_text = std::fs::read_to_string(&first_out).expect("read csv");
        assert!(first_text.contains("Anna"));

        // A second run must not overwrite the existing output.
        let again = run(&args(&[
            "--convert",
            &first.to_string_lossy(),
            "--out",
            &out_dir.to_string_lossy(),
        ]));
        assert_eq!(again, 0);
        assert!(out_dir.join("eins (1).csv").is_file());

        let unsupported = run(&args(&[
            "--convert",
            &first.to_string_lossy(),
            "--to",
            "exe",
            "--out",
            &out_dir.to_string_lossy(),
        ]));
        assert_eq!(unsupported, 1);

        let _ = std::fs::remove_dir_all(&dir);
    }
}
