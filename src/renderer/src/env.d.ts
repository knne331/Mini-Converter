import type {
  ConvertRequest,
  ConvertResult,
  MiniFile,
  ProgressEvent,
  SaveItem,
  SaveResult,
  SelectFilesResult,
  VideoGpuInfo,
} from '../../shared/types';
import type { Language } from './i18n';

interface MiniApi {
  selectFiles: () => Promise<SelectFilesResult>;
  describePaths: (paths: string[]) => Promise<MiniFile[]>;
  takePendingFiles: () => Promise<string[]>;
  beginConversion: () => Promise<void>;
  convertFile: (request: ConvertRequest) => Promise<ConvertResult>;
  cancelConversion: () => Promise<void>;
  onProgress: (callback: (event: ProgressEvent) => void) => () => void;
  saveOutput: (output: SaveItem, startDir?: string) => Promise<SaveResult>;
  saveOutputs: (outputs: SaveItem[], startDir?: string) => Promise<SaveResult>;
  revealInExplorer: (path: string) => Promise<void>;
  openFormats: () => Promise<void>;
  setLanguage: (language: Language) => Promise<void>;
  videoGpuInfo: () => Promise<VideoGpuInfo>;
}

declare global {
  interface Window {
    mini: MiniApi;
    __miniFormatsWindow?: boolean;
  }
}

export {};
