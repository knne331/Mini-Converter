import type { CategoryId } from '../../shared/types';

export type Language = 'de' | 'en';

export const DEFAULT_LANGUAGE: Language = 'de';
export const LANGUAGE_STORAGE_KEY = 'mini.language';

export function normalizeLanguage(value: string | null | undefined): Language {
  return value === 'en' ? 'en' : 'de';
}

export function loadLanguage(): Language {
  try {
    return normalizeLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY));
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function saveLanguage(language: Language): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // The choice still works for this session.
  }
}

export interface LocalizedError {
  text: string;
  language: Language;
}

export function localizedError(text: string, language: Language): LocalizedError {
  return { text, language };
}

const ERROR_PAIRS: readonly (readonly [string, string])[] = [
  [
    'Das PDF ist passwortgeschützt. Entferne den Schutz und versuche es erneut.',
    'The PDF is password-protected. Remove the protection and try again.',
  ],
  [
    'Die Datei wurde nicht gefunden. Wurde sie verschoben oder umbenannt?',
    'The file was not found. Was it moved or renamed?',
  ],
  [
    'Auf die Datei konnte nicht zugegriffen werden. Prüfe, ob sie in einem anderen Programm geöffnet ist.',
    'The file could not be accessed. Check whether it is open in another program.',
  ],
  [
    'Die Datei konnte nicht umgewandelt werden. Möglicherweise ist sie beschädigt oder hat ein nicht unterstütztes Profil.',
    'The file could not be converted. It may be damaged or have an unsupported profile.',
  ],
  ['Umwandlung abgebrochen.', 'Conversion canceled.'],
  [
    'Das Bild konnte nicht gelesen werden. Möglicherweise ist es beschädigt.',
    'The image could not be read. It may be damaged.',
  ],
  [
    'Dieses Ausgangsformat passt nicht zum gewählten Bereich.',
    'This input format does not match the selected category.',
  ],
  ['Diese Umwandlung wird nicht unterstützt.', 'This conversion is not supported.'],
  ['Die Datei wurde nicht gefunden.', 'The file was not found.'],
  ['Ungültige Anfrage.', 'Invalid request.'],
  [
    'Der Audio-Konverter konnte nicht gestartet werden.',
    'The audio converter could not be started.',
  ],
  [
    'Die umgewandelte Audiodatei konnte nicht gespeichert werden.',
    'The converted audio file could not be saved.',
  ],
  [
    'Dieses Audioformat wird als Ziel nicht unterstützt.',
    'This audio format is not supported as a target.',
  ],
  [
    'Die Audiodatei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder enthält keine Tonspur.',
    'The audio file could not be read. It may be damaged or contain no audio track.',
  ],
  [
    'Die Audiodatei kann nicht in dieses Format umgewandelt werden. Das Zielformat unterstützt diese Datei nicht.',
    'The audio file cannot be converted to this format. The target format does not support this file.',
  ],
  [
    'Die Audiodatei konnte nicht umgewandelt werden. Prüfe, ob die Datei lesbar ist.',
    'The audio file could not be converted. Check that the file is readable.',
  ],
  [
    'Dieses Videoformat wird als Ziel nicht unterstützt.',
    'This video format is not supported as a target.',
  ],
  [
    'Das Video konnte nicht gelesen werden. Möglicherweise ist es beschädigt oder enthält keine Bildspur.',
    'The video could not be read. It may be damaged or contain no video track.',
  ],
  [
    'Das Video kann nicht in dieses Format umgewandelt werden. Das Zielformat unterstützt diese Datei nicht.',
    'The video cannot be converted to this format. The target format does not support this file.',
  ],
  [
    'Das Video konnte nicht umgewandelt werden. Prüfe, ob die Datei lesbar ist.',
    'The video could not be converted. Check that the file is readable.',
  ],
  [
    'Der Video-Konverter konnte nicht gestartet werden.',
    'The video converter could not be started.',
  ],
  [
    'Die umgewandelte Videodatei konnte nicht gespeichert werden.',
    'The converted video file could not be saved.',
  ],
  [
    'Das ICO-Bild konnte nicht gelesen werden. Möglicherweise ist es beschädigt.',
    'The ICO image could not be read. It may be damaged.',
  ],
  [
    'Das HEIC-Bild konnte nicht gelesen werden. Möglicherweise ist es beschädigt.',
    'The HEIC image could not be read. It may be damaged.',
  ],
  [
    'Dieses Bildformat wird als Ziel nicht unterstützt.',
    'This image format is not supported as a target.',
  ],
  [
    'Das PDF konnte nicht in Bilder umgewandelt werden. Möglicherweise ist es beschädigt.',
    'The PDF could not be converted to images. It may be damaged.',
  ],
  ['Das PDF enthält keine Seiten.', 'The PDF has no pages.'],
  [
    'Die Untertiteldatei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder hat ein unbekanntes Format.',
    'The subtitle file could not be read. It may be damaged or have an unknown format.',
  ],
  [
    'Dieses Untertitelformat wird als Ziel nicht unterstützt.',
    'This subtitle format is not supported as a target.',
  ],
  [
    'Die EPUB-Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt.',
    'The EPUB file could not be read. It may be damaged.',
  ],
  [
    'Die EPUB-Datei enthält keinen lesbaren Text.',
    'The EPUB file contains no readable text.',
  ],
  [
    'Die PowerPoint-Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder kein PPTX.',
    'The PowerPoint file could not be read. It may be damaged or not a PPTX.',
  ],
  [
    'Die PowerPoint-Datei enthält keine lesbaren Folien.',
    'The PowerPoint file contains no readable slides.',
  ],
  [
    'Die PowerPoint-Datei enthält keinen lesbaren Text.',
    'The PowerPoint file contains no readable text.',
  ],
  [
    'Die Word-Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder kein DOCX.',
    'The Word file could not be read. It may be damaged or not a DOCX.',
  ],
  [
    'Die OpenDocument-Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder kein ODT.',
    'The OpenDocument file could not be read. It may be damaged or not an ODT.',
  ],
  ['Dieses Textformat wird als Ziel nicht unterstützt.', 'This text format is not supported as a target.'],
  ['Die Datei ist leer.', 'The file is empty.'],
  [
    'Die JSON-Datei ist ungültig. Prüfe Klammern, Kommas und Anführungszeichen.',
    'The JSON file is invalid. Check brackets, commas, and quotation marks.',
  ],
  [
    'Die YAML-Datei ist ungültig. Prüfe Einrückung, Doppelpunkte und Bindestriche.',
    'The YAML file is invalid. Check indentation, colons, and hyphens.',
  ],
  [
    'Die Daten passen nicht in das gewählte Zielformat. Prüfe zum Beispiel, ob die Struktur für eine Tabelle geeignet ist.',
    'The data does not fit the selected target format. For example, check whether the structure is suitable for a table.',
  ],
  [
    'Die TOML-Datei ist ungültig. Prüfe Tabellen, Schlüssel und Anführungszeichen.',
    'The TOML file is invalid. Check tables, keys, and quotation marks.',
  ],
  [
    'Die Excel-Datei konnte nicht gelesen werden. Möglicherweise ist sie beschädigt oder kein XLSX.',
    'The Excel file could not be read. It may be damaged or not an XLSX file.',
  ],
  [
    'Die Excel-Datei enthält keine lesbare Tabelle.',
    'The Excel file contains no readable table.',
  ],
  [
    'Bei der Umwandlung ist ein unerwarteter Fehler aufgetreten.',
    'An unexpected error occurred during conversion.',
  ],
  ['Die Datei konnte nicht umgewandelt werden.', 'The file could not be converted.'],
  ['Beim Umwandeln ist ein Fehler aufgetreten.', 'An error occurred during conversion.'],
  ['Die Datei wurde nicht umgewandelt.', 'The file was not converted.'],
];

const DE_TO_EN = new Map(ERROR_PAIRS.map(([de, en]) => [de, en]));
const EN_TO_DE = new Map(ERROR_PAIRS.map(([de, en]) => [en, de]));

/** Translate a stored error message into the current UI language. */
export function localizeError(error: LocalizedError | null | undefined, language: Language): string {
  if (!error) return '';
  const source = error.text;
  if (error.language === language) return source;
  const exact = (error.language === 'de' ? DE_TO_EN : EN_TO_DE).get(source);
  if (exact) return exact;
  if (language === 'en') {
    let match = /^Das Bild konnte nicht als (.+) erstellt werden\.$/.exec(source);
    if (match) return `The image could not be created as ${match[1]}.`;
    match = /^Die XML-Datei ist ungültig \(Zeile (\d+), Spalte (\d+)\)\.$/.exec(source);
    if (match) return `The XML file is invalid (line ${match[1]}, column ${match[2]}).`;
    match = /^Die JSONL-Datei ist ungültig \(Zeile (\d+)\)\. Jede Zeile muss ein gültiges JSON sein\.$/.exec(source);
    if (match) return `The JSONL file is invalid (line ${match[1]}). Each line must be valid JSON.`;
  } else {
    let match = /^The image could not be created as (.+)\.$/.exec(source);
    if (match) return `Das Bild konnte nicht als ${match[1]} erstellt werden.`;
    match = /^The XML file is invalid \(line (\d+), column (\d+)\)\.$/.exec(source);
    if (match) return `Die XML-Datei ist ungültig (Zeile ${match[1]}, Spalte ${match[2]}).`;
    match = /^The JSONL file is invalid \(line (\d+)\)\. Each line must be valid JSON\.$/.exec(source);
    if (match) return `Die JSONL-Datei ist ungültig (Zeile ${match[1]}). Jede Zeile muss ein gültiges JSON sein.`;
  }
  return source;
}

export interface Messages {
  settingsTitle: string;
  settingsMenuLabel: string;
  languageHeading: string;
  videoEncodingHeading: string;
  videoEncoderGpu: string;
  videoEncoderGpuHint: string;
  videoEncoderUnavailable: string;
  videoEncoderCpu: string;
  videoEncoderCpuHint: string;
  videoEncoderGpuAvailable: (name: string) => string;
  videoEncoderGpuUnavailable: string;
  videoEncoderGpuScope: string;
  dropHere: string;
  dropOr: string;
  pickFiles: string;
  dropOverlay: string;
  fileListLabel: string;
  bulkTargetLabel: string;
  bulkPlaceholder: string;
  add: string;
  clear: string;
  sameFolder: string;
  showInExplorer: string;
  convert: string;
  formatsButton: string;
  updatesButton: string;
  fileCount: (count: number) => string;
  itemRunning: string;
  itemError: string;
  cancelTitle: string;
  cancelling: string;
  savingButton: string;
  updatingButton: string;
  convertAll: string;
  updateRunningButton: string;
  checkingButton: string;
  checkForUpdatesTitle: string;
  installUpdateTitle: (version: string) => string;
  searchUpdatesTitle: string;
  remove: string;
  targetFormatAria: (name: string) => string;
  removeAria: (name: string) => string;
  addedSummary: (
    added: number,
    unsupported: number,
    overflow: number,
    duplicates: number,
    maxItems: number,
  ) => string;
  filesAdded: (count: number) => string;
  maxFilesError: (maxItems: number) => string;
  filesAlreadyListed: string;
  noneFilesSupported: string;
  noFileAdded: string;
  pickedFilesUnsupported: string;
  fileDialogFailed: string;
  droppedFileUnreadable: string;
  droppedFilesUnsupported: string;
  converting: (percent: number) => string;
  canceled: string;
  convertFailed: string;
  convertError: string;
  conversionStartFailed: string;
  fileNotConverted: string;
  noFileConverted: string;
  filesFailed: (count: number, firstMessage: string) => string;
  savingStatus: string;
  doneChooseFolder: string;
  doneChooseLocation: string;
  notSaved: string;
  savedOfMany: (saved: number, total: number) => string;
  saved: string;
  notSavedCount: (count: number) => string;
  filesSaved: (count: number) => string;
  saveFailedHint: string;
  searchingUpdates: string;
  updateAvailable: (version: string) => string;
  upToDate: string;
  updateCheckFailed: string;
  downloadingUpdate: string;
  downloadingUpdatePercent: (percent: number) => string;
  installingUpdate: string;
  updateFailed: string;
  openFormatsFailed: string;
  revealFailed: string;
  supportedFormatsTitle: string;
  formatsLead: (inputs: number, groups: number, outputs: number) => string;
  formatGroupMeta: (openCount: number, saveCount: number) => string;
  openLabel: string;
  saveLabel: string;
  aliasesLabel: string;
  categoryLabels: Record<CategoryId, string>;
  formatNotes: Record<CategoryId, string>;
}

const de: Messages = {
  settingsTitle: 'Einstellungen',
  settingsMenuLabel: 'Einstellungen',
  languageHeading: 'Sprache',
  videoEncodingHeading: 'Video-Kodierung',
  videoEncoderGpu: 'GPU',
  videoEncoderGpuHint: 'meist schneller',
  videoEncoderUnavailable: 'nicht verfügbar',
  videoEncoderCpu: 'CPU',
  videoEncoderCpuHint: 'langsamer',
  videoEncoderGpuAvailable: (name) => `GPU verfügbar: ${name}`,
  videoEncoderGpuUnavailable: 'Keine passende GPU gefunden. Es wird die CPU verwendet.',
  videoEncoderGpuScope: 'Nur für H.264-Ziele (MP4, MOV, MKV, TS, 3GP) mit üblichen 8-Bit-4:2:0-Videos.',
  dropHere: 'Dateien hierher ziehen',
  dropOr: 'oder',
  pickFiles: 'Dateien auswählen',
  dropOverlay: 'Dateien hier ablegen',
  fileListLabel: 'Dateiliste',
  bulkTargetLabel: 'Alle auf ein Zielformat setzen',
  bulkPlaceholder: 'Alle auf …',
  add: 'Hinzufügen',
  clear: 'Leeren',
  sameFolder: 'Im gleichen Ordner wie Original speichern',
  showInExplorer: 'Im Explorer zeigen',
  convert: 'Umwandeln',
  formatsButton: 'Formate',
  updatesButton: 'Updates',
  fileCount: (count) => `${count} ${count === 1 ? 'Datei' : 'Dateien'}`,
  itemRunning: 'läuft',
  itemError: 'Fehler',
  cancelTitle: 'Laufende Umwandlung abbrechen',
  cancelling: 'Wird abgebrochen…',
  savingButton: 'Speichern…',
  updatingButton: 'Wird aktualisiert…',
  convertAll: 'Alle umwandeln',
  updateRunningButton: 'Update läuft…',
  checkingButton: 'Prüfe…',
  checkForUpdatesTitle: 'Suche nach Updates',
  installUpdateTitle: (version) => `Update auf ${version} installieren`,
  searchUpdatesTitle: 'Nach Updates suchen',
  remove: 'Entfernen',
  targetFormatAria: (name) => `Zielformat für ${name}`,
  removeAria: (name) => `${name} entfernen`,
  addedSummary: (added, unsupported, overflow, duplicates, maxItems) => {
    const notes: string[] = [];
    if (unsupported > 0) notes.push(`${unsupported} nicht unterstützt`);
    if (overflow > 0) notes.push(`${overflow} nicht hinzugefügt (höchstens ${maxItems} Dateien)`);
    if (duplicates > 0) notes.push(`${duplicates} bereits in der Liste`);
    return `${added} hinzugefügt, ${notes.join(', ')}.`;
  },
  filesAdded: (count) => `${count} ${count === 1 ? 'Datei' : 'Dateien'} hinzugefügt.`,
  maxFilesError: (maxItems) => `Es können höchstens ${maxItems} Dateien in der Liste sein.`,
  filesAlreadyListed: 'Diese Dateien sind bereits in der Liste.',
  noneFilesSupported: 'Keine der Dateien wird unterstützt.',
  noFileAdded: 'Keine Datei wurde hinzugefügt.',
  pickedFilesUnsupported: 'Diese Dateien werden nicht unterstützt.',
  fileDialogFailed: 'Der Dateidialog konnte nicht geöffnet werden.',
  droppedFileUnreadable: 'Die abgelegte Datei konnte nicht gelesen werden.',
  droppedFilesUnsupported: 'Keine der abgelegten Dateien wird unterstützt.',
  converting: (percent) => `Wird umgewandelt… ${percent} %`,
  canceled: 'Abgebrochen.',
  convertFailed: 'Die Datei konnte nicht umgewandelt werden.',
  convertError: 'Beim Umwandeln ist ein Fehler aufgetreten.',
  conversionStartFailed: 'Die Umwandlung konnte nicht gestartet werden.',
  fileNotConverted: 'Die Datei wurde nicht umgewandelt.',
  noFileConverted: 'Keine Datei konnte umgewandelt werden.',
  filesFailed: (count, firstMessage) => `${count} Dateien fehlgeschlagen. ${firstMessage}`,
  savingStatus: 'Wird gespeichert…',
  doneChooseFolder: 'Fertig. Zielordner wählen…',
  doneChooseLocation: 'Fertig. Speicherort wählen…',
  notSaved: 'Nicht gespeichert.',
  savedOfMany: (saved, total) => `${saved} von ${total} Dateien gespeichert.`,
  saved: 'Gespeichert.',
  notSavedCount: (count) => `${count} nicht gespeichert.`,
  filesSaved: (count) => `${count} ${count === 1 ? 'Datei' : 'Dateien'} gespeichert.`,
  saveFailedHint: 'Speichern fehlgeschlagen. Prüfe, ob der Zielort beschreibbar ist.',
  searchingUpdates: 'Suche nach Updates…',
  updateAvailable: (version) => `Update ${version} verfügbar.`,
  upToDate: 'Mini Converter ist aktuell.',
  updateCheckFailed: 'Updateprüfung nicht möglich. Prüfe die Internetverbindung.',
  downloadingUpdate: 'Update wird geladen…',
  downloadingUpdatePercent: (percent) => `Update wird geladen… ${percent} %`,
  installingUpdate: 'Update wird installiert…',
  updateFailed: 'Update fehlgeschlagen. Bitte später erneut versuchen.',
  openFormatsFailed: 'Das Formate-Fenster konnte nicht geöffnet werden.',
  revealFailed: 'Der Ordner konnte nicht im Explorer geöffnet werden.',
  supportedFormatsTitle: 'Unterstützte Formate',
  formatsLead: (inputs, groups, outputs) =>
    `Mini Converter öffnet ${inputs} Formate in ${groups} Gruppen und bietet zusammen ${outputs} Zielformate. Alternative Endungen stehen unter „Auch“.`,
  formatGroupMeta: (openCount, saveCount) => `${openCount} öffnen · ${saveCount} speichern`,
  openLabel: 'Öffnen',
  saveLabel: 'Speichern',
  aliasesLabel: 'Auch:',
  categoryLabels: {
    visual: 'Bilder & PDF',
    audio: 'Audio',
    video: 'Video',
    text: 'Text & Dokumente',
    subtitle: 'Untertitel',
    data: 'Daten',
  },
  formatNotes: {
    visual:
      'Bilder behalten ihre Größe und werden in hoher Qualität gespeichert. Transparenz und Farbprofil bleiben erhalten, soweit das Zielformat sie unterstützt. Ein PDF aus einem Bild wird mit 288 dpi angelegt; nur bei Bildern über 14400 Pixel wird die Seite auf 200 Zoll begrenzt. PDF-Seiten werden mit 288 dpi in Bilder umgewandelt. GIF kann auch in Videoformate (MP4, MKV, MOV, WebM, AVI) umgewandelt werden.',
    audio:
      'Audio behält Abtastrate, Kanäle und Bittiefe, soweit das Zielformat sie unterstützt. Passen die Codecs zum Zielformat, wird der Ton ohne Neukodierung übernommen (z. B. FLAC → MKA). Sonst wird in hoher Qualität umgewandelt.',
    video:
      'Video behält Auflösung, Bildrate und Farbtiefe, soweit das Zielformat sie unterstützt. Passen die Codecs zum Zielformat, wird das Video ohne Neukodierung übernommen (z. B. MP4 → MKV). Sonst wird in hoher Qualität umgewandelt. In den Einstellungen lässt sich zwischen GPU (schneller) und CPU (langsamer) wählen. Die GPU beschleunigt H.264-Ziele (MP4, MOV, MKV, TS, 3GP) bei üblichen 8-Bit-4:2:0-Videos; andere Pixelformate (z. B. 10 Bit oder voller Farbumfang) sowie andere Ziele oder ein GPU-Fehler nutzen die CPU. GIF behält Auflösung und Bildrate, hat aber nur 256 Farben.',
    text: 'DOCX, ODT, PPTX und EPUB werden gelesen und in Text, Markdown oder HTML umgewandelt.',
    subtitle: 'ASS und SSA werden gelesen. Aus Untertiteln wird auch reiner Text.',
    data: 'XLSX wird als Tabelle gelesen und kann in jedes Datenformat gespeichert werden. Mehrere Blätter kommen mit: als Blatt-Spalte in CSV/TSV, sonst je Blatt benannt.',
  },
};

const en: Messages = {
  settingsTitle: 'Settings',
  settingsMenuLabel: 'Settings',
  languageHeading: 'Language',
  videoEncodingHeading: 'Video encoding',
  videoEncoderGpu: 'GPU',
  videoEncoderGpuHint: 'usually faster',
  videoEncoderUnavailable: 'not available',
  videoEncoderCpu: 'CPU',
  videoEncoderCpuHint: 'slower',
  videoEncoderGpuAvailable: (name) => `GPU available: ${name}`,
  videoEncoderGpuUnavailable: 'No compatible GPU found. The CPU is used.',
  videoEncoderGpuScope: 'Only for H.264 targets (MP4, MOV, MKV, TS, 3GP) with common 8-bit 4:2:0 videos.',
  dropHere: 'Drag files here',
  dropOr: 'or',
  pickFiles: 'Select files',
  dropOverlay: 'Drop files here',
  fileListLabel: 'File list',
  bulkTargetLabel: 'Set all files to one target format',
  bulkPlaceholder: 'Set all to…',
  add: 'Add',
  clear: 'Clear',
  sameFolder: 'Save in the same folder as original',
  showInExplorer: 'Show in Explorer',
  convert: 'Convert',
  formatsButton: 'Formats',
  updatesButton: 'Updates',
  fileCount: (count) => `${count} ${count === 1 ? 'file' : 'files'}`,
  itemRunning: 'running',
  itemError: 'Error',
  cancelTitle: 'Cancel running conversion',
  cancelling: 'Canceling…',
  savingButton: 'Saving…',
  updatingButton: 'Updating…',
  convertAll: 'Convert all',
  updateRunningButton: 'Updating…',
  checkingButton: 'Checking…',
  checkForUpdatesTitle: 'Check for updates',
  installUpdateTitle: (version) => `Install update ${version}`,
  searchUpdatesTitle: 'Check for updates',
  remove: 'Remove',
  targetFormatAria: (name) => `Target format for ${name}`,
  removeAria: (name) => `Remove ${name}`,
  addedSummary: (added, unsupported, overflow, duplicates, maxItems) => {
    const notes: string[] = [];
    if (unsupported > 0) notes.push(`${unsupported} not supported`);
    if (overflow > 0) notes.push(`${overflow} not added (maximum ${maxItems} files)`);
    if (duplicates > 0) notes.push(`${duplicates} already in the list`);
    return `${added} added, ${notes.join(', ')}.`;
  },
  filesAdded: (count) => `${count} ${count === 1 ? 'file' : 'files'} added.`,
  maxFilesError: (maxItems) => `The list can hold at most ${maxItems} files.`,
  filesAlreadyListed: 'These files are already in the list.',
  noneFilesSupported: 'None of the files are supported.',
  noFileAdded: 'No file was added.',
  pickedFilesUnsupported: 'These files are not supported.',
  fileDialogFailed: 'The file dialog could not be opened.',
  droppedFileUnreadable: 'The dropped file could not be read.',
  droppedFilesUnsupported: 'None of the dropped files are supported.',
  converting: (percent) => `Converting… ${percent} %`,
  canceled: 'Canceled.',
  convertFailed: 'The file could not be converted.',
  convertError: 'An error occurred during conversion.',
  conversionStartFailed: 'The conversion could not be started.',
  fileNotConverted: 'The file was not converted.',
  noFileConverted: 'No file could be converted.',
  filesFailed: (count, firstMessage) => `${count} files failed. ${firstMessage}`,
  savingStatus: 'Saving…',
  doneChooseFolder: 'Done. Choose a destination folder…',
  doneChooseLocation: 'Done. Choose a save location…',
  notSaved: 'Not saved.',
  savedOfMany: (saved, total) => `Saved ${saved} of ${total} files.`,
  saved: 'Saved.',
  notSavedCount: (count) => `${count} not saved.`,
  filesSaved: (count) => `${count} ${count === 1 ? 'file' : 'files'} saved.`,
  saveFailedHint: 'Saving failed. Check that the destination is writable.',
  searchingUpdates: 'Checking for updates…',
  updateAvailable: (version) => `Update ${version} is available.`,
  upToDate: 'Mini Converter is up to date.',
  updateCheckFailed: 'Could not check for updates. Check the internet connection.',
  downloadingUpdate: 'Downloading update…',
  downloadingUpdatePercent: (percent) => `Downloading update… ${percent} %`,
  installingUpdate: 'Installing update…',
  updateFailed: 'Update failed. Please try again later.',
  openFormatsFailed: 'The formats window could not be opened.',
  revealFailed: 'The folder could not be opened in Explorer.',
  supportedFormatsTitle: 'Supported formats',
  formatsLead: (inputs, groups, outputs) =>
    `Mini Converter opens ${inputs} formats in ${groups} groups and offers ${outputs} target formats in total. Alternative extensions are listed under “Aliases”.`,
  formatGroupMeta: (openCount, saveCount) => `${openCount} open · ${saveCount} save`,
  openLabel: 'Open',
  saveLabel: 'Save',
  aliasesLabel: 'Aliases:',
  categoryLabels: {
    visual: 'Images & PDF',
    audio: 'Audio',
    video: 'Video',
    text: 'Text & documents',
    subtitle: 'Subtitles',
    data: 'Data',
  },
  formatNotes: {
    visual:
      'Images keep their size and are saved in high quality. Transparency and color profiles are preserved as far as the target format supports them. A PDF created from an image uses 288 dpi; only images over 14400 pixels have the page limited to 200 inches. PDF pages are converted to images at 288 dpi. GIF can also be converted to video formats (MP4, MKV, MOV, WebM, AVI).',
    audio:
      'Audio keeps its sample rate, channels, and bit depth as far as the target format supports them. If the codecs match the target format, the audio is copied without re-encoding (e.g. FLAC → MKA). Otherwise it is converted in high quality.',
    video:
      'Video keeps its resolution, frame rate, and color depth as far as the target format supports them. If the codecs match the target format, the video is copied without re-encoding (e.g. MP4 → MKV). Otherwise it is converted in high quality. In Settings you can choose between GPU (faster) and CPU (slower). The GPU speeds up H.264 targets (MP4, MOV, MKV, TS, 3GP) for common 8-bit 4:2:0 videos; other pixel formats (e.g. 10-bit or full range), other targets, or a GPU error use the CPU. GIF keeps its resolution and frame rate, but has only 256 colors.',
    text: 'DOCX, ODT, PPTX, and EPUB are read and converted to text, Markdown, or HTML.',
    subtitle: 'ASS and SSA are read. Subtitles can also be converted to plain text.',
    data: 'XLSX is read as a table and can be saved in any data format. Multiple sheets are included: as a sheet column in CSV/TSV, otherwise named per sheet.',
  },
};

export const MESSAGES: Record<Language, Messages> = { de, en };

export function messagesFor(language: Language): Messages {
  return MESSAGES[language];
}
