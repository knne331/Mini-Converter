# Windows code signing for Mini Converter

This guide explains what is needed to sign Mini Converter with a Windows code signature (Authenticode), which options are available, and how signing fits into the Tauri build.

## Current status

- The current 2.1.1 installer and app binary do not have an Authenticode signature yet. Windows SmartScreen can therefore show a warning on first launch. The repository contains the ready SignPath Foundation workflow; signing becomes active after SignPath approves the project and the repository secrets are configured.
- Automatic updates already use a separate minisign signature. This signature protects the update channel but is not a Windows code signature.
- Users can verify downloads with `SHA256SUMS.txt`. See the README for instructions.

## What is needed

Windows code signing requires:

1. **A trusted signing identity or service**
   - A standard (OV/individual) or EV code-signing certificate from a publicly trusted certificate authority, or
   - Microsoft Azure Artifact Signing (formerly Azure Trusted Signing), or
   - A signing service for open-source projects such as SignPath Foundation or Certum Open Source Code Signing.
2. **Identity verification**
   - Individuals: government photo ID and proof of address.
   - Organizations: legal entity documents, business address, and authorization. Some services also ask for a website on a domain owned by the organization.
3. **A protected private key**
   - Since June 1, 2023, the CA/Browser Forum requires publicly trusted code-signing private keys to live in a hardware security module (HSM), hardware token, or qualifying cloud signing service. A plain PFX file is not allowed for new certificates.
   - Signing runs through the token middleware, a cloud signing client, or the provider's CI integration. The private key never belongs in the repository.
4. **Timestamping**
   - Every signature must include a trusted timestamp, so it stays valid after the certificate expires.
   - Current certificates are short-lived. Certificates issued on or after March 1, 2026 have a maximum validity of 460 days; Certum limits certificates issued from February 27, 2026 to 459 days.
5. **A Tauri signing configuration**
   - Tauri signs the application binaries, the NSIS installer, and the NSIS uninstaller during the build. Configure either the built-in SignTool flow or a custom signing command.

## Signing options

Prices and availability change. Verify them with the provider before ordering. All options below were checked in December 2026.

### 1. Microsoft Azure Artifact Signing (formerly Trusted Signing)

Microsoft's managed cloud signing service. Short-lived certificates are issued automatically and signing happens through Microsoft's service; no USB token is required.

- **Eligibility:** Organizations in the EU, including Germany, can apply. Individual developers are currently limited to the USA and Canada. Some Microsoft pages mention a minimum of three years of verifiable tax history for organizations, while other current pages do not; confirm this with Microsoft during validation. A German sole proprietorship should also confirm whether it counts as an organization.
- **Requirements:** Paid Azure subscription (free or trial subscriptions are not supported), identity validation (can take 1–30 business days), an Artifact Signing account and certificate profile, plus the Artifact Signing Client Tools (and .NET 8 for the SignTool plugin).
- **Cost:** Basic is around $9.99 per month for 5,000 signatures; Premium is around $99.99 per month for 100,000 signatures. Extra signatures cost about $0.005 each.
- **SmartScreen:** A valid signature helps, but a new file can still trigger a warning until reputation builds. Azure Artifact Signing does not remove SmartScreen warnings immediately.
- **Docs:** [Quickstart](https://learn.microsoft.com/en-us/azure/trusted-signing/quickstart), [Pricing and SKUs](https://learn.microsoft.com/en-us/azure/artifact-signing/how-to-change-sku), [Signing integrations](https://learn.microsoft.com/en-us/azure/trusted-signing/how-to-signing-integrations).

### 2. Standard (OV/individual) code-signing certificate

A certificate issued to the developer or company in the certificate subject. The publisher shown in Windows is the verified person or organization.

- **Eligibility:** Individuals and organizations. The certificate authority verifies your identity (and address) or your company's legal entity.
- **Requirements:** Hardware token or cloud HSM from the certificate authority or a partner, identity documents, and a signing tool that works with the token or cloud key.
- **Cost:** Roughly €169 gross and up per year for a standard certificate at Certum; Microsoft lists general market ranges around $150–500 per year depending on the provider and validation type.
- **Validity:** Up to 460 days for certificates issued on or after March 1, 2026, so expect a renewal or reissue.
- **SmartScreen:** A standard signature is sufficient to establish publisher reputation over time. Signing every release with the same identity matters.
- **Docs:** [Microsoft code-signing options](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options), [Certum code-signing shop](https://shop.certum.eu/code-signing.html), [CA/Browser Forum requirements](https://cabforum.org/working-groups/code-signing/requirements).

### 3. EV code-signing certificate

Extended Validation adds stricter checks of the organization's physical and operational existence.

- **Eligibility:** Usually organizations only; EV is generally not issued to a lone individual.
- **Cost:** Around €359 gross and up per year at Certum; Microsoft gives $400+ per year as a typical range.
- **SmartScreen:** EV no longer bypasses SmartScreen. Since 2024, EV signatures do not get an automatic trust advantage over standard certificates. Do not pay the EV premium only to remove a warning.
- **Docs:** [Microsoft SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation), [Certum required documents](https://support.certum.eu/en/code-signing-required-documents).

### 4. Certum Open Source Code Signing

A low-cost certificate for individual open-source developers.

- **Eligibility:** Individuals only. The certificate uses "Open Source Developer" as the publisher name. You need identity verification, a utility bill, and a public project website that shows your connection to the project. It may only be used for non-commercial open-source software; commercial distribution can lead to revocation. GPL-3.0 software without paid distribution fits the rule.
- **Options:** Hardware card set from around €69 gross, or the SimplySign cloud version from around €49 gross with a 5,000-signature monthly limit. Check stock and renewal terms before ordering.
- **SmartScreen:** Still builds reputation over time; no immediate bypass.
- **Docs:** [Certum open-source card set](https://shop.certum.eu/open-source-code-signing.html), [Certum SimplySign cloud](https://shop.certum.eu/open-source-code-signing-on-simplysign.html), [Certum required documents](https://support.certum.eu/en/code-signing-required-documents).

### 5. SignPath Foundation

Free code signing for qualifying open-source projects.

- **Eligibility:** OSI-approved license with no commercial dual licensing and no proprietary components; maintained, documented, already released project with source and build scripts controlled by the maintainers. GPL-3.0 fits if there are no proprietary parts. Acceptance is discretionary, and release signing must run through SignPath's build integration with manual approval.
- **Publisher:** The certificate is issued to SignPath Foundation, so Windows shows "SignPath Foundation" as the publisher, not the individual developer.
- **Cost:** Free for accepted projects. The private key stays in SignPath's HSM.
- **Status in this repository:** The GitHub Actions workflow `.github/workflows/signpath-release.yml`, the artifact configurations in `.signpath/artifact-configurations/`, and the public [code signing policy](../CODE_SIGNING_POLICY.md) are ready. SignPath Foundation approval, a SignPath organization, and the repository secrets/variables are still required before signed releases can be published. The complete checklist is in [SIGNPATH_SETUP.md](SIGNPATH_SETUP.md).
- **SmartScreen:** Signing still needs to build reputation, and each executable should be part of the signed artifact set.
- **Docs:** [SignPath Foundation](https://signpath.org/), [Conditions](https://signpath.org/terms), [Apply](https://signpath.org/apply).

## How Tauri signs Windows builds

Tauri 2 signs binaries and installers during `tauri build` / `bun run build:installer`. SignPath Foundation uses a different flow: the GitHub Actions workflow builds and signs the app executable first, then creates the installer around the signed executable and signs the installer. Do not configure a local `signCommand` for SignPath. See [SIGNPATH_SETUP.md](SIGNPATH_SETUP.md).

For local signing with a certificate, there are two ways to configure it in `src-tauri/tauri.conf.json` under `bundle.windows`:

### Default SignTool flow

```json
{
  "bundle": {
    "windows": {
      "certificateThumbprint": "SHA1_THUMBPRINT_OF_CERTIFICATE",
      "digestAlgorithm": "sha256",
      "timestampUrl": "http://timestamp.digicert.com",
      "tsp": true
    }
  }
}
```

This works when the certificate and its private key are available in the Windows certificate store through a hardware token or cloud key provider. Tauri calls `signtool.exe` with the certificate thumbprint. This path is intended for certificates whose key can be used through the Windows store; if your provider needs its own signing tool, use a custom `signCommand`.

### Custom signing command

Use `bundle.windows.signCommand` for Azure Artifact Signing, cloud signing clients, or token middleware:

```json
{
  "bundle": {
    "windows": {
      "signCommand": {
        "cmd": "artifact-signing-cli",
        "args": [
          "-e", "https://weu.codesigning.azure.net",
          "-a", "YOUR_ACCOUNT",
          "-c", "YOUR_CERTIFICATE_PROFILE",
          "-d", "Mini Converter",
          "%1"
        ]
      }
    }
  }
}
```

Notes:

- `%1` is replaced with the path of the file to sign. Tauri signs the app executable, the installer, and the uninstaller.
- When `signCommand` is set, Tauri does not pass `certificateThumbprint`, `digestAlgorithm`, or `timestampUrl` to your command. Include the digest algorithm and timestamp arguments in the command yourself (for example `/fd SHA256 /tr <timestamp-url> /td SHA256` with `signtool.exe`).
- The string form of `signCommand` is split on spaces. Use the `{ "cmd": "...", "args": [...] }` object form when paths contain spaces.
- Signing keys, tokens, and certificates must be stored in the token/HSM, Azure account, CI secrets, or local protected storage, never in Git.
- Check the Microsoft Azure documentation when you use Azure Artifact Signing: it needs `Azure.CodeSigning.Dlib.dll` and a `metadata.json` file for the SignTool plugin, or the `artifact-signing-cli` wrapper.

For direct SignTool signing with the Azure Artifact Signing dlib plugin, use a complete command with digest and timestamp arguments:

```json
{
  "bundle": {
    "windows": {
      "signCommand": {
        "cmd": "C:\\Program Files (x86)\\Windows Kits\\10\\bin\\10.0.26100.0\\x64\\signtool.exe",
        "args": [
          "sign", "/v", "/fd", "SHA256",
          "/tr", "http://timestamp.acs.microsoft.com", "/td", "SHA256",
          "/dlib", "C:\\tools\\artifact-signing\\bin\\x64\\Azure.CodeSigning.Dlib.dll",
          "/dmdf", "C:\\tools\\artifact-signing\\metadata.json",
          "%1"
        ]
      }
    }
  }
}
```

For a hardware token or cloud certificate that works through the Windows certificate store, a custom `signtool.exe` command needs the same digest and timestamp flags plus `/sha1 <thumbprint>`:

```json
{
  "bundle": {
    "windows": {
      "signCommand": {
        "cmd": "signtool.exe",
        "args": [
          "sign", "/fd", "SHA256",
          "/tr", "http://timestamp.digicert.com", "/td", "SHA256",
          "/sha1", "YOUR_CERTIFICATE_SHA1_THUMBPRINT",
          "%1"
        ]
      }
    }
  }
}
```

References: [Tauri Windows code signing guide](https://v2.tauri.app/distribute/sign/windows/), [Tauri configuration reference](https://v2.tauri.app/reference/config/), [Tauri signing implementation](https://github.com/tauri-apps/tauri/blob/dev/crates/tauri-bundler/src/bundle/windows/sign.rs).

## SmartScreen facts

- SmartScreen combines **publisher reputation** (based on the signing certificate) and **file-hash reputation** (based on downloads and clean runs of that exact file).
- Microsoft publishes no exact threshold. Building reputation can take weeks and hundreds of clean installs from a wide audience.
- There is no normal consumer submission process to request an immediate reputation review.
- EV certificates no longer bypass SmartScreen.
- Only Microsoft Store distribution guarantees no SmartScreen warning, because Microsoft re-signs the package.
- Sign every release with the same identity and do not modify binaries after signing. A new certificate or modified file can reset reputation.
- Windows 11 Smart App Control can block unknown unsigned executables. A trusted code signature is the reliable long-term fix.

References: [Microsoft SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation), [Microsoft code-signing options](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options).

## Recommendation for Mini Converter

Mini Converter is a free, non-commercial GPL-3.0 app made by an individual developer. The practical paths are:

1. **Lowest cost with your own publisher name:** Certum Open Source Code Signing (SimplySign cloud around €49 gross or card set around €69 gross). The publisher shows as "Open Source Developer". Check current stock and eligibility first.
2. **Free:** Apply to SignPath Foundation if the project meets its criteria. The publisher shows as "SignPath Foundation", and releases must be signed through SignPath's CI workflow. The repository is prepared for this path; see [SIGNPATH_SETUP.md](SIGNPATH_SETUP.md).
3. **Registered company with a paid Azure subscription:** Azure Artifact Signing (around $9.99 per month for the Basic tier) is the easiest managed option, provided your organization passes validation.
4. **Standard personal certificate:** Buy a standard code-signing certificate from a certificate authority and use its hardware token or cloud signing tool. Expect roughly €169+ gross per year.

For local certificate options, complete the provider's identity verification and set up the token, cloud signing client, or Azure account. Then add the `signCommand` (or certificate thumbprint) to `src-tauri/tauri.conf.json` and verify the signature on the built executable and installer with `Get-AuthenticodeSignature` before publishing a release. For SignPath Foundation, follow [SIGNPATH_SETUP.md](SIGNPATH_SETUP.md) instead; no local `signCommand` is needed.
