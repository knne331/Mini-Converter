export type CategoryId = 'visual' | 'audio' | 'video' | 'text' | 'subtitle' | 'data';

export interface MiniFile {
  path: string;
  name: string;
  size: number;
  ext: string;
  category: CategoryId;
}

export type SelectFilesResult =
  | { status: 'ok'; files: MiniFile[]; skipped: number }
  | { status: 'canceled' }
  | { status: 'unsupported' };

export interface SaveResult {
  saved: boolean;
  path?: string;
  folder?: string;
  count?: number;
  failed?: number;
}

export interface OutputFile {
  name: string;
  path: string;
  size: number;
}

export type SaveItem = OutputFile & { directory?: string };

export interface ConversionSettings {
  quality: number;
  maxWidth: number | null;
  pdfScale: number;
  bitrate: number;
  indent: 2 | 4;
  useGpu: boolean;
}

export interface VideoGpuInfo {
  available: boolean;
  name?: string;
}

export interface ConvertRequest {
  id: string;
  path: string;
  name: string;
  category: CategoryId;
  inputFormat: string;
  targetFormat: string;
  settings: ConversionSettings;
}

export interface ConvertResult {
  id: string;
  ok: boolean;
  outputs?: OutputFile[];
  error?: string;
  /** Short note such as "3 Seiten". */
  meta?: string;
}

export interface ProgressEvent {
  id: string;
  progress: number;
  label?: string;
}
