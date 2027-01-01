//! Hardware H.264 encoder detection for faster video conversion.
//!
//! FFmpeg ships hardware encoders even when the matching GPU driver is missing,
//! so each candidate is tested with a tiny three-frame encode once per process.

use crate::ffmpeg::{ffmpeg_path, hidden_command};
use serde::Serialize;
use std::path::Path;
use std::process::Stdio;
use std::sync::OnceLock;
use std::thread;
use std::time::{Duration, Instant};

const PROBE_TIMEOUT: Duration = Duration::from_secs(4);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HardwareEncoder {
    Nvenc,
    Amf,
    Qsv,
}

impl HardwareEncoder {
    const ALL: [Self; 3] = [Self::Nvenc, Self::Amf, Self::Qsv];

    pub fn name(self) -> &'static str {
        match self {
            Self::Nvenc => "NVIDIA (NVENC)",
            Self::Amf => "AMD (AMF)",
            Self::Qsv => "Intel (Quick Sync)",
        }
    }

    /// FFmpeg output options for H.264 encoding on this GPU. The probe and the
    /// real conversion use the same options so a working probe means a working encoder.
    pub fn args(self) -> &'static [&'static str] {
        match self {
            Self::Nvenc => &[
                "-c:v",
                "h264_nvenc",
                "-preset",
                "p4",
                "-tune",
                "hq",
                "-rc",
                "vbr",
                "-cq",
                "19",
                "-b:v",
                "0",
                "-pix_fmt",
                "yuv420p",
            ],
            Self::Amf => &[
                "-c:v",
                "h264_amf",
                "-quality",
                "balanced",
                "-rc",
                "cqp",
                "-qp_i",
                "18",
                "-qp_p",
                "20",
                "-pix_fmt",
                "yuv420p",
            ],
            Self::Qsv => &[
                "-c:v",
                "h264_qsv",
                "-preset",
                "fast",
                "-global_quality",
                "19",
                "-pix_fmt",
                "nv12",
            ],
        }
    }
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VideoGpuInfo {
    pub available: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

fn probe_encoder(ffmpeg: &Path, encoder: HardwareEncoder) -> bool {
    let mut command = hidden_command(ffmpeg);
    command.args([
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=256x256:r=30",
        "-frames:v",
        "3",
    ]);
    command.args(encoder.args());
    command.args(["-an", "-f", "null", "-"]);
    let Ok(mut child) = command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
    else {
        return false;
    };
    let deadline = Instant::now() + PROBE_TIMEOUT;
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return status.success(),
            Ok(None) if Instant::now() < deadline => thread::sleep(Duration::from_millis(20)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return false;
            }
        }
    }
}

fn detect() -> Option<HardwareEncoder> {
    let ffmpeg = ffmpeg_path().ok()?;
    // Probe in parallel so a hanging driver cannot block startup for the sum
    // of all timeouts. The priority order (NVENC, AMF, QSV) stays the same.
    let results: Vec<(HardwareEncoder, bool)> = std::thread::scope(|scope| {
        let handles: Vec<_> = HardwareEncoder::ALL
            .iter()
            .map(|&encoder| {
                let ffmpeg = &ffmpeg;
                scope.spawn(move || (encoder, probe_encoder(ffmpeg, encoder)))
            })
            .collect();
        handles
            .into_iter()
            .filter_map(|handle| handle.join().ok())
            .collect()
    });
    HardwareEncoder::ALL.into_iter().find(|encoder| {
        results
            .iter()
            .any(|(candidate, ok)| candidate == encoder && *ok)
    })
}

/// First working hardware encoder, cached for the lifetime of the process.
pub fn available() -> Option<HardwareEncoder> {
    static DETECTED: OnceLock<Option<HardwareEncoder>> = OnceLock::new();
    *DETECTED.get_or_init(detect)
}

pub fn info() -> VideoGpuInfo {
    match available() {
        Some(encoder) => VideoGpuInfo {
            available: true,
            name: Some(encoder.name().to_string()),
        },
        None => VideoGpuInfo {
            available: false,
            name: None,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encoder_args_target_h264_with_supported_pixel_formats() {
        for (encoder, codec, pix_fmt) in [
            (HardwareEncoder::Nvenc, "h264_nvenc", "yuv420p"),
            (HardwareEncoder::Amf, "h264_amf", "yuv420p"),
            (HardwareEncoder::Qsv, "h264_qsv", "nv12"),
        ] {
            let args = encoder.args();
            assert_eq!(args.get(0), Some(&"-c:v"));
            assert_eq!(args.get(1), Some(&codec));
            assert!(args.windows(2).any(|pair| pair == ["-pix_fmt", pix_fmt]));
            assert!(!args
                .windows(2)
                .any(|pair| pair == ["-c:v", "libx264"]));
            assert!(!encoder.name().is_empty());
        }
    }
}
