//! Format catalog, ported from `mini-converter/src/shared/formats.ts`.

pub const CATEGORY_IDS: [&str; 6] = ["visual", "audio", "video", "text", "subtitle", "data"];

pub const VISUAL_INPUTS: &[&str] = &[
    "jpg", "png", "webp", "avif", "gif", "tiff", "bmp", "svg", "heic", "pdf", "tga", "psd", "qoi",
    "pcx", "ppm", "pgm", "pbm", "exr", "hdr", "sgi", "dds", "dpx", "jp2", "jls", "pfm", "pam",
    "wbmp", "xbm", "xpm", "xwd", "fits", "ico",
];
pub const IMAGE_OUTPUTS: &[&str] = &[
    "jpg", "png", "webp", "avif", "tiff", "gif", "bmp", "pdf", "tga", "qoi", "pcx", "ppm", "exr",
    "sgi", "dpx", "jp2",
];
pub const PDF_OUTPUTS: &[&str] = &[
    "jpg", "png", "webp", "avif", "tiff", "gif", "bmp", "tga", "qoi", "pcx", "ppm", "exr", "sgi",
    "dpx", "jp2",
];
pub const AUDIO_INPUTS: &[&str] = &[
    "mp3", "wav", "ogg", "m4a", "aac", "flac", "opus", "aiff", "wma", "amr", "mka", "ac3", "eac3",
    "ape", "wv", "tta", "caf", "au", "voc", "dsf", "dts", "spx", "mp2",
];
pub const AUDIO_OUTPUTS: &[&str] = &[
    "mp3", "wav", "ogg", "opus", "flac", "m4a", "aac", "aiff", "wma", "ac3", "eac3", "mp2", "mka",
    "caf", "au", "wv", "tta", "spx", "voc",
];
pub const VIDEO_INPUTS: &[&str] = &[
    "mp4", "m4v", "mov", "mkv", "webm", "avi", "wmv", "flv", "mpg", "mpeg", "3gp", "3g2", "ts",
    "m2ts", "vob", "asf", "ogv", "m2v", "nut", "rm", "ivf", "y4m", "mxf", "dv",
];
pub const VIDEO_OUTPUTS: &[&str] = &[
    "mp4", "mkv", "mov", "webm", "avi", "wmv", "flv", "mpg", "ts", "3gp", "ogv", "gif",
];
pub const TEXT_INPUTS: &[&str] = &[
    "txt", "md", "html", "log", "rtf", "docx", "odt", "epub", "pptx",
];
pub const TEXT_OUTPUTS: &[&str] = &["txt", "md", "html"];
pub const SUBTITLE_INPUTS: &[&str] = &["srt", "vtt", "ass"];
pub const SUBTITLE_OUTPUTS: &[&str] = &["srt", "vtt", "txt"];
pub const DATA_INPUTS: &[&str] = &[
    "json", "jsonl", "yaml", "toml", "xml", "csv", "tsv", "ini", "xlsx",
];
pub const DATA_OUTPUTS: &[&str] = &["json", "jsonl", "yaml", "toml", "xml", "csv", "tsv", "ini"];

pub fn normalize_format(raw: &str) -> String {
    let without_dot = raw.strip_prefix('.').unwrap_or(raw);
    let lower = without_dot.trim().to_lowercase();
    match lower.as_str() {
        "jpeg" | "jpe" | "jfif" => "jpg".to_string(),
        "tif" => "tiff".to_string(),
        "heif" => "heic".to_string(),
        "apng" => "png".to_string(),
        "yml" => "yaml".to_string(),
        "oga" => "ogg".to_string(),
        "aif" | "aifc" => "aiff".to_string(),
        "m4b" | "m4r" => "m4a".to_string(),
        "adts" => "aac".to_string(),
        "snd" => "au".to_string(),
        "ndjson" => "jsonl".to_string(),
        "htm" | "xhtml" => "html".to_string(),
        "markdown" => "md".to_string(),
        "properties" => "ini".to_string(),
        "j2k" | "jpx" | "jpf" | "jpm" => "jp2".to_string(),
        "mts" | "m2t" => "m2ts".to_string(),
        "ogm" => "ogv".to_string(),
        "f4v" => "mp4".to_string(),
        "docm" | "dotx" => "docx".to_string(),
        "ott" => "odt".to_string(),
        "ssa" => "ass".to_string(),
        _ => lower,
    }
}

pub fn category_for_format(format: &str) -> Option<&'static str> {
    let canonical = normalize_format(format);
    for category in CATEGORY_IDS {
        if inputs_for(category).contains(&canonical.as_str()) {
            return Some(category);
        }
    }
    None
}

pub fn inputs_for(category: &str) -> &'static [&'static str] {
    match category {
        "visual" => VISUAL_INPUTS,
        "audio" => AUDIO_INPUTS,
        "video" => VIDEO_INPUTS,
        "text" => TEXT_INPUTS,
        "subtitle" => SUBTITLE_INPUTS,
        "data" => DATA_INPUTS,
        _ => &[],
    }
}

pub fn format_label(format: &str) -> String {
    normalize_format(format).to_uppercase()
}

pub fn output_options_for(category: &str, input_format: &str) -> Vec<&'static str> {
    let input = normalize_format(input_format);
    let pool: Vec<&'static str> = match category {
        "visual" => {
            if input == "gif" {
                IMAGE_OUTPUTS
                    .iter()
                    .chain(VIDEO_OUTPUTS.iter())
                    .copied()
                    .collect()
            } else if input == "pdf" {
                PDF_OUTPUTS.to_vec()
            } else {
                IMAGE_OUTPUTS.to_vec()
            }
        }
        "audio" => AUDIO_OUTPUTS.to_vec(),
        "video" => VIDEO_OUTPUTS.to_vec(),
        "text" => TEXT_OUTPUTS.to_vec(),
        "subtitle" => SUBTITLE_OUTPUTS.to_vec(),
        "data" => DATA_OUTPUTS.to_vec(),
        _ => Vec::new(),
    };
    pool.into_iter().filter(|item| *item != input).collect()
}

/// Default target format for a file, matching `defaultTargetFor` in the UI.
pub fn default_target_for(category: &str, input_format: &str) -> String {
    let input = normalize_format(input_format);
    let preferred = match category {
        "visual" => match input.as_str() {
            "png" => "jpg",
            "avif" | "tiff" | "heic" => "jpg",
            "jpg" => "png",
            _ => "png",
        },
        "audio" => if input == "mp3" { "wav" } else { "mp3" },
        "video" => if input == "mp4" { "mkv" } else { "mp4" },
        "text" => match input.as_str() {
            "md" => "html",
            "txt" => "md",
            _ => "txt",
        },
        "subtitle" => if input == "srt" { "vtt" } else { "srt" },
        _ => if input == "json" { "csv" } else { "json" },
    };
    let options = output_options_for(category, &input);
    if options.contains(&preferred) {
        preferred.to_string()
    } else {
        options.first().copied().unwrap_or(preferred).to_string()
    }
}

/// Filter for the open dialog: display name and file extensions (including aliases).
pub fn open_filter(category: &str) -> (&'static str, &'static [&'static str]) {
    const VISUAL_OPEN: &[&str] = &[
        "jpg", "jpeg", "jpe", "jfif", "png", "apng", "webp", "avif", "gif", "tiff", "tif", "bmp",
        "svg", "heic", "heif", "pdf", "tga", "psd", "qoi", "pcx", "ppm", "pgm", "pbm", "exr",
        "hdr", "sgi", "dds", "dpx", "jp2", "j2k", "jpx", "jpf", "jpm", "jls", "pfm", "pam", "wbmp",
        "xbm", "xpm", "xwd", "fits", "ico",
    ];
    const AUDIO_OPEN: &[&str] = &[
        "mp3", "wav", "ogg", "oga", "m4a", "m4b", "m4r", "aac", "adts", "flac", "opus", "aiff",
        "aif", "aifc", "wma", "amr", "mka", "ac3", "eac3", "ape", "wv", "tta", "caf", "au", "snd",
        "voc", "dsf", "dts", "spx", "mp2",
    ];
    const VIDEO_OPEN: &[&str] = &[
        "mp4", "f4v", "m4v", "mov", "mkv", "webm", "avi", "wmv", "flv", "mpg", "mpeg", "3gp",
        "3g2", "ts", "m2ts", "mts", "m2t", "vob", "asf", "ogv", "ogm", "m2v", "nut", "rm", "ivf",
        "y4m", "mxf", "dv",
    ];
    const TEXT_OPEN: &[&str] = &[
        "txt", "md", "markdown", "html", "htm", "xhtml", "log", "rtf", "docx", "docm", "dotx",
        "odt", "ott", "epub", "pptx",
    ];
    const SUBTITLE_OPEN: &[&str] = &["srt", "vtt", "ass", "ssa"];
    const DATA_OPEN: &[&str] = &[
        "json", "jsonl", "ndjson", "yaml", "yml", "toml", "xml", "csv", "tsv", "ini", "properties",
        "xlsx",
    ];
    match category {
        "audio" => ("Audiodateien", AUDIO_OPEN),
        "video" => ("Videodateien", VIDEO_OPEN),
        "text" => ("Text- und Dokumentdateien", TEXT_OPEN),
        "subtitle" => ("Untertiteldateien", SUBTITLE_OPEN),
        "data" => ("Datendateien", DATA_OPEN),
        _ => ("Bilder & PDF", VISUAL_OPEN),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_and_maps_formats() {
        assert_eq!(normalize_format(" .JPEG "), ".jpeg");
        assert_eq!(normalize_format(".JPEG"), "jpg");
        assert_eq!(normalize_format("HEIF"), "heic");
        assert_eq!(normalize_format("yml"), "yaml");
        assert_eq!(normalize_format("htm"), "html");
        assert_eq!(normalize_format("mts"), "m2ts");
        assert_eq!(normalize_format("ssa"), "ass");
        assert_eq!(category_for_format("MP3"), Some("audio"));
        assert_eq!(category_for_format("tif"), Some("visual"));
        assert_eq!(category_for_format("mp4"), Some("video"));
        assert_eq!(category_for_format("docx"), Some("text"));
        assert_eq!(category_for_format("srt"), Some("subtitle"));
        assert_eq!(category_for_format("xlsx"), Some("data"));
        assert_eq!(category_for_format("exe"), None);
        assert_eq!(format_label("jpeg"), "JPG");
        assert_eq!(category_for_format("jpg"), Some("visual"));
        assert_eq!(category_for_format("ico"), Some("visual"));
        assert_eq!(output_options_for("visual", "pdf").len(), PDF_OUTPUTS.len());
        let gif_options = output_options_for("visual", "gif");
        assert!(gif_options.contains(&"mp4"));
        assert!(!gif_options.contains(&"gif"));
        assert_eq!(output_options_for("data", "json").len(), DATA_OUTPUTS.len() - 1);
        assert_eq!(
            output_options_for("subtitle", "srt"),
            vec!["vtt", "txt"]
        );
        assert_eq!(open_filter("text").0, "Text- und Dokumentdateien");
    }

    #[test]
    fn picks_default_targets_like_the_ui() {
        assert_eq!(default_target_for("visual", "png"), "jpg");
        assert_eq!(default_target_for("visual", "jpg"), "png");
        assert_eq!(default_target_for("visual", "webp"), "png");
        assert_eq!(default_target_for("visual", "heic"), "jpg");
        assert_eq!(default_target_for("visual", "gif"), "png");
        assert_eq!(default_target_for("visual", "pdf"), "png");
        assert_eq!(default_target_for("audio", "mp3"), "wav");
        assert_eq!(default_target_for("audio", "flac"), "mp3");
        assert_eq!(default_target_for("video", "mp4"), "mkv");
        assert_eq!(default_target_for("video", "mkv"), "mp4");
        assert_eq!(default_target_for("text", "md"), "html");
        assert_eq!(default_target_for("text", "txt"), "md");
        assert_eq!(default_target_for("text", "docx"), "txt");
        assert_eq!(default_target_for("subtitle", "srt"), "vtt");
        assert_eq!(default_target_for("subtitle", "vtt"), "srt");
        assert_eq!(default_target_for("data", "json"), "csv");
        assert_eq!(default_target_for("data", "yaml"), "json");
    }
}
