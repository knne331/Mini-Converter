# Changelog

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
