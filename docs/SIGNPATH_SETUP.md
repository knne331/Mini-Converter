# SignPath Foundation setup for Mini Converter

This guide prepares and enables free Windows code signing through [SignPath Foundation](https://signpath.org/). SignPath Foundation signs qualifying open-source projects with a certificate issued to SignPath Foundation, so Windows shows **SignPath Foundation** as the publisher.

## Current status

The signing pipeline is ready in this repository:

- `.github/workflows/signpath-release.yml` builds the app on a GitHub-hosted Windows runner, submits the app executable and the installer to SignPath, verifies both Windows signatures, creates the updater signature for the final installer, and uploads the signed release files. When the manual run enables publishing, it also uploads the signed files to the GitHub release.
- `.signpath/artifact-configurations/app-executable.xml` signs `mini-converter.exe` and checks the product name and version.
- `.signpath/artifact-configurations/installer.xml` signs `MiniConverter-Setup.exe` and checks the product name and version.
- `CODE_SIGNING_POLICY.md` contains the public code signing policy, team roles, and privacy policy.
- `scripts/stage-release.mjs` prepares `latest.json`, the versioned installer copy, and `SHA256SUMS.txt`.

Signing is **not active yet**. It needs three things outside this repository:

1. SignPath Foundation must approve the project and create a SignPath organization.
2. The SignPath project, signing policy, artifact configurations, and CI user must exist.
3. The GitHub repository must have the SignPath API token, organization ID, and updater signing key as secrets/variables.

The workflow starts only by manual dispatch. Tag pushes do not start it, so unfinished configuration cannot cause failed runs or failure emails. Automatic tag releases need one manual edit after SignPath setup: remove the leading `# ` from the three commented `push` lines under `on:` in the workflow (see [Automatic tag releases after setup](#automatic-tag-releases-after-setup)). If you start the workflow manually before the secrets and variables are set, the preflight step stops with a clear error. Do not present the unsigned installer as a signed release.

## 1. Prepare the GitHub account

1. Enable two-factor authentication on the GitHub account [knne331](https://github.com/knne331). SignPath requires multi-factor authentication for all team members on GitHub and SignPath.
2. Keep the repository public and the license at `GPL-3.0-or-later`.
3. Keep the existing release and download page available so SignPath can verify that the app is already released and documented.

## 2. Apply to SignPath Foundation

Apply at [signpath.org/apply](https://signpath.org/apply) as the maintainer. The application asks for your real name, email address, acceptance of the Foundation code of conduct, and consent to store and process your account data. These personal fields must be entered by the maintainer. SignPath says acceptance is discretionary.

Use these project details:

- **Project:** Mini Converter
- **Repository:** https://github.com/knne331/Mini-Converter
- **Homepage:** https://github.com/knne331/Mini-Converter
- **Download page:** https://github.com/knne331/Mini-Converter/releases/latest
- **License:** GPL-3.0-or-later
- **Code signing policy:** https://github.com/knne331/Mini-Converter/blob/main/CODE_SIGNING_POLICY.md
- **Maintainer:** knne331
- **Description:** Mini Converter is a free, ad-free file converter for Windows, written in Rust. It converts images, PDFs, audio, video, text, subtitles, and data files locally, with no uploads, no account, and no paid content.
- **Why it qualifies:** public GPL-3.0 source code, no proprietary components, documented and already released Windows app, built from source by GitHub Actions on GitHub-hosted runners, manual approval for every release, and a public code signing and privacy policy.

SignPath reviews the project and, if accepted, creates an organization on [app.signpath.io](https://app.signpath.io).

## 3. Set up the SignPath organization

After SignPath accepts the project:

1. Add the **GitHub.com** trusted build system to the organization and link it to the project. This makes SignPath verify that artifacts were built by GitHub Actions from this repository.
2. Install the [SignPath GitHub App](https://github.com/apps/signpath) on the repository if SignPath asks for it or if you want audit log evaluation.
3. Create the project with the slug `mini-converter`. Check that the slug matches `SIGNPATH_PROJECT_SLUG` in GitHub. The workflow uses `mini-converter` by default.
4. Create a signing policy with the slug `release-signing` for release signing with the SignPath Foundation certificate. Add the CI user from step 7 as a submitter. Use manual approval and the GitHub trusted build system. Keep `test-signing` separate if you want test signatures.
5. In the project, create two artifact configurations and paste the XML from:
   - `app-executable` from `.signpath/artifact-configurations/app-executable.xml`
   - `installer` from `.signpath/artifact-configurations/installer.xml`

   The XML files assume `actions/upload-artifact` stores each file in a ZIP archive, which is the default. The version parameter must be the app version from `src-tauri/tauri.conf.json` (for example `2.2.0`).
6. Confirm the signing policy uses GitHub-hosted runners and manual approval. The workflow waits up to 60 minutes for each approval.
7. Create a CI user in the SignPath organization with the **submitter** role on the `release-signing` policy, then create an API token for that user. The token is displayed only once.
8. Copy the SignPath **Organization ID** (a GUID). You can find it in the organization settings or by clicking the organization name.

## 4. Configure GitHub

In the repository, open **Settings → Secrets and variables → Actions**.

| Name | Kind | Value |
| --- | --- | --- |
| `SIGNPATH_API_TOKEN` | Secret | API token of the SignPath CI user |
| `SIGNPATH_ORGANIZATION_ID` | Variable | SignPath organization ID (GUID). This turns signing on. |
| `TAURI_SIGNING_PRIVATE_KEY` | Secret | Private minisign updater key from `src-tauri/keys/updater.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Secret | Password of the updater key; leave empty or omit if the key has no password |
| `SIGNPATH_PROJECT_SLUG` | Variable, optional | Default: `mini-converter` |
| `SIGNPATH_SIGNING_POLICY_SLUG` | Variable, optional | Default: `release-signing` |
| `SIGNPATH_APP_CONFIGURATION` | Variable, optional | Default: `app-executable` |
| `SIGNPATH_INSTALLER_CONFIGURATION` | Variable, optional | Default: `installer` |

Only repository administrators can read or change these values. Never commit the updater private key, the API token, or generated certificates.

The updater private key must be the same key whose public key is in `src-tauri/tauri.conf.json`. If the repository has no `TAURI_SIGNING_PRIVATE_KEY` secret yet, add it before running the workflow. The workflow uses the secret only in the final signing step, after SignPath returns the Authenticode-signed installer.

## 5. Run a signed build

1. Open **Actions → Sign Windows release with SignPath → Run workflow**.
2. Enter the release tag, for example `v2.2.0`. The tag must match the version in `src-tauri/tauri.conf.json` (`v` plus the version). Enable **publish_release** if the signed files should replace the assets in an existing release, or create the release if it is missing. Tag pushes do not start the workflow until you uncomment the tag trigger after setup; see [Automatic tag releases after setup](#automatic-tag-releases-after-setup).
3. Watch the run. It stops twice and waits for approval:
   - First signing request: **app executable** (`mini-converter.exe`).
   - Second signing request: **NSIS installer** (`MiniConverter-Setup.exe`).
4. Approve each request in SignPath as the approver. SignPath's GitHub connector verifies that the artifact came from a GitHub Actions run on GitHub-hosted runners.
5. After approval, the workflow:
   - Verifies both files with `Get-AuthenticodeSignature` and checks that the signer is `SignPath Foundation`.
   - Builds the installer around the signed app executable with `tauri bundle --bundles nsis --no-binary-patching` and checks that the signed executable did not change.
   - Signs the final signed installer with the updater key (`tauri signer sign --app-version <version>`). This must happen after SignPath signing because Authenticode changes the installer bytes.
   - Generates `latest.json`, the versioned installer copy, and `SHA256SUMS.txt`.
   - Uploads the workflow artifact `Mini-Converter-<version>-signed`.
   - When publishing is enabled (the `publish_release` option for manual runs, or automatic for tag pushes after the tag trigger is re-enabled), downloads the artifact, verifies `SHA256SUMS.txt`, and uploads the five files to the GitHub release. An existing release gets its matching assets replaced with `--clobber`; a new release is created and marked as latest.

### Automatic tag releases after setup

The workflow is manual-only until you restore the tag trigger, so tag pushes do not start failing runs or send failure emails. When SignPath signing works, open `.github/workflows/signpath-release.yml` and remove the leading `# ` from these three commented lines under `on:`:

```yaml
  push:
    tags:
      - "v*"
```

The three lines already exist as comments above the `workflow_dispatch:` block, so no other edit is needed. After that, pushing a version tag starts the workflow, waits for both SignPath approvals, and publishes the signed files automatically. Add `# ` back to the three lines if you want to stop automatic runs.

## 6. Check or publish the signed release

With publishing enabled, the workflow uploads the five files directly to the release. Check that the release is marked **Latest** and that `MiniConverter-Setup.exe`, `MiniConverter-Setup.exe.sig`, `Mini-Converter-<version>-Setup.exe`, `latest.json`, and `SHA256SUMS.txt` are present.

For a manual upload, download the artifact `Mini-Converter-<version>-signed` from the workflow run. It contains five files:

- `MiniConverter-Setup.exe`
- `MiniConverter-Setup.exe.sig`
- `Mini-Converter-<version>-Setup.exe`
- `latest.json`
- `SHA256SUMS.txt`

Attach these five files to the GitHub release for the tag and mark the release as **Latest**. Replace old assets with the same names; do not leave unsigned files beside signed files. Check `SHA256SUMS.txt` with `sha256sum -c SHA256SUMS.txt` and confirm the signature with:

```powershell
Get-AuthenticodeSignature .\MiniConverter-Setup.exe | Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
Get-AuthenticodeSignature "$env:LOCALAPPDATA\Mini Converter\mini-converter.exe" | Format-List Status, SignerCertificate
```

After replacing release files, test the update from the previous version and check that the installed `mini-converter.exe` and the installer show a valid signature from `SignPath Foundation`. SignPath signs the app executable and the installer, not the uninstaller that NSIS generates during installation. SmartScreen reputation still grows over time, even with a valid signature. Windows may show a warning on the first downloads.

## Troubleshooting

- **"Missing GitHub Actions secret or variable"**: Add the entries from step 4. `SIGNPATH_ORGANIZATION_ID` must be a repository **variable** (`vars.SIGNPATH_ORGANIZATION_ID`); `SIGNPATH_API_TOKEN` must be a secret.
- **SignPath rejects the artifact configuration**: Check that the SignPath project has the artifact configuration slugs `app-executable` and `installer`, and that the XML matches the files in `.signpath/artifact-configurations/`. Check that the product name is exactly `Mini Converter` and the version matches `tauri.conf.json`.
- **Missing version parameter**: The workflow passes `version` from `src-tauri/tauri.conf.json`. The tag must be `v` plus that version.
- **Approval timeout**: Each signing request waits up to 60 minutes. Approve both requests in SignPath, or re-run the workflow.
- **Updater signature is invalid**: Re-run the workflow; the `.sig` file must be generated from the final SignPath-signed installer, never from the unsigned installer.
- **SignPath trust verification fails**: The build must run on GitHub-hosted `windows-latest`, not a self-hosted runner. Do not disable the GitHub trusted build system or the manual approval.
- **SmartScreen still warns**: A new signature and a new file need reputation. Keep using the same SignPath signing policy and do not modify signed files after signing.

## References

- [SignPath Foundation](https://signpath.org/) and [conditions](https://signpath.org/terms)
- [SignPath GitHub integration](https://docs.signpath.io/trusted-build-systems/github)
- [SignPath artifact configuration reference](https://docs.signpath.io/artifact-configuration/reference)
- [SignPath GitHub Action](https://github.com/SignPath/github-action-submit-signing-request)
- [Tauri Windows code signing](https://v2.tauri.app/distribute/sign/windows/)
