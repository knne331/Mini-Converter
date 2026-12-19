<p align="center">
  <img src="build/icon.png" alt="Mini Converter Symbol" width="112">
</p>

<h1 align="center">Mini Converter</h1>

<p align="center">
  Kleiner Datei-Konverter für Windows. Lokal, ohne Upload und ohne Anmeldung.
</p>

<p align="center">
  <a href="https://github.com/knne331/mini-converter-updates/releases/latest"><img alt="Neueste Version" src="https://img.shields.io/github/v/release/knne331/mini-converter-updates?label=Version"></a>
  <a href="https://github.com/knne331/mini-converter-updates/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/knne331/mini-converter-updates/total?label=Downloads"></a>
  <img alt="Windows 10 und 11, 64 Bit" src="https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0078D4?logo=windows">
  <a href="LICENSE"><img alt="Lizenz GPL-3.0-or-later" src="https://img.shields.io/github/license/knne331/mini-converter-updates"></a>
</p>

<p align="center">
  <img src="docs/screenshot.png" alt="Hauptfenster von Mini Converter" width="360">
</p>

Mini Converter wandelt Bilder, PDFs, Audio, Videos, Texte, Untertitel und Datendateien auf deinem PC um. Die Dateien bleiben auf deinem Computer. Es gibt keinen Upload, kein Konto und keine Telemetrie.

Dieses Repository enthält den Quellcode, die Releases und den signierten Update-Kanal der App.

## Download

Die neueste Version findest du auf der [Release-Seite](https://github.com/knne331/mini-converter-updates/releases/latest). Der direkte Download heißt `MiniConverter-Setup.exe` und ist etwa 32 MB groß. Im Release liegt derselbe Installer zusätzlich mit Versionsname bei, aktuell `Mini-Converter-2.1.1-Setup.exe`.

**[Mini Converter für Windows herunterladen](https://github.com/knne331/mini-converter-updates/releases/latest/download/MiniConverter-Setup.exe)**

- Windows 10 oder Windows 11, 64 Bit
- Installation für den angemeldeten Benutzer
- Der Installer richtet Mini Converter ein.
- Fehlt Microsoft Edge WebView2, richtet das Setup die nötige Komponente ein.
- Vorhandene Dateien werden beim Umwandeln nicht überschrieben. Mini Converter wählt dann einen freien Namen.

Jedes Release enthält eine `SHA256SUMS.txt` zum Prüfen der Downloads. Die Dateien `latest.json` und `MiniConverter-Setup.exe.sig` gehören zur automatischen Aktualisierung.

### Hinweis zu Windows SmartScreen

Der Installer hat keine Windows-Code-Signatur. Windows SmartScreen kann beim ersten Start deshalb eine Warnung wie „Windows hat den PC geschützt“ anzeigen. Prüfe die Datei in diesem Fall mit `SHA256SUMS.txt`. Stimmt der Wert, kannst du die Datei über „Weitere Informationen“ → „Trotzdem ausführen“ starten.

Prüfsumme unter Windows:

```powershell
Get-FileHash .\MiniConverter-Setup.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

Der Wert aus `Get-FileHash` muss mit dem Eintrag in `SHA256SUMS.txt` übereinstimmen. Die Update-Dateien für die automatische Aktualisierung sind separat signiert. Damit prüft die App, dass ein Update von diesem Projekt stammt.

## Funktionen

- **Viele Formate:** Bilder, PDFs, Audio, Videos, Texte, Untertitel und Datendateien umwandeln.
- **Mehrere Dateien:** bis zu 200 Dateien in die Liste legen und in einem Durchgang umwandeln.
- **Schnell:** bis zu drei schnelle Umwandlungen laufen gleichzeitig. Medienumwandlungen mit FFmpeg laufen nacheinander.
- **Einfache Auswahl:** Zielformat pro Datei wählen oder mit „Alle auf …“ für alle passenden Dateien setzen. Mini Converter merkt sich das zuletzt gewählte Zielformat.
- **Größe im Blick:** Vorher- und Nachher-Größe werden pro Datei angezeigt.
- **Speichern wie gewünscht:** im gleichen Ordner wie das Original oder in einem selbst gewählten Zielordner.
- **Explorer-Menü:** Rechtsklick auf eine Datei → **Mit Mini Converter umwandeln** öffnet die App. Unter **Umwandeln in** stehen direkte Ziele wie „Als PNG umwandeln“ bereit. Unter Windows 11 findest du die Einträge unter **Weitere Optionen anzeigen**.
- **Automatische Updates:** Die App prüft beim Start und über die Schaltfläche **Updates** auf neue Versionen. Updates sind signiert und werden aus diesem Repository geladen.
- **Kommandozeile:** Dateien auch ohne Fenster umwandeln, zum Beispiel für Stapel oder andere Programme.

## Unterstützte Formate

| Bereich | Eingabe | Ausgabe |
| --- | --- | --- |
| Bilder & PDF | JPG, PNG, WebP, AVIF, GIF, TIFF, BMP, SVG, HEIC, PDF, TGA, PSD, QOI, PCX, PPM, EXR, JP2 und weitere | JPG, PNG, WebP, AVIF, TIFF, GIF, BMP, PDF, TGA, QOI, PCX, PPM, EXR, SGI, DPX, JP2; animierte GIFs auch als Video |
| Audio | MP3, WAV, OGG, M4A, AAC, FLAC, OPUS, AIFF, WMA, AMR, MKA, AC3, EAC3, APE, WV, TTA, CAF, AU, VOC, DSF, DTS, SPX, MP2 | MP3, WAV, OGG, OPUS, FLAC, M4A, AAC, AIFF, WMA, AC3, EAC3, MP2, MKA, CAF, AU, WV, TTA, SPX, VOC |
| Video | MP4, M4V, MOV, MKV, WebM, AVI, WMV, FLV, MPG, MPEG, 3GP, 3G2, TS, M2TS, VOB, ASF, OGV, M2V, NUT, RM, IVF, Y4M, MXF, DV | MP4, MKV, MOV, WebM, AVI, WMV, FLV, MPG, TS, 3GP, OGV, GIF |
| Text & Dokumente | TXT, MD, HTML, LOG, RTF, DOCX, ODT, EPUB, PPTX | TXT, MD, HTML |
| Untertitel | SRT, VTT, ASS | SRT, VTT, TXT |
| Daten | JSON, JSONL, YAML, TOML, XML, CSV, TSV, INI, XLSX | JSON, JSONL, YAML, TOML, XML, CSV, TSV, INI |

Insgesamt kennt der Installer 131 Dateiendungen, inklusive gebräuchlicher Alternativnamen wie `.jpeg`, `.htm`, `.yml` und `.markdown`. Die vollständige Liste zeigt die Schaltfläche **Formate** in der App.

## Bedienung

1. Dateien in das Fenster ziehen oder **Dateien auswählen** anklicken.
2. Pro Datei das Zielformat wählen. Mit **Alle auf …** setzt du ein gemeinsames Ziel für alle passenden Dateien.
3. **Umwandeln** starten.
4. Falls „Im gleichen Ordner wie Original speichern“ nicht aktiv ist, den Speicherort wählen.

Rechtsklick im Explorer:

- **Mit Mini Converter umwandeln** öffnet die ausgewählte Datei in der App.
- **Umwandeln in → Als PNG umwandeln** (oder ein anderes Schnellziel) wandelt die Datei direkt um und legt sie im Quellordner ab.

## Kommandozeile

Die installierte `mini-converter.exe` unterstützt auch den Aufruf ohne Fenster:

```powershell
& "$env:LOCALAPPDATA\Mini Converter\mini-converter.exe" --convert "foto.jpg" --to png --out "C:\Ausgabe"
& "$env:LOCALAPPDATA\Mini Converter\mini-converter.exe" --convert a.json b.json --to csv --out "C:\Ausgabe"
```

Optionen:

- `--convert <Datei>...` wandelt eine oder mehrere Dateien ohne Fenster um.
- `--to <Format>` setzt das Zielformat, zum Beispiel `png`, `mp3` oder `pdf`. Ohne Angabe wird das passende Standardziel gewählt.
- `--out <Ordner>` setzt den Zielordner. Ohne Angabe wird im Ordner der Ausgangsdatei gespeichert.
- `--help` und `--version` zeigen Hilfe und Version.

## Automatische Updates

Beim Start und auf Klick auf **Updates** lädt Mini Converter `latest.json` aus dem neuesten Release dieses Repositorys. Ist eine höhere Version verfügbar, lädt die App den signierten Installer, prüft die Signatur, installiert das Update und startet neu.

- `latest.json` beschreibt Version, Änderungen, Signatur und Download-Adresse.
- `MiniConverter-Setup.exe` ist der Installer und zugleich die Update-Datei.
- `MiniConverter-Setup.exe.sig` ist die zugehörige Signatur.

Der öffentliche Prüfschlüssel ist in `src-tauri/tauri.conf.json` hinterlegt. Der private Schlüssel liegt nicht im Repository.

## Entwicklung und Build

Voraussetzungen für einen eigenen Build unter Windows:

- [Bun](https://bun.sh/)
- [Rust](https://rustup.rs/) mit MSVC-Toolchain
- Visual Studio Build Tools mit der Workload „Desktopentwicklung mit C++“
- Microsoft Edge WebView2 Runtime (bei Windows 11 vorhanden)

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

Für `build:installer` und `package` wird ein Signierschlüssel benötigt, weil die Updater-Signatur erstellt wird. Lege ihn unter `src-tauri/keys/updater.key` ab oder setze `MINI_UPDATER_KEY_FILE` auf eine andere Datei. Der Schlüsselordner und `release/` sind von Git ausgeschlossen.

`bun run package` baut den Installer, kopiert die Release-Dateien nach `release/`, erstellt `release/update/latest.json` und installiert die Version lokal.

### Neues Release veröffentlichen

1. Die Version in `package.json`, `src-tauri/tauri.conf.json` und `src-tauri/Cargo.toml` gleich halten.
2. Prüfungen und Paketbau ausführen: `bun run typecheck`, `cargo test --manifest-path src-tauri/Cargo.toml`, `bun run package`.
3. Ein neues GitHub-Release mit dem Tag `v<Version>` anlegen und als neuestes Release markieren.
4. Diese Dateien aus `release/` hochladen: `update/latest.json`, `MiniConverter-Setup.exe`, `MiniConverter-Setup.exe.sig`.
5. Zusätzlich den Installer unter einem Versionsnamen (zum Beispiel `Mini-Converter-2.1.1-Setup.exe`) und eine `SHA256SUMS.txt` anhängen.

Die Update-Adresse der App zeigt immer auf das neueste Release. Deshalb muss das neue Release als „Latest“ markiert sein.

## Projektstruktur

| Pfad | Inhalt |
| --- | --- |
| `src/renderer/` | Oberfläche der App (TypeScript, HTML, CSS) |
| `src/shared/` | Formatliste und gemeinsame Typen |
| `src-tauri/src/` | Rust-Teil: Umwandlung, Dateien, Explorer, CLI und Updates |
| `src-tauri/windows/installer-hooks.nsh` | Generierte Explorer-Menüeinträge für den Installer |
| `src-tauri/tauri.conf.json` | Tauri-Konfiguration, Version, Update-Adresse und Prüfschlüssel |
| `scripts/` | Build-, Installations- und Update-Skripte |
| `build/` | App-Symbole |
| `docs/` | Screenshot für die README |
| `src-tauri/keys/` | Lokaler Signierschlüssel (nicht im Repository) |

## Lizenz

Mini Converter steht unter der GNU General Public License v3.0 oder später (`GPL-3.0-or-later`). Siehe [LICENSE](LICENSE).

Fehler und Wünsche kannst du über die [GitHub-Issues](https://github.com/knne331/mini-converter-updates/issues) melden.
