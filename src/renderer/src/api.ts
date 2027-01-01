import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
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

const api = {
  selectFiles: (): Promise<SelectFilesResult> => invoke<SelectFilesResult>('select_files'),
  describePaths: (paths: string[]): Promise<MiniFile[]> => invoke<MiniFile[]>('describe_paths', { paths }),
  takePendingFiles: (): Promise<string[]> => invoke<string[]>('take_pending_files'),
  beginConversion: (): Promise<void> => invoke<void>('begin_conversion'),
  convertFile: (request: ConvertRequest): Promise<ConvertResult> => invoke<ConvertResult>('convert_file', { request }),
  cancelConversion: (): Promise<void> => invoke<void>('cancel_conversion'),
  onProgress: (callback: (event: ProgressEvent) => void) => {
    let unlisten: UnlistenFn | undefined;
    let disposed = false;
    void listen<ProgressEvent>('mini:progress', (event) => callback(event.payload))
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  },
  saveOutput: (output: SaveItem, startDir?: string): Promise<SaveResult> =>
    invoke<SaveResult>('save_output', { output, startDir: startDir ?? null }),
  saveOutputs: (outputs: SaveItem[], startDir?: string): Promise<SaveResult> =>
    invoke<SaveResult>('save_outputs', { outputs, startDir: startDir ?? null }),
  revealInExplorer: (path: string): Promise<void> => invoke<void>('reveal_in_explorer', { path }),
  openFormats: (): Promise<void> => invoke<void>('open_formats'),
  setLanguage: (language: Language): Promise<void> => invoke<void>('set_language', { language }),
  videoGpuInfo: (): Promise<VideoGpuInfo> => invoke<VideoGpuInfo>('video_gpu_info'),
};

window.mini = api;

export interface FileDropHandlers {
  onEnter: () => void;
  onLeave: () => void;
  onDrop: (paths: string[]) => void;
}

/** Listen to files dropped onto the Tauri window. */
export async function onFileDrop(handlers: FileDropHandlers): Promise<() => void> {
  const unlisten = await getCurrentWebview().onDragDropEvent((event) => {
    const payload = event.payload;
    if (payload.type === 'enter') handlers.onEnter();
    else if (payload.type === 'leave') handlers.onLeave();
    else if (payload.type === 'drop') handlers.onDrop(payload.paths);
  });
  return () => {
    void unlisten();
  };
}

/** Listen for files passed to the running app from Explorer. */
export async function onOpenFiles(callback: () => void): Promise<() => void> {
  const unlisten = await listen('mini:files', () => callback());
  return () => {
    void unlisten();
  };
}

/** Keep all open windows on the same language. */
export async function onLanguageChange(callback: (language: string) => void): Promise<() => void> {
  const unlisten = await listen<string>('mini:language', (event) => callback(event.payload));
  return () => {
    void unlisten();
  };
}
