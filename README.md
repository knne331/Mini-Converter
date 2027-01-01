<p align="center">
  <strong>English</strong> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img src="build/icon.png" alt="Mini Converter icon" width="112">
</p>

<h1 align="center">Mini Converter</h1>

<p align="center">
  A small file converter for Windows. Local, private, free, and written in Rust.
</p>

<p align="center">
  <a href="https://github.com/knne331/Mini-Converter/releases/latest"><img alt="Latest version" src="https://img.shields.io/github/v/release/knne331/Mini-Converter?label=Version"></a>
  <a href="https://github.com/knne331/Mini-Converter/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/knne331/Mini-Converter/total?label=Downloads"></a>
  <img alt="Windows 10 and 11, 64-bit" src="https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0078D4?logo=windows">
  <a href="LICENSE"><img alt="License GPL-3.0-or-later" src="https://img.shields.io/github/license/knne331/Mini-Converter"></a>
</p>

<p align="center">
  <img src="docs/screenshot-en.png" alt="Mini Converter main window in English" width="360">
</p>

Mini Converter converts images, PDFs, audio, video, text, subtitles, and data files on your PC. Your files stay on your computer. There are no uploads, no account, no ads, and no telemetry.

This repository contains the source code, releases, and the signed update channel for the app.

## Download

Get the latest version from the [Releases page](https://github.com/knne331/Mini-Converter/releases/latest). The direct download is called `MiniConverter-Setup.exe` and is about 32 MB. Each release also includes the same installer with a versioned name, currently `Mini-Converter-2.4.0-Setup.exe`.

**[Download Mini Converter for Windows](https://github.com/knne331/Mini-Converter/releases/latest/download/MiniConverter-Setup.exe)**

- Windows 10 or Windows 11, 64-bit
- Installs for the signed-in user
- The installer sets up Mini Converter
- If Microsoft Edge WebView2 is missing, the setup installs the required component
- Existing files are never overwritten during conversion. Mini Converter picks a free name instead

Every release includes a `SHA256SUMS.txt` file to verify downloads. The files `latest.json` and `MiniConverter-Setup.exe.sig` are used for automatic updates. See the [Code signing policy](CODE_SIGNING_POLICY.md) for signing, team roles, and privacy details.

### Windows SmartScreen note

The 2.4.0 installer does not have a Windows code signature yet. Windows SmartScreen may show a warning such as "Windows protected your PC" on first launch. The repository contains the SignPath Foundation signing workflow; signed installers will be published after SignPath approves the project. Check the file with `SHA256SUMS.txt` if a warning appears. If the hash matches, start the file via "More info" → "Run anyway".

Check the checksum on Windows:

```powershell
Get-FileHash .\MiniConverter-Setup.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

The value from `Get-FileHash` must match the entry in `SHA256SUMS.txt`. The update files for automatic updates are signed separately. This lets the app verify that an update comes from this project. For Windows code-signing options and requirements, see [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md). For SignPath Foundation signing, see the [Code signing policy](CODE_SIGNING_POLICY.md) and [docs/SIGNPATH_SETUP.md](docs/SIGNPATH_SETUP.md).

## Features

- **Many formats:** Convert images, PDFs, audio, video, text, subtitles, and data files.
- **Multiple files:** Add up to 200 files to the list and convert them in one run.
- **Fast:** Fast conversions run in parallel on up to six workers, depending on the processor. Audio files convert two at a time on systems with at least six logical cores. Multi-page PDFs render up to four pages in parallel, with one PDF job at a time (two on systems with at least 12 logical cores). Videos convert one at a time. A graphics card can speed up H.264 targets; otherwise the CPU encodes. H.264 and VP9 video output uses fast high-quality presets, which can produce somewhat larger files.
- **Simple selection:** Pick a target format per file, or use "Set all to…" for all matching files. Mini Converter remembers the last target format.
- **File sizes at a glance:** Shows the size before and after conversion for each file.
- **Flexible saving:** Save next to the original file or in a folder of your choice.
- **Explorer menu:** Right-click a file → **Convert with Mini Converter** opens the app. The **Convert to** submenu offers direct targets such as "Convert to PNG". On Windows 11, find these entries under **Show more options**.
- **Automatic updates:** The app checks for new versions on startup and via the **Updates** button. Updates are signed and downloaded from this repository.
- **Command line:** Convert files without a window, for example for batches or other programs.
- **Settings:** Use the small gear button in the bottom-right corner to open the settings: language (German/English) and video encoding (GPU usually faster or CPU slower). Mini Converter remembers both choices.
- **No ads and no paid content:** Every feature is free. There are no ads, no paid tiers, and no account.
- **Written in Rust:** The conversion engine and backend are built in Rust for fast, optimized performance and efficient use of system resources.

## Supported formats

| Area | Input | Output |
| --- | --- | --- |
| Images & PDF | JPG, PNG, WebP, AVIF, GIF, TIFF, BMP, SVG, HEIC, PDF, TGA, PSD, QOI, PCX, PPM, EXR, JP2, and more | JPG, PNG, WebP, AVIF, TIFF, GIF, BMP, PDF, TGA, QOI, PCX, PPM, EXR, SGI, DPX, JP2; animated GIFs can also become video |
| Audio | MP3, WAV, OGG, M4A, AAC, FLAC, OPUS, AIFF, WMA, AMR, MKA, AC3, EAC3, APE, WV, TTA, CAF, AU, VOC, DSF, DTS, SPX, MP2 | MP3, WAV, OGG, OPUS, FLAC, M4A, AAC, AIFF, WMA, AC3, EAC3, MP2, MKA, CAF, AU, WV, TTA, SPX, VOC |
| Video | MP4, M4V, MOV, MKV, WebM, AVI, WMV, FLV, MPG, MPEG, 3GP, 3G2, TS, M2TS, VOB, ASF, OGV, M2V, NUT, RM, IVF, Y4M, MXF, DV | MP4, MKV, MOV, WebM, AVI, WMV, FLV, MPG, TS, 3GP, OGV, GIF |
| Text & documents | TXT, MD, HTML, LOG, RTF, DOCX, ODT, EPUB, PPTX | TXT, MD, HTML |
| Subtitles | SRT, VTT, ASS | SRT, VTT, TXT |
| Data | JSON, JSONL, YAML, TOML, XML, CSV, TSV, INI, XLSX | JSON, JSONL, YAML, TOML, XML, CSV, TSV, INI |

In total, the installer supports 131 file extensions, including common aliases such as `.jpeg`, `.htm`, `.yml`, and `.markdown`. The **Formats** button in the app shows the full list.

## Usage

1. Drag files into the window or click **Select files**.
2. Choose a target format for each file. Use **Set all to…** to set one shared target for all matching files.
3. If needed, open the settings (gear button, bottom right) and choose **GPU** (usually faster) or **CPU** (slower) under **Video encoding**.
4. Click **Convert**.
5. If "Save in the same folder as original" is not enabled, choose where to save.

Explorer context menu:

- **Convert with Mini Converter** opens the selected file in the app.
- **Convert to → Convert to PNG** (or another quick target) converts the file directly and saves it in the source folder.

### GPU and CPU encoding

The **Video encoding** setting in the gear menu controls how videos are encoded:

- **GPU (usually faster):** Mini Converter checks at startup whether a hardware encoder works (NVIDIA NVENC, AMD AMF, or Intel Quick Sync). The GPU speeds up H.264 targets (MP4, MOV, MKV, TS, 3GP) for common 8-bit 4:2:0 videos. The speed gain depends on the video and graphics card. The output can be somewhat larger than with the CPU.
- **CPU (slower):** Encoding always runs on the processor. This works on every PC and produces the previous output.
- Compatible streams are still copied without re-encoding; the setting has no effect then. WebM/VP9, GIF, other targets, and 10-bit videos or other pixel formats (e.g. full range) always use the CPU.
- If GPU encoding fails during a conversion, Mini Converter automatically retries the video with the CPU. The choice is saved; the default is GPU.
- The command line uses the GPU automatically when it is available and falls back to the CPU otherwise.

## Command line

The installed `mini-converter.exe` also works without a window:

```powershell
& "$env:LOCALAPPDATA\Mini Converter\mini-converter.exe" --convert "photo.jpg" --to png --out "C:\Output"
& "$env:LOCALAPPDATA\Mini Converter\mini-converter.exe" --convert a.json b.json --to csv --out "C:\Output"
```

Options:

- `--convert <file>...` converts one or more files without a window.
- `--to <format>` sets the target format, for example `png`, `mp3`, or `pdf`. If omitted, Mini Converter picks the matching default target.
- `--out <folder>` sets the output folder. If omitted, files are saved in the source file's folder.
- `--help` and `--version` show help and version information.

## Automatic updates

On startup and when clicking **Updates**, Mini Converter downloads `latest.json` from the latest release of this repository. If a newer version is available, the app downloads the signed installer, verifies the signature, installs the update, and restarts.

- `latest.json` describes the version, release notes, signature, and download URL.
- `MiniConverter-Setup.exe` is the installer and the update file.
- `MiniConverter-Setup.exe.sig` is the matching signature.

The public verification key is stored in `src-tauri/tauri.conf.json`. The private key is not part of the repository.

## Windows code signing

Windows code signing is separate from the update signature. The app's automatic updates already use a minisign signature. The current installer does not have an Authenticode code signature yet, so SmartScreen can warn on first launch.

The release workflow in `.github/workflows/signpath-release.yml` signs the app executable and the installer through [SignPath Foundation](https://signpath.org/). The workflow first signs `mini-converter.exe`, then builds the installer around the signed executable, signs the installer, and finally creates the updater signature for the signed installer. The needed SignPath project settings and GitHub secrets are described in [docs/SIGNPATH_SETUP.md](docs/SIGNPATH_SETUP.md). See [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md) for all options and requirements.

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

- Authors and committers: [knne331](https://github.com/knne331)
- Reviewers: [knne331](https://github.com/knne331)
- Approvers: [knne331](https://github.com/knne331)

Mini Converter is a one-person open-source project. Releases are built by GitHub Actions on GitHub-hosted runners from this repository. Every signed release must be approved manually in SignPath before signing. Signed files carry the product name `Mini Converter` and the release version.

Privacy: Mini Converter converts files locally, collects no telemetry or user files, and contacts GitHub only for update checks and downloads. During installation, Microsoft's WebView2 bootstrapper may download the WebView2 Runtime from Microsoft if it is missing. See [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md) for the full policy and privacy links.

## Development and build

Requirements for a local build on Windows:

- [Bun](https://bun.sh/)
- [Rust](https://rustup.rs/) with the MSVC toolchain
- Visual Studio Build Tools with the "Desktop development with C++" workload
- Microsoft Edge WebView2 Runtime (included in Windows 11)

Commands in the project folder:

```powershell
bun install
bun run dev
```

Check and build:

```powershell
bun run typecheck
cargo test --manifest-path src-tauri/Cargo.toml
bun run build:installer
```

`bun run build:installer` first generates the Explorer menu entries from `src/shared/formats.ts`, builds the UI, and creates the NSIS installer under `src-tauri/target/release/bundle/nsis/`.

Both `build:installer` and `package` need a signing key because they create the updater signature. Place it at `src-tauri/keys/updater.key`, set `MINI_UPDATER_KEY_FILE` to another file, or provide `TAURI_SIGNING_PRIVATE_KEY` in the environment. GitHub Actions uses the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` for the same key. The key folder and `release/` are excluded from Git.

`bun run package` builds the installer, copies release files to `release/`, writes `release/update/latest.json`, stages the versioned installer copy and `SHA256SUMS.txt`, and installs the version locally.

### Publishing a new release

For SignPath-signed releases, run the **Sign Windows release with SignPath** workflow manually and enable **publish_release**. The workflow is manual-only and does not run on tag pushes until you uncomment the tag trigger in `.github/workflows/signpath-release.yml` after SignPath setup; this avoids failed runs before the credentials exist. After you approve both signing requests in SignPath, the workflow uploads the five signed files to the GitHub release, or creates the release and marks it as latest. Full setup: [docs/SIGNPATH_SETUP.md](docs/SIGNPATH_SETUP.md).

Local unsigned builds use these steps:

1. Keep the version the same in `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`.
2. Run checks and packaging: `bun run typecheck`, `cargo test --manifest-path src-tauri/Cargo.toml`, `bun run package`.
3. Create a new GitHub release with tag `v<version>` and mark it as the latest release.
4. Upload these files from `release/`: `latest.json`, `MiniConverter-Setup.exe`, `MiniConverter-Setup.exe.sig`, `Mini-Converter-<version>-Setup.exe`, and `SHA256SUMS.txt`.

The app's update URL always points to the latest release. The new release must therefore be marked as "Latest".

## Project structure

| Path | Contents |
| --- | --- |
| `src/renderer/` | App UI (TypeScript, HTML, CSS) |
| `src/shared/` | Format list and shared types |
| `src-tauri/src/` | Rust backend: conversion, files, Explorer, CLI, and updates |
| `src-tauri/windows/installer-hooks.nsh` | Generated Explorer menu entries for the installer |
| `src-tauri/tauri.conf.json` | Tauri configuration, version, update URL, and verification key |
| `scripts/` | Build, install, update, and release scripts |
| `.github/workflows/` | GitHub Actions workflow for SignPath signing |
| `.signpath/artifact-configurations/` | SignPath artifact configurations for the app and installer |
| `CODE_SIGNING_POLICY.md` | Public code signing, team, and privacy policy |
| `build/` | App icons |
| `docs/` | README screenshots, code-signing guide, and SignPath setup guide |
| `src-tauri/keys/` | Local signing key (not in the repository) |

## License

Mini Converter is licensed under the GNU General Public License v3.0 or later (`GPL-3.0-or-later`). See [LICENSE](LICENSE).

Report bugs and feature requests via [GitHub Issues](https://github.com/knne331/Mini-Converter/issues).
