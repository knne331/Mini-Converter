# Changelog

## 2.4.0 – 2027-01-01

### New

- Added a video encoding setting in the gear menu: choose **GPU (usually faster)** or **CPU (slower)**. The choice is saved and defaults to GPU. Mini Converter probes working hardware encoders once per process in parallel (4-second timeout): NVIDIA NVENC, AMD AMF, or Intel Quick Sync. The menu shows which GPU is available, explains that GPU only applies to H.264 targets with common 8-bit 4:2:0 videos, and disables GPU when none is found.
- GPU encoding speeds up H.264 targets (MP4, MOV, MKV, TS, 3GP) for standard-range 8-bit 4:2:0 videos (`yuv420p`, `nv12`, `nv21`). Compatible streams are still copied unchanged; WebM/VP9, GIF, other targets, 10-bit videos, and other pixel formats such as full-range `yuvj420p` keep the CPU encoder. If the GPU encoder fails during conversion, Mini Converter automatically retries the video with the CPU encoder and continues the progress from the last shown percentage.
- The CPU path keeps `libx264` with `veryfast` and CRF 15. GPU output uses NVENC `p4` HQ VBR CQ 19, AMF balanced CQP 18/20, or Quick Sync fast global quality 19. GPU output can be somewhat larger than CPU output. Speed gains depend on the video, resolution, and graphics card.
- The command line uses the same automatic GPU detection and CPU fallback.

## 2.3.0 – 2027-01-01

### Changed

- Faster video conversion: H.264 output (MP4, MKV, MOV, TS, 3GP) uses the `veryfast` x264 preset at the same CRF 15 quality, and WebM VP9 uses `cpu-used 4`. Output files from the fast preset can be somewhat larger; streams that can be copied are still copied unchanged.
- Faster PNG output and PDF pages: PNG uses the standard lossless compression level instead of the slowest level. Files stay lossless and only get slightly larger.
- More parallel work: fast conversions use up to six workers on processors with enough cores (at least three). Audio files convert two at a time on systems with at least six logical cores. Multi-page PDFs render up to four pages in parallel (two pages on quad-core CPUs), with at most one PDF job at a time, or two on systems with at least 12 logical cores, to avoid CPU oversubscription. Video conversions still run one at a time so each video gets the full CPU.
- Release builds use thin link-time optimization for faster compiled code.

## 2.2.0 – 2026-12-21

### New

- Added a small gear button in the bottom-right corner to switch the app between German and English. The choice is saved and applies to the main window, the formats window, dialogs, and messages. The app starts in German and remembers the selected language.
- Added the SignPath Foundation release-signing workflow in `.github/workflows/signpath-release.yml`. It signs the app executable, builds the NSIS installer around it, signs the installer, creates the updater signature for the final installer, and publishes the signed files to the GitHub release after approval.
- Added SignPath artifact configurations for the app executable and the NSIS installer in `.signpath/artifact-configurations/`.
- Added the public code signing policy (`CODE_SIGNING_POLICY.md`) and the SignPath Foundation setup guide (`docs/SIGNPATH_SETUP.md`).
- Added `scripts/stage-release.mjs` to prepare the versioned installer copy, `latest.json`, and `SHA256SUMS.txt` for release uploads.
- Added a German README (`README.de.md`), linked from the English README and back.

### Changed

- Both README screenshots now show the current app with the language gear button: `docs/screenshot-en.png` for the English README and an updated `docs/screenshot.png` for the German README.
- `scripts/build-installer.mjs` now accepts `TAURI_SIGNING_PRIVATE_KEY` from the environment, so GitHub Actions can use the updater key from repository secrets.
- The SignPath workflow now starts only manually (`workflow_dispatch`). Tag pushes no longer start failing runs or send failure emails before setup. After SignPath setup, uncomment the three tag-trigger lines in the workflow to run automatically on version tags.

## 2.1.1 – 2026-12-19

### Fixed

- The Explorer "Convert to" submenu appears again in the right-click menu. On Windows 11, it is under "Show more options".
- The update is also offered to installed 2.1.0 copies via the update check.

### Repository and release

- Published the source code, English README, screenshot, GPL license, changelog, and code-signing guide.
- Renamed the repository to `Mini-Converter`. Update URLs and download links use the new repository name.
- Added a versioned installer copy and `SHA256SUMS.txt` to the release.

## 2.1.0 – 2026-12-18

### New

- Parallel conversion: up to three fast files at the same time.
- New Explorer context submenu with direct target formats such as "Convert to PNG".
- File size before → after for each file.
- Last chosen target format is remembered; "Set all to…" sets the target for all files.
- Automatic updates with signed installer files.
