# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

Mini Converter is a free, ad-free, non-commercial open-source project licensed under the GNU General Public License v3.0 or later (`GPL-3.0-or-later`). The complete source code and build scripts are in the public repository [knne331/Mini-Converter](https://github.com/knne331/Mini-Converter).

## Team roles

Mini Converter is maintained by one person, who holds all signing roles:

- Authors and committers: [knne331](https://github.com/knne331)
- Reviewers: [knne331](https://github.com/knne331)
- Approvers: [knne331](https://github.com/knne331)

## Signing process

- Releases are built by GitHub Actions on GitHub-hosted runners from source code in this repository.
- The Windows app executable is signed first. The NSIS installer is then built around the signed executable and signed in a second signing request.
- Every signing request is approved manually in SignPath before SignPath signs the files.
- Windows shows **SignPath Foundation** as the publisher of signed files. SignPath Foundation holds the signing certificate and private key.
- The app's automatic updates use a separate minisign signature. A local copy of the private key is kept in `src-tauri/keys/` outside Git, and a protected copy is stored as a GitHub Actions secret for release signing. The private key is never committed to the repository.
- Signed files carry the product name `Mini Converter` and the release version.
- The workflow and artifact configurations are in [`.github/workflows/signpath-release.yml`](.github/workflows/signpath-release.yml) and [`.signpath/artifact-configurations/`](.signpath/artifact-configurations/).

## Privacy policy

Mini Converter does not collect or send personal data, telemetry, analytics, or user files. File conversion runs locally on the user's computer. The program does not transfer information to other networked systems unless requested by the user or the person installing or operating it, with these exceptions:

- **Update checks and downloads:** The app contacts GitHub at startup and when the user clicks **Updates** to read `latest.json` and download a newer release. See the [GitHub General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).
- **Microsoft Edge WebView2:** The installer includes Microsoft's WebView2 bootstrapper. If the WebView2 Runtime is missing, the bootstrapper downloads it from Microsoft during installation. WebView2 is a Microsoft system component and is governed by the [Microsoft Privacy Statement](https://privacy.microsoft.com/privacystatement).
- **FFmpeg:** Mini Converter embeds an FFmpeg executable for media conversion. FFmpeg runs locally and makes no network connections. See the [FFmpeg legal page](https://ffmpeg.org/legal.html).

The app has no account, no ads, no paid content, and no paid tiers. Users can uninstall Mini Converter with the Windows uninstaller created by the installer.

## What is signed

The Windows code signature covers the installed `mini-converter.exe` and the NSIS installer (`MiniConverter-Setup.exe`). Automatic update files also have a separate signature stored in `MiniConverter-Setup.exe.sig` and `latest.json`. The NSIS uninstaller is generated on the user's PC during installation; SignPath cannot sign inside the NSIS archive, so the generated uninstaller is not Authenticode-signed.

The current 2.2.0 release was published before SignPath Foundation approval. Signed installers replace it after SignPath approves the project. See [docs/SIGNPATH_SETUP.md](docs/SIGNPATH_SETUP.md) for the setup steps and current status.
