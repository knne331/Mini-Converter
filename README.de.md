<p align="center">
  <a href="README.md">English</a> · <strong>Deutsch</strong>
</p>

<p align="center">
  <img src="build/icon.png" alt="Mini Converter-Symbol" width="112">
</p>

<h1 align="center">Mini Converter</h1>

<p align="center">
  Ein kleiner Datei-Konverter für Windows. Lokal, privat, kostenlos und in Rust geschrieben.
</p>

<p align="center">
  <a href="https://github.com/knne331/Mini-Converter/releases/latest"><img alt="Neueste Version" src="https://img.shields.io/github/v/release/knne331/Mini-Converter?label=Version"></a>
  <a href="https://github.com/knne331/Mini-Converter/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/knne331/Mini-Converter/total?label=Downloads"></a>
  <img alt="Windows 10 und 11, 64-Bit" src="https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0078D4?logo=windows">
  <a href="LICENSE"><img alt="Lizenz GPL-3.0-or-later" src="https://img.shields.io/github/license/knne331/Mini-Converter"></a>
</p>

<p align="center">
  <img src="docs/screenshot.png" alt="Hauptfenster von Mini Converter" width="360">
</p>

Mini Converter wandelt Bilder, PDFs, Audio, Video, Text, Untertitel und Datendateien auf deinem PC um. Deine Dateien bleiben auf deinem Computer. Es gibt keine Uploads, kein Konto, keine Werbung und keine Telemetrie.

Dieses Repository enthält den Quellcode, die Releases und den signierten Update-Kanal für die App.

## Download

Hol dir die neueste Version auf der [Release-Seite](https://github.com/knne331/Mini-Converter/releases/latest). Der direkte Download heißt `MiniConverter-Setup.exe` und ist etwa 32 MB groß. Jedes Release enthält außerdem denselben Installer mit einer Versionsnummer im Namen, derzeit `Mini-Converter-2.4.0-Setup.exe`.

**[Mini Converter für Windows herunterladen](https://github.com/knne331/Mini-Converter/releases/latest/download/MiniConverter-Setup.exe)**

- Windows 10 oder Windows 11, 64 Bit
- Wird für den angemeldeten Benutzer installiert
- Das Setup installiert Mini Converter
- Fehlt Microsoft Edge WebView2, installiert das Setup die benötigte Komponente
- Vorhandene Dateien werden beim Umwandeln nie überschrieben. Mini Converter wählt stattdessen einen freien Namen

Jedes Release enthält eine `SHA256SUMS.txt`, um Downloads zu prüfen. Die Dateien `latest.json` und `MiniConverter-Setup.exe.sig` werden für automatische Updates verwendet. Siehe die [Richtlinie zur Codesignierung](CODE_SIGNING_POLICY.md) für Signierung, Teamrollen und Datenschutz.

### Windows-SmartScreen-Hinweis

Der Installer 2.4.0 hat noch keine Windows-Codesignatur. Windows SmartScreen kann beim ersten Start eine Warnung wie „Windows hat Ihren PC geschützt“ anzeigen. Das Repository enthält den SignPath-Foundation-Workflow; signierte Installer werden veröffentlicht, sobald SignPath das Projekt freigibt. Prüfe die Datei mit `SHA256SUMS.txt`, wenn eine Warnung erscheint. Wenn der Hash übereinstimmt, starte die Datei über „Weitere Informationen“ → „Trotzdem ausführen“.

Prüfsumme unter Windows prüfen:

```powershell
Get-FileHash .\MiniConverter-Setup.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

Der Wert von `Get-FileHash` muss mit dem Eintrag in `SHA256SUMS.txt` übereinstimmen. Die Update-Dateien für automatische Updates sind separat signiert. So kann die App prüfen, ob ein Update aus diesem Projekt stammt. Für Optionen und Anforderungen der Windows-Codesignierung siehe [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md). Für die Signierung durch die SignPath Foundation siehe die [Richtlinie zur Codesignierung](CODE_SIGNING_POLICY.md) und [docs/SIGNPATH_SETUP.md](docs/SIGNPATH_SETUP.md).

## Funktionen

- **Viele Formate:** Bilder, PDFs, Audio, Video, Text, Untertitel und Datendateien umwandeln.
- **Mehrere Dateien:** Bis zu 200 Dateien in die Liste aufnehmen und in einem Lauf umwandeln.
- **Schnell:** Schnelle Umwandlungen laufen je nach Prozessor auf bis zu sechs parallelen Arbeitsplätzen. Audiodateien werden auf Systemen mit mindestens sechs logischen Prozessorkernen zu zweit gleichzeitig umgewandelt. Mehrseitige PDFs rendern bis zu vier Seiten parallel, wobei immer nur ein PDF-Auftrag läuft (zwei auf Systemen mit mindestens 12 logischen Prozessorkernen). Videos laufen einzeln. H.264-Ziele kann die Grafikkarte beschleunigen; sonst rechnet die CPU. Die H.264- und VP9-Kodierung nutzt schnelle Hochqualitäts-Presets; die Dateien können dadurch etwas größer werden.
- **Einfache Auswahl:** Zielformat pro Datei wählen oder „Alle auf …“ für alle passenden Dateien verwenden. Mini Converter merkt sich das zuletzt gewählte Zielformat.
- **Dateigrößen auf einen Blick:** Zeigt die Größe vor und nach der Umwandlung für jede Datei.
- **Flexibles Speichern:** Neben der Originaldatei oder in einem Ordner eigener Wahl speichern.
- **Explorer-Menü:** Rechtsklick auf eine Datei → **Mit Mini Converter umwandeln** öffnet die App. Das Untermenü **Umwandeln in** bietet direkte Ziele wie „Als PNG umwandeln“. Unter Windows 11 findest du diese Einträge unter **Weitere Optionen anzeigen**.
- **Automatische Updates:** Die App prüft beim Start und über die Schaltfläche **Updates** auf neue Versionen. Updates sind signiert und werden aus diesem Repository geladen.
- **Befehlszeile:** Dateien ohne Fenster umwandeln, zum Beispiel für Stapelverarbeitung oder andere Programme.
- **Einstellungen:** Über die kleine Zahnrad-Schaltfläche unten rechts öffnest du die Einstellungen: Sprache (Deutsch/Englisch) und Video-Kodierung (GPU meist schneller oder CPU langsamer). Mini Converter merkt sich beide Auswahlen.
- **Keine Werbung und keine bezahlten Inhalte:** Jede Funktion ist kostenlos. Es gibt keine Werbung, keine Bezahltarife und kein Konto.
- **In Rust geschrieben:** Die Umwandlungs-Engine und das Backend sind in Rust geschrieben – für schnelle, optimierte Leistung und effiziente Nutzung der Systemressourcen.

## Unterstützte Formate

| Bereich | Eingabe | Ausgabe |
| --- | --- | --- |
| Bilder & PDF | JPG, PNG, WebP, AVIF, GIF, TIFF, BMP, SVG, HEIC, PDF, TGA, PSD, QOI, PCX, PPM, EXR, JP2 und mehr | JPG, PNG, WebP, AVIF, TIFF, GIF, BMP, PDF, TGA, QOI, PCX, PPM, EXR, SGI, DPX, JP2; animierte GIFs können auch zu Video werden |
| Audio | MP3, WAV, OGG, M4A, AAC, FLAC, OPUS, AIFF, WMA, AMR, MKA, AC3, EAC3, APE, WV, TTA, CAF, AU, VOC, DSF, DTS, SPX, MP2 | MP3, WAV, OGG, OPUS, FLAC, M4A, AAC, AIFF, WMA, AC3, EAC3, MP2, MKA, CAF, AU, WV, TTA, SPX, VOC |
| Video | MP4, M4V, MOV, MKV, WebM, AVI, WMV, FLV, MPG, MPEG, 3GP, 3G2, TS, M2TS, VOB, ASF, OGV, M2V, NUT, RM, IVF, Y4M, MXF, DV | MP4, MKV, MOV, WebM, AVI, WMV, FLV, MPG, TS, 3GP, OGV, GIF |
| Text & Dokumente | TXT, MD, HTML, LOG, RTF, DOCX, ODT, EPUB, PPTX | TXT, MD, HTML |
| Untertitel | SRT, VTT, ASS | SRT, VTT, TXT |
| Daten | JSON, JSONL, YAML, TOML, XML, CSV, TSV, INI, XLSX | JSON, JSONL, YAML, TOML, XML, CSV, TSV, INI |

Insgesamt unterstützt der Installer 131 Dateiendungen, darunter gängige Aliase wie `.jpeg`, `.htm`, `.yml` und `.markdown`. Die Schaltfläche **Formate** in der App zeigt die vollständige Liste.

## Verwendung

1. Ziehe Dateien ins Fenster oder klicke auf **Dateien auswählen**.
2. Wähle für jede Datei ein Zielformat. Mit **Alle auf …** legst du ein gemeinsames Ziel für alle passenden Dateien fest.
3. Öffne bei Bedarf unten rechts die Einstellungen (Zahnrad) und wähle unter **Video-Kodierung**, ob mit **GPU** (meist schneller) oder **CPU** (langsamer) umgewandelt wird.
4. Klicke auf **Umwandeln**.
5. Ist „Im gleichen Ordner wie Original speichern“ nicht aktiviert, wähle den Speicherort.

Explorer-Kontextmenü:

- **Mit Mini Converter umwandeln** öffnet die ausgewählte Datei in der App.
- **Umwandeln in → Als PNG umwandeln** (oder ein anderes Schnellziel) wandelt die Datei direkt um und speichert sie im Quellordner.

### GPU- und CPU-Kodierung

Die Einstellung **Video-Kodierung** im Zahnrad-Menü steuert, wie Videos neu kodiert werden:

- **GPU (meist schneller):** Mini Converter prüft beim Start, ob ein Hardware-Encoder funktioniert (NVIDIA NVENC, AMD AMF oder Intel Quick Sync). Die GPU beschleunigt H.264-Ziele (MP4, MOV, MKV, TS, 3GP) bei üblichen 8-Bit-4:2:0-Videos. Der Geschwindigkeitsvorteil hängt von Video und Grafikkarte ab. Die Ausgabe kann etwas größer sein als mit der CPU.
- **CPU (langsamer):** Die Kodierung läuft immer auf dem Prozessor. Das ist auf allen PCs verfügbar und liefert die bisherige Ausgabe.
- Passende Streams werden weiterhin ohne Neukodierung kopiert; dabei ist die Einstellung ohne Wirkung. WebM/VP9, GIF, andere Ziele sowie 10-Bit-Videos oder andere Pixelformate (z. B. voller Farbumfang) nutzen immer die CPU.
- Schlägt die GPU-Kodierung während der Umwandlung fehl, versucht Mini Converter das Video automatisch mit der CPU erneut. Die Auswahl wird gespeichert; Standard ist GPU.
- Die Befehlszeile nutzt die GPU automatisch, wenn sie verfügbar ist, und fällt sonst auf die CPU zurück.

## Befehlszeile

Die installierte `mini-converter.exe` funktioniert auch ohne Fenster:

```powershell
& "$env:LOCALAPPDATA\Mini Converter\mini-converter.exe" --convert "photo.jpg" --to png --out "C:\Output"
& "$env:LOCALAPPDATA\Mini Converter\mini-converter.exe" --convert a.json b.json --to csv --out "C:\Output"
```

Optionen:

- `--convert <file>...` wandelt eine oder mehrere Dateien ohne Fenster um.
- `--to <format>` legt das Zielformat fest, zum Beispiel `png`, `mp3` oder `pdf`. Ohne Angabe wählt Mini Converter das passende Standardziel.
- `--out <folder>` legt den Ausgabeordner fest. Ohne Angabe werden Dateien im Ordner der Quelldatei gespeichert.
- `--help` und `--version` zeigen Hilfe und Versionsinformationen.

## Automatische Updates

Beim Start und beim Klick auf **Updates** lädt Mini Converter `latest.json` aus dem neuesten Release dieses Repositorys. Ist eine neuere Version verfügbar, lädt die App den signierten Installer, prüft die Signatur, installiert das Update und startet neu.

- `latest.json` beschreibt Version, Versionshinweise, Signatur und Download-URL.
- `MiniConverter-Setup.exe` ist der Installer und die Update-Datei.
- `MiniConverter-Setup.exe.sig` ist die passende Signatur.

Der öffentliche Prüfschlüssel liegt in `src-tauri/tauri.conf.json`. Der private Schlüssel ist nicht Teil des Repositorys.

## Windows-Codesignierung

Die Windows-Codesignierung ist von der Update-Signatur getrennt. Die automatischen Updates der App nutzen bereits eine Minisign-Signatur. Der aktuelle Installer hat noch keine Authenticode-Codesignatur, deshalb kann SmartScreen beim ersten Start warnen.

Der Release-Workflow in `.github/workflows/signpath-release.yml` signiert die App-EXE und den Installer über [SignPath Foundation](https://signpath.org/). Der Workflow signiert zuerst `mini-converter.exe`, baut dann den Installer um die signierte EXE, signiert den Installer und erstellt zuletzt die Update-Signatur für den signierten Installer. Die nötigen SignPath-Projekteinstellungen und GitHub-Secrets stehen in [docs/SIGNPATH_SETUP.md](docs/SIGNPATH_SETUP.md). Alle Optionen und Anforderungen stehen in [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md).

## Richtlinie zur Codesignierung

Kostenlose Codesignierung bereitgestellt von [SignPath.io](https://about.signpath.io/), Zertifikat von [SignPath Foundation](https://signpath.org/).

- Autoren und Committer: [knne331](https://github.com/knne331)
- Prüfer: [knne331](https://github.com/knne331)
- Freigeber: [knne331](https://github.com/knne331)

Mini Converter ist ein Open-Source-Projekt einer Einzelperson. Releases werden von GitHub Actions auf von GitHub gehosteten Runnern aus diesem Repository gebaut. Jedes signierte Release muss vor der Signierung manuell in SignPath freigegeben werden. Signierte Dateien tragen den Produktnamen `Mini Converter` und die Release-Version.

Datenschutz: Mini Converter wandelt Dateien lokal um, sammelt keine Telemetrie und keine Nutzerdateien und kontaktiert GitHub nur für Update-Prüfungen und Downloads. Während der Installation kann der WebView2-Bootstrapper von Microsoft die WebView2 Runtime von Microsoft herunterladen, falls sie fehlt. Die vollständige Richtlinie und Datenschutzlinks stehen in [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).

## Entwicklung und Build

Anforderungen für einen lokalen Build auf Windows:

- [Bun](https://bun.sh/)
- [Rust](https://rustup.rs/) mit der MSVC-Toolchain
- Visual Studio Build Tools mit dem Workload „Desktopentwicklung mit C++“
- Microsoft Edge WebView2 Runtime (in Windows 11 enthalten)

Befehle im Projektordner:

```powershell
bun install
bun run dev
```

Prüfen und bauen:

```powershell
bun run typecheck
cargo test --manifest-path src-tauri/Cargo.toml
bun run build:installer
```

`bun run build:installer` erzeugt zuerst die Explorer-Menüeinträge aus `src/shared/formats.ts`, baut die Oberfläche und erstellt den NSIS-Installer unter `src-tauri/target/release/bundle/nsis/`.

`build:installer` und `package` brauchen einen Signierschlüssel, weil sie die Update-Signatur erzeugen. Lege ihn unter `src-tauri/keys/updater.key` ab, setze `MINI_UPDATER_KEY_FILE` auf eine andere Datei oder stelle `TAURI_SIGNING_PRIVATE_KEY` in der Umgebung bereit. GitHub Actions nutzt die Repository-Secrets `TAURI_SIGNING_PRIVATE_KEY` und `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` für denselben Schlüssel. Der Schlüsselordner und `release/` sind von Git ausgeschlossen.

`bun run package` baut den Installer, kopiert die Release-Dateien nach `release/`, schreibt `release/update/latest.json`, erstellt die versionierte Kopie des Installers und `SHA256SUMS.txt` und installiert die Version lokal.

### Neues Release veröffentlichen

Für Releases, die SignPath signiert, starte den Workflow **Sign Windows release with SignPath** manuell und aktiviere **publish_release**. Der Workflow läuft nur manuell und nicht bei Tag-Pushes, bis du nach der SignPath-Einrichtung den Tag-Trigger in `.github/workflows/signpath-release.yml` einkommentierst; so gibt es keine fehlgeschlagenen Läufe, solange die Zugangsdaten fehlen. Nachdem du beide Signieranfragen in SignPath freigegeben hast, lädt der Workflow die fünf signierten Dateien in das GitHub-Release hoch oder erstellt das Release und markiert es als neueste Version. Vollständige Einrichtung: [docs/SIGNPATH_SETUP.md](docs/SIGNPATH_SETUP.md).

Lokale unsignierte Builds nutzen diese Schritte:

1. Halte die Version in `package.json`, `src-tauri/tauri.conf.json` und `src-tauri/Cargo.toml` gleich.
2. Prüfungen und Paketierung ausführen: `bun run typecheck`, `cargo test --manifest-path src-tauri/Cargo.toml`, `bun run package`.
3. Erstelle ein neues GitHub-Release mit Tag `v<version>` und markiere es als neuestes Release.
4. Lade diese Dateien aus `release/` hoch: `latest.json`, `MiniConverter-Setup.exe`, `MiniConverter-Setup.exe.sig`, `Mini-Converter-<version>-Setup.exe` und `SHA256SUMS.txt`.

Die Update-URL der App zeigt immer auf das neueste Release. Das neue Release muss deshalb als „Latest“ (neueste Version) markiert sein.

## Projektstruktur

| Pfad | Inhalt |
| --- | --- |
| `src/renderer/` | Oberfläche der App (TypeScript, HTML, CSS) |
| `src/shared/` | Formatliste und gemeinsame Typen |
| `src-tauri/src/` | Rust-Backend: Umwandlung, Dateien, Explorer, CLI und Updates |
| `src-tauri/windows/installer-hooks.nsh` | Erzeugte Explorer-Menüeinträge für den Installer |
| `src-tauri/tauri.conf.json` | Tauri-Konfiguration, Version, Update-URL und Prüfschlüssel |
| `scripts/` | Skripte für Build, Installation, Updates und Releases |
| `.github/workflows/` | GitHub-Actions-Workflow für die Signierung mit SignPath |
| `.signpath/artifact-configurations/` | SignPath-Artefaktkonfigurationen für App und Installer |
| `CODE_SIGNING_POLICY.md` | Öffentliche Richtlinie zu Codesignierung, Team und Datenschutz |
| `build/` | App-Symbole |
| `docs/` | README-Screenshots, Codesignierungs-Leitfaden und SignPath-Einrichtungsanleitung |
| `src-tauri/keys/` | Lokaler Signierschlüssel (nicht im Repository) |

## Lizenz

Mini Converter ist unter der GNU General Public License v3.0 oder später (`GPL-3.0-or-later`) lizenziert. Siehe [LICENSE](LICENSE).

Melde Fehler und Funktionswünsche über [GitHub Issues](https://github.com/knne331/Mini-Converter/issues).
