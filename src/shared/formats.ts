import type { CategoryId, ConversionSettings } from './types';

export interface CategoryInfo {
  id: CategoryId;
  label: string;
  hint: string;
}

export const CATEGORIES: CategoryInfo[] = [
  {
    id: 'visual',
    label: 'Bilder & PDF',
    hint: 'JPG, PNG, WebP, GIF, HEIC, PDF',
  },
  {
    id: 'audio',
    label: 'Audio',
    hint: 'MP3, WAV, OGG, FLAC, M4A',
  },
  {
    id: 'video',
    label: 'Video',
    hint: 'MP4, MKV, MOV, WebM, AVI, GIF',
  },
  {
    id: 'text',
    label: 'Text & Dokumente',
    hint: 'TXT, MD, HTML, RTF, DOCX, ODT, EPUB, PPTX',
  },
  {
    id: 'subtitle',
    label: 'Untertitel',
    hint: 'SRT, VTT, ASS',
  },
  {
    id: 'data',
    label: 'Daten',
    hint: 'JSON, YAML, TOML, XML, CSV, INI, XLSX',
  },
];

export const CATEGORY_BY_ID: Record<CategoryId, CategoryInfo> = {
  visual: CATEGORIES[0],
  audio: CATEGORIES[1],
  video: CATEGORIES[2],
  text: CATEGORIES[3],
  subtitle: CATEGORIES[4],
  data: CATEGORIES[5],
};

/** File extensions are mapped to one canonical name before anything else happens. */
export const FORMAT_ALIASES: Record<string, string> = {
  jpeg: 'jpg',
  jpe: 'jpg',
  jfif: 'jpg',
  tif: 'tiff',
  heif: 'heic',
  apng: 'png',
  yml: 'yaml',
  oga: 'ogg',
  aif: 'aiff',
  m4b: 'm4a',
  m4r: 'm4a',
  aifc: 'aiff',
  adts: 'aac',
  snd: 'au',
  ndjson: 'jsonl',
  htm: 'html',
  xhtml: 'html',
  markdown: 'md',
  properties: 'ini',
  j2k: 'jp2',
  jpx: 'jp2',
  jpf: 'jp2',
  jpm: 'jp2',
  mts: 'm2ts',
  m2t: 'm2ts',
  ogm: 'ogv',
  f4v: 'mp4',
  docm: 'docx',
  dotx: 'docx',
  ott: 'odt',
  ssa: 'ass',
};

export const VISUAL_INPUTS = [
  'jpg',
  'png',
  'webp',
  'avif',
  'gif',
  'tiff',
  'bmp',
  'svg',
  'heic',
  'pdf',
  'tga',
  'psd',
  'qoi',
  'pcx',
  'ppm',
  'pgm',
  'pbm',
  'exr',
  'hdr',
  'sgi',
  'dds',
  'dpx',
  'jp2',
  'jls',
  'pfm',
  'pam',
  'wbmp',
  'xbm',
  'xpm',
  'xwd',
  'fits',
  'ico',
] as const;

/** Image inputs that are decoded with FFmpeg before sharp processes them. */
export const FFMPEG_IMAGE_INPUTS = [
  'bmp',
  'tga',
  'psd',
  'qoi',
  'pcx',
  'ppm',
  'pgm',
  'pbm',
  'exr',
  'hdr',
  'sgi',
  'dds',
  'dpx',
  'jp2',
  'jls',
  'pfm',
  'pam',
  'wbmp',
  'xbm',
  'xpm',
  'xwd',
  'fits',
] as const;

export const IMAGE_OUTPUTS = [
  'jpg',
  'png',
  'webp',
  'avif',
  'tiff',
  'gif',
  'bmp',
  'pdf',
  'tga',
  'qoi',
  'pcx',
  'ppm',
  'exr',
  'sgi',
  'dpx',
  'jp2',
] as const;
export const PDF_OUTPUTS = [
  'jpg',
  'png',
  'webp',
  'avif',
  'tiff',
  'gif',
  'bmp',
  'tga',
  'qoi',
  'pcx',
  'ppm',
  'exr',
  'sgi',
  'dpx',
  'jp2',
] as const;

export const AUDIO_INPUTS = [
  'mp3',
  'wav',
  'ogg',
  'm4a',
  'aac',
  'flac',
  'opus',
  'aiff',
  'wma',
  'amr',
  'mka',
  'ac3',
  'eac3',
  'ape',
  'wv',
  'tta',
  'caf',
  'au',
  'voc',
  'dsf',
  'dts',
  'spx',
  'mp2',
] as const;
export const AUDIO_OUTPUTS = [
  'mp3',
  'wav',
  'ogg',
  'opus',
  'flac',
  'm4a',
  'aac',
  'aiff',
  'wma',
  'ac3',
  'eac3',
  'mp2',
  'mka',
  'caf',
  'au',
  'wv',
  'tta',
  'spx',
  'voc',
] as const;

export const VIDEO_INPUTS = [
  'mp4',
  'm4v',
  'mov',
  'mkv',
  'webm',
  'avi',
  'wmv',
  'flv',
  'mpg',
  'mpeg',
  '3gp',
  '3g2',
  'ts',
  'm2ts',
  'vob',
  'asf',
  'ogv',
  'm2v',
  'nut',
  'rm',
  'ivf',
  'y4m',
  'mxf',
  'dv',
] as const;
export const VIDEO_OUTPUTS = ['mp4', 'mkv', 'mov', 'webm', 'avi', 'wmv', 'flv', 'mpg', 'ts', '3gp', 'ogv', 'gif'] as const;

export const TEXT_INPUTS = ['txt', 'md', 'html', 'log', 'rtf', 'docx', 'odt', 'epub', 'pptx'] as const;
export const TEXT_OUTPUTS = ['txt', 'md', 'html'] as const;

export const SUBTITLE_INPUTS = ['srt', 'vtt', 'ass'] as const;
export const SUBTITLE_OUTPUTS = ['srt', 'vtt', 'txt'] as const;

export const DATA_INPUTS = ['json', 'jsonl', 'yaml', 'toml', 'xml', 'csv', 'tsv', 'ini', 'xlsx'] as const;
export const DATA_OUTPUTS = ['json', 'jsonl', 'yaml', 'toml', 'xml', 'csv', 'tsv', 'ini'] as const;

export const DEFAULT_SETTINGS: ConversionSettings = {
  quality: 95,
  maxWidth: null,
  pdfScale: 4,
  bitrate: 256,
  indent: 2,
  useGpu: true,
};

const CATEGORY_FORMATS: Record<CategoryId, readonly string[]> = {
  visual: VISUAL_INPUTS,
  audio: AUDIO_INPUTS,
  video: VIDEO_INPUTS,
  text: TEXT_INPUTS,
  subtitle: SUBTITLE_INPUTS,
  data: DATA_INPUTS,
};

export function normalizeFormat(raw: string): string {
  const lower = raw.replace(/^\./, '').trim().toLowerCase();
  return FORMAT_ALIASES[lower] ?? lower;
}

export function categoryForFormat(format: string): CategoryId | null {
  const canonical = normalizeFormat(format);
  for (const category of CATEGORIES) {
    if (CATEGORY_FORMATS[category.id].includes(canonical)) return category.id;
  }
  return null;
}

export function formatLabel(format: string): string {
  return normalizeFormat(format).toUpperCase();
}

export function outputOptionsFor(category: CategoryId, inputFormat: string): string[] {
  const input = normalizeFormat(inputFormat);
  if (category === 'visual') {
    // Animated GIF files can also be converted into video formats.
    if (input === 'gif') {
      return [...IMAGE_OUTPUTS.filter((item) => item !== input), ...VIDEO_OUTPUTS.filter((item) => item !== input)];
    }
    const pool = input === 'pdf' ? PDF_OUTPUTS : IMAGE_OUTPUTS;
    return pool.filter((item) => item !== input);
  }
  if (category === 'audio') {
    return AUDIO_OUTPUTS.filter((item) => item !== input);
  }
  if (category === 'video') {
    return VIDEO_OUTPUTS.filter((item) => item !== input);
  }
  if (category === 'text') {
    return TEXT_OUTPUTS.filter((item) => item !== input);
  }
  if (category === 'subtitle') {
    return SUBTITLE_OUTPUTS.filter((item) => item !== input);
  }
  return DATA_OUTPUTS.filter((item) => item !== input);
}

export function defaultTargetFor(category: CategoryId, inputFormat: string): string {
  const input = normalizeFormat(inputFormat);
  let preferred: string;

  if (category === 'visual') {
    if (input === 'pdf') preferred = 'png';
    else if (input === 'png') preferred = 'jpg';
    else if (input === 'webp') preferred = 'png';
    else if (input === 'avif' || input === 'tiff' || input === 'heic') preferred = 'jpg';
    else if (input === 'jpg') preferred = 'png';
    else preferred = 'png';
  } else if (category === 'audio') {
    preferred = input === 'mp3' ? 'wav' : 'mp3';
  } else if (category === 'video') {
    if (input === 'mp4') preferred = 'mkv';
    else preferred = 'mp4';
  } else if (category === 'text') {
    if (input === 'md') preferred = 'html';
    else if (input === 'txt') preferred = 'md';
    else preferred = 'txt';
  } else if (category === 'subtitle') {
    preferred = input === 'srt' ? 'vtt' : 'srt';
  } else {
    preferred = input === 'json' ? 'csv' : 'json';
  }

  const options = outputOptionsFor(category, input);
  if (options.includes(preferred)) return preferred;
  return options[0] ?? preferred;
}
