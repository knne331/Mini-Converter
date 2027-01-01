import { relaunch } from '@tauri-apps/plugin-process';
import { check } from '@tauri-apps/plugin-updater';
import {
  DEFAULT_SETTINGS,
  VIDEO_OUTPUTS,
  defaultTargetFor,
  formatLabel,
  normalizeFormat,
  outputOptionsFor,
} from '../../shared/formats';
import type { MiniFile, OutputFile, SaveItem, VideoGpuInfo } from '../../shared/types';
import { onFileDrop, onLanguageChange, onOpenFiles } from './api';
import { renderFormatsPage } from './formats-page';
import {
  loadLanguage,
  localizedError,
  localizeError,
  messagesFor,
  normalizeLanguage,
  saveLanguage,
  type Language,
  type LocalizedError,
  type Messages,
} from './i18n';
import { createSettingsMenu, type VideoEncoderChoice } from './settings-menu';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

const STORAGE_LAST_DIR = 'mini.lastSaveDir';
const STORAGE_BESIDE = 'mini.saveBesideSource';
const STORAGE_TARGETS = 'mini.targetFormats';
const STORAGE_VIDEO_ENCODER = 'mini.videoEncoder';
const MAX_ITEMS = 200;
const MAX_FAST_JOBS = 6;
const PARALLEL_AUDIO_JOBS = 2;
const UPDATE_CHECK_DELAY_MS = 2500;

type Phase = 'idle' | 'converting' | 'saving' | 'updating';
type ItemState = 'idle' | 'active' | 'done' | 'error';
type AvailableUpdate = NonNullable<Awaited<ReturnType<typeof check>>>;
type ItemOutcome = { ok: true; outputs: OutputFile[] } | { ok: false; message: LocalizedError };
type StatusText = (messages: Messages) => string;

interface QueueItem {
  key: string;
  file: MiniFile;
  target: string;
  state: ItemState;
  error?: LocalizedError;
  outputSize?: number;
  progress?: number;
}

interface ActiveTask {
  index: number;
  item: QueueItem;
  percent: number;
}

function createId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Parent folder of an absolute Windows path. */
function directoryOf(path: string): string {
  const index = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));
  if (index <= 0) return '';
  if (index === 2 && path[1] === ':') return path.slice(0, 3);
  return path.slice(0, index);
}

function loadStored(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function storeValue(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The setting still works for this session.
  }
}

function normalizeVideoEncoder(value: string | null | undefined): VideoEncoderChoice {
  return value === 'cpu' ? 'cpu' : 'gpu';
}

function loadRememberedTargets(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_TARGETS);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string' && value.trim() !== '') {
        result[normalizeFormat(key)] = normalizeFormat(value);
      }
    }
    return result;
  } catch {
    return {};
  }
}

function formatBytes(bytes: number, language: Language): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '–';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value >= 100 ? 0 : 1;
  const formatted = value.toLocaleString(language === 'de' ? 'de-DE' : 'en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${formatted} ${units[unit]}`;
}

function isVideoJob(item: QueueItem): boolean {
  if (item.file.category === 'video') return true;
  return (
    item.file.category === 'visual' &&
    item.file.ext === 'gif' &&
    (VIDEO_OUTPUTS as readonly string[]).includes(item.target)
  );
}

function fastJobLimit(): number {
  const cores = navigator.hardwareConcurrency || 4;
  return Math.max(3, Math.min(MAX_FAST_JOBS, cores - 1));
}

function pdfJobLimit(): number {
  return (navigator.hardwareConcurrency || 4) >= 12 ? 2 : 1;
}

function isPdfJob(item: QueueItem): boolean {
  return item.file.category === 'visual' && item.file.ext === 'pdf';
}

function itemMetaText(item: QueueItem, t: Messages, language: Language): string {
  const input = formatBytes(item.file.size, language);
  if (item.state === 'active') {
    return item.progress !== undefined
      ? `${input} · ${Math.round(item.progress)} %`
      : `${input} · ${t.itemRunning}`;
  }
  if (item.state === 'done' && item.outputSize !== undefined) {
    return `${input} → ${formatBytes(item.outputSize, language)}`;
  }
  if (item.state === 'error') return `${input} · ${t.itemError}`;
  return input;
}

function renderConverter(container: HTMLElement): void {
  let items: QueueItem[] = [];
  let phase: Phase = 'idle';
  let cancelRequested = false;
  let cancelling = false;
  let language: Language = loadLanguage();
  let messages: Messages = messagesFor(language);
  let status: StatusText | null = null;
  let statusKind: 'info' | 'error' | 'done' = 'info';
  let revealPath = '';
  let lastSaveDir = loadStored(STORAGE_LAST_DIR);
  let saveBesideSource = loadStored(STORAGE_BESIDE) === '1';
  let videoEncoder: VideoEncoderChoice = normalizeVideoEncoder(loadStored(STORAGE_VIDEO_ENCODER));
  let gpuInfo: VideoGpuInfo | null = null;
  let rememberedTargets = loadRememberedTargets();
  const activeTasks = new Map<string, ActiveTask>();
  let finishedCount = 0;
  let totalCount = 0;
  let availableUpdate: AvailableUpdate | null = null;
  let updateBusy = false;
  let checkingManual = false;

  container.innerHTML = `
    <main class="app" id="app">
      <div class="drop" id="drop" role="button" tabindex="0">
        <span class="drop-plus">+</span>
        <span class="drop-text"></span>
        <span class="drop-or"></span>
        <button type="button" class="pick" id="pick"></button>
      </div>
      <section class="queue" id="queue" hidden aria-label="">
        <div class="queue-head">
          <span id="queueSummary"></span>
          <select class="bulk-target" id="bulkTarget" aria-label="" hidden></select>
          <div class="queue-actions">
            <button type="button" class="link-btn" id="addBtn"></button>
            <button type="button" class="link-btn" id="clearBtn"></button>
          </div>
        </div>
        <div class="queue-list" id="queueList"></div>
      </section>
      <label class="same-folder" id="sameFolderRow" hidden>
        <input type="checkbox" id="besideSource">
        <span id="sameFolderText"></span>
      </label>
      <div class="footer">
        <div class="status-line">
          <p class="status" id="status" aria-live="polite"></p>
          <button type="button" class="link-btn reveal" id="revealBtn" hidden></button>
        </div>
        <button type="button" class="go" id="go" hidden></button>
      </div>
      <div class="corner-actions">
        <button type="button" class="corner-btn" id="formatsBtn"></button>
        <button type="button" class="corner-btn" id="updateBtn"></button>
      </div>
    </main>
  `;

  const app = container.querySelector<HTMLElement>('#app')!;
  const drop = container.querySelector<HTMLDivElement>('#drop')!;
  const dropText = container.querySelector<HTMLSpanElement>('.drop-text')!;
  const dropOr = container.querySelector<HTMLSpanElement>('.drop-or')!;
  const pickButton = container.querySelector<HTMLButtonElement>('#pick')!;
  const queue = container.querySelector<HTMLElement>('#queue')!;
  const queueList = container.querySelector<HTMLDivElement>('#queueList')!;
  const queueSummary = container.querySelector<HTMLSpanElement>('#queueSummary')!;
  const bulkTarget = container.querySelector<HTMLSelectElement>('#bulkTarget')!;
  const addButton = container.querySelector<HTMLButtonElement>('#addBtn')!;
  const clearButton = container.querySelector<HTMLButtonElement>('#clearBtn')!;
  const sameFolderRow = container.querySelector<HTMLLabelElement>('#sameFolderRow')!;
  const sameFolderText = container.querySelector<HTMLSpanElement>('#sameFolderText')!;
  const besideSource = container.querySelector<HTMLInputElement>('#besideSource')!;
  const statusEl = container.querySelector<HTMLParagraphElement>('#status')!;
  const revealButton = container.querySelector<HTMLButtonElement>('#revealBtn')!;
  const goButton = container.querySelector<HTMLButtonElement>('#go')!;
  const formatsButton = container.querySelector<HTMLButtonElement>('#formatsBtn')!;
  const updateButton = container.querySelector<HTMLButtonElement>('#updateBtn')!;

  besideSource.checked = saveBesideSource;

  const picker = createSettingsMenu({
    language,
    onChange: (next) => changeLanguage(next),
    video: {
      encoder: videoEncoder,
      gpu: gpuInfo,
      onChange: (next) => {
        if (next === videoEncoder) return;
        videoEncoder = next;
        storeValue(STORAGE_VIDEO_ENCODER, videoEncoder);
      },
    },
  });
  container.append(picker.element);

  function useGpuForConversions(): boolean {
    return videoEncoder === 'gpu' && gpuInfo?.available !== false;
  }

  function applyLanguageChoice(next: Language): void {
    if (next === language) return;
    language = next;
    messages = messagesFor(language);
    saveLanguage(language);
    picker.setLanguage(language);
    applyLanguage();
  }

  function changeLanguage(next: Language): void {
    if (next === language) return;
    applyLanguageChoice(next);
    void window.mini.setLanguage(language).catch(() => undefined);
  }

  function applyLanguage(): void {
    const t = messages;
    document.documentElement.lang = language;
    app.dataset.overLabel = t.dropOverlay;
    dropText.textContent = t.dropHere;
    dropOr.textContent = t.dropOr;
    pickButton.textContent = t.pickFiles;
    queue.setAttribute('aria-label', t.fileListLabel);
    bulkTarget.setAttribute('aria-label', t.bulkTargetLabel);
    addButton.textContent = t.add;
    clearButton.textContent = t.clear;
    sameFolderText.textContent = t.sameFolder;
    revealButton.textContent = t.showInExplorer;
    formatsButton.textContent = t.formatsButton;
    renderQueue();
  }

  function targetForFile(file: MiniFile): string {
    const options = outputOptionsFor(file.category, file.ext);
    const remembered = rememberedTargets[normalizeFormat(file.ext)];
    if (remembered && options.includes(remembered)) return remembered;
    return defaultTargetFor(file.category, file.ext);
  }

  function rememberTarget(file: MiniFile, target: string): void {
    const key = normalizeFormat(file.ext);
    if (rememberedTargets[key] === target) return;
    rememberedTargets = { ...rememberedTargets, [key]: target };
    storeValue(STORAGE_TARGETS, JSON.stringify(rememberedTargets));
  }

  function commonTargets(): string[] {
    if (items.length < 2) return [];
    let common: string[] | null = null;
    for (const item of items) {
      const options = outputOptionsFor(item.file.category, item.file.ext);
      common = common ? common.filter((target) => options.includes(target)) : [...options];
      if (common.length === 0) break;
    }
    return common ?? [];
  }

  function syncBulkSelect(): void {
    const options = items.length > 1 ? commonTargets() : [];
    const show = options.length > 0;
    bulkTarget.hidden = !show;
    bulkTarget.disabled = phase !== 'idle';
    if (!show) {
      if (bulkTarget.dataset.signature) {
        bulkTarget.innerHTML = '';
        delete bulkTarget.dataset.signature;
      }
      return;
    }
    const signature = `${language}|${options.join('|')}`;
    if (bulkTarget.dataset.signature !== signature) {
      bulkTarget.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = messages.bulkPlaceholder;
      bulkTarget.append(placeholder);
      for (const option of options) {
        const el = document.createElement('option');
        el.value = option;
        el.textContent = formatLabel(option);
        bulkTarget.append(el);
      }
      bulkTarget.dataset.signature = signature;
    }
    if (bulkTarget.value !== '') bulkTarget.value = '';
  }

  function syncRowStates(): void {
    const idle = phase === 'idle';
    queueList.querySelectorAll<HTMLElement>('.queue-item').forEach((row) => {
      const item = items.find((candidate) => candidate.key === row.dataset.key);
      if (!item) return;
      row.classList.toggle('is-active', item.state === 'active');
      row.classList.toggle('is-done', item.state === 'done');
      row.classList.toggle('is-error', item.state === 'error');
      row.title = localizeError(item.error, language) || item.file.name;
      const meta = row.querySelector<HTMLElement>('.item-meta');
      if (meta) meta.textContent = itemMetaText(item, messages, language);
      const select = row.querySelector<HTMLSelectElement>('.item-target');
      if (select) select.disabled = !idle;
      const remove = row.querySelector<HTMLButtonElement>('.item-remove');
      if (remove) remove.disabled = !idle;
    });
  }

  function renderChrome(): void {
    const t = messages;
    const hasItems = items.length > 0;
    app.classList.toggle('has-files', hasItems);
    drop.hidden = hasItems;
    queue.hidden = !hasItems;
    sameFolderRow.hidden = !hasItems;
    goButton.hidden = !hasItems;
    queueSummary.textContent = t.fileCount(items.length);
    const idle = phase === 'idle';
    addButton.disabled = !idle || items.length >= MAX_ITEMS;
    clearButton.disabled = !idle;
    pickButton.disabled = !idle;
    besideSource.disabled = !idle;
    if (phase === 'converting') {
      goButton.disabled = cancelling;
      goButton.textContent = cancelling ? t.cancelling : t.convert;
      goButton.classList.toggle('is-cancel', true);
      goButton.title = t.cancelTitle;
    } else if (phase === 'saving') {
      goButton.disabled = true;
      goButton.textContent = t.savingButton;
      goButton.classList.remove('is-cancel');
      goButton.title = '';
    } else if (phase === 'updating') {
      goButton.disabled = true;
      goButton.textContent = t.updatingButton;
      goButton.classList.remove('is-cancel');
      goButton.title = '';
    } else {
      goButton.disabled = !hasItems;
      goButton.textContent = items.length > 1 ? t.convertAll : t.convert;
      goButton.classList.remove('is-cancel');
      goButton.title = '';
    }
    statusEl.textContent = status ? status(t) : '';
    statusEl.dataset.kind = statusKind;
    revealButton.hidden = !revealPath || !idle;
    updateButton.disabled = !idle || updateBusy;
    if (phase === 'updating') {
      updateButton.textContent = t.updateRunningButton;
      updateButton.title = '';
    } else if (updateBusy) {
      updateButton.textContent = checkingManual ? t.checkingButton : t.updatesButton;
      updateButton.title = t.checkForUpdatesTitle;
    } else if (availableUpdate) {
      updateButton.textContent = `Update ${availableUpdate.version}`;
      updateButton.title = t.installUpdateTitle(availableUpdate.version);
    } else {
      updateButton.textContent = t.updatesButton;
      updateButton.title = t.searchUpdatesTitle;
    }
    syncBulkSelect();
    syncRowStates();
  }

  function setStatus(text: StatusText | null, kind: 'info' | 'error' | 'done' = 'info'): void {
    status = text;
    statusKind = kind;
    renderChrome();
  }

  function clearResult(): void {
    revealPath = '';
    status = null;
    statusKind = 'info';
    for (const item of items) {
      if (item.state !== 'active') {
        item.state = 'idle';
        item.error = undefined;
        item.outputSize = undefined;
        item.progress = undefined;
      }
    }
  }

  function renderQueue(): void {
    queueList.innerHTML = '';
    for (const item of items) {
      const t = messages;
      const row = document.createElement('div');
      row.className = 'queue-item';
      row.dataset.key = item.key;

      const textWrap = document.createElement('span');
      textWrap.className = 'item-text';

      const nameEl = document.createElement('span');
      nameEl.className = 'item-name';
      nameEl.textContent = item.file.name;
      nameEl.title = item.file.name;

      const metaEl = document.createElement('span');
      metaEl.className = 'item-meta';
      metaEl.textContent = itemMetaText(item, t, language);

      textWrap.append(nameEl, metaEl);

      const select = document.createElement('select');
      select.className = 'item-target';
      select.setAttribute('aria-label', t.targetFormatAria(item.file.name));
      for (const option of outputOptionsFor(item.file.category, item.file.ext)) {
        const el = document.createElement('option');
        el.value = option;
        el.textContent = formatLabel(option);
        if (option === item.target) el.selected = true;
        select.append(el);
      }
      select.addEventListener('change', () => {
        if (phase !== 'idle') return;
        item.target = normalizeFormat(select.value);
        rememberTarget(item.file, item.target);
        clearResult();
        renderChrome();
      });

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'item-remove';
      remove.textContent = '×';
      remove.title = t.remove;
      remove.setAttribute('aria-label', t.removeAria(item.file.name));
      remove.addEventListener('click', () => {
        if (phase !== 'idle') return;
        items = items.filter((candidate) => candidate.key !== item.key);
        clearResult();
        renderQueue();
        renderChrome();
      });

      row.append(textWrap, select, remove);
      queueList.append(row);
    }
    renderChrome();
  }

  function addFiles(files: MiniFile[], skipped = 0): void {
    const added: string[] = [];
    let duplicates = 0;
    let unsupported = skipped;
    let overflow = 0;
    for (const file of files) {
      const pathKey = file.path.toLowerCase();
      if (items.some((item) => item.file.path.toLowerCase() === pathKey)) {
        duplicates += 1;
        continue;
      }
      if (items.length >= MAX_ITEMS) {
        overflow += 1;
        continue;
      }
      items.push({
        key: createId(),
        file,
        target: targetForFile(file),
        state: 'idle',
      });
      added.push(file.name);
    }

    if (added.length > 0) {
      clearResult();
      renderQueue();
      if (unsupported > 0 || overflow > 0 || duplicates > 0) {
        const addedCount = added.length;
        setStatus(
          (t) => t.addedSummary(addedCount, unsupported, overflow, duplicates, MAX_ITEMS),
          'info',
        );
      } else if (files.length > 1) {
        const addedCount = added.length;
        setStatus((t) => t.filesAdded(addedCount), 'info');
      } else {
        setStatus(null);
      }
      return;
    }

    if (overflow > 0) {
      setStatus((t) => t.maxFilesError(MAX_ITEMS), 'error');
    } else if (duplicates > 0 && unsupported === 0) {
      setStatus((t) => t.filesAlreadyListed, 'info');
    } else if (unsupported > 0 && duplicates === 0) {
      setStatus((t) => t.noneFilesSupported, 'error');
    } else if (unsupported > 0 || duplicates > 0) {
      setStatus((t) => t.noFileAdded, 'info');
    }
  }

  async function pickFiles(): Promise<void> {
    if (phase !== 'idle') return;
    try {
      const picked = await window.mini.selectFiles();
      if (phase !== 'idle') return;
      if (picked.status === 'ok') addFiles(picked.files, picked.skipped);
      else if (picked.status === 'unsupported') {
        setStatus((t) => t.pickedFilesUnsupported, 'error');
      }
    } catch (error) {
      console.error(error);
      setStatus((t) => t.fileDialogFailed, 'error');
    }
  }

  async function acceptPaths(paths: string[]): Promise<void> {
    app.classList.remove('is-over');
    drop.classList.remove('is-over');
    if (phase !== 'idle') return;
    if (paths.length === 0) {
      setStatus((t) => t.droppedFileUnreadable, 'error');
      return;
    }
    const described = await window.mini.describePaths(paths).catch(() => []);
    if (phase !== 'idle') return;
    if (described.length === 0) {
      setStatus((t) => t.droppedFilesUnsupported, 'error');
      return;
    }
    addFiles(described, paths.length - described.length);
  }

  async function loadPendingFiles(): Promise<void> {
    if (phase !== 'idle') return;
    const paths = await window.mini.takePendingFiles().catch(() => []);
    if (phase !== 'idle' || paths.length === 0) return;
    await acceptPaths(paths);
  }

  function updateProgressStatus(): void {
    if (phase !== 'converting' || cancelRequested || totalCount === 0) return;
    let done = finishedCount;
    for (const task of activeTasks.values()) {
      done += Math.max(0, Math.min(100, task.percent)) / 100;
    }
    const overall = Math.min(100, Math.round((done / totalCount) * 100));
    setStatus((t) => t.converting(overall));
  }

  function requestCancel(): void {
    if (phase !== 'converting' || cancelRequested) return;
    cancelRequested = true;
    cancelling = true;
    setStatus((t) => t.cancelling);
    void window.mini.cancelConversion().catch((error) => console.error(error));
  }

  function finishCancel(): void {
    for (const item of items) {
      item.state = 'idle';
      item.error = undefined;
      item.outputSize = undefined;
      item.progress = undefined;
    }
    activeTasks.clear();
    phase = 'idle';
    cancelRequested = false;
    cancelling = false;
    setStatus((t) => t.canceled, 'info');
    renderChrome();
    void loadPendingFiles();
  }

  async function convertItem(
    index: number,
    outcomes: (ItemOutcome | undefined)[],
    useGpu: boolean,
  ): Promise<void> {
    const item = items[index];
    const jobId = createId();
    item.state = 'active';
    item.error = undefined;
    item.outputSize = undefined;
    item.progress = 0;
    activeTasks.set(jobId, { index, item, percent: 0 });
    syncRowStates();
    updateProgressStatus();
    try {
      const result = await window.mini.convertFile({
        id: jobId,
        path: item.file.path,
        name: item.file.name,
        category: item.file.category,
        inputFormat: item.file.ext,
        targetFormat: item.target,
        settings: { ...DEFAULT_SETTINGS, useGpu },
      });
      if (cancelRequested) return;
      if (result.ok && result.outputs && result.outputs.length > 0) {
        item.state = 'done';
        item.progress = undefined;
        item.outputSize = result.outputs.reduce((sum, output) => sum + (output.size ?? 0), 0);
        outcomes[index] = { ok: true, outputs: result.outputs };
      } else {
        const message = localizedError(result.error ?? messages.convertFailed, language);
        item.state = 'error';
        item.error = message;
        item.progress = undefined;
        outcomes[index] = { ok: false, message };
      }
    } catch (error) {
      if (cancelRequested) return;
      console.error(error);
      const message = localizedError(messages.convertError, language);
      item.state = 'error';
      item.error = message;
      item.progress = undefined;
      outcomes[index] = { ok: false, message };
    } finally {
      activeTasks.delete(jobId);
      finishedCount += 1;
      if (!cancelRequested) {
        syncRowStates();
        updateProgressStatus();
      }
    }
  }

  async function runConversions(): Promise<void> {
    if (items.length === 0 || phase !== 'idle') return;
    clearResult();
    phase = 'converting';
    cancelRequested = false;
    cancelling = false;
    activeTasks.clear();
    finishedCount = 0;
    totalCount = items.length;
    renderChrome();
    try {
      await window.mini.beginConversion();
    } catch (error) {
      console.error(error);
      phase = 'idle';
      totalCount = 0;
      setStatus((t) => t.conversionStartFailed, 'error');
      renderChrome();
      return;
    }
    if (cancelRequested) {
      finishCancel();
      return;
    }

    const total = items.length;
    const useGpu = useGpuForConversions();
    const outcomes: (ItemOutcome | undefined)[] = new Array(total);
    const fastIndexes: number[] = [];
    const pdfIndexes: number[] = [];
    const audioIndexes: number[] = [];
    const videoIndexes: number[] = [];
    items.forEach((item, index) => {
      if (isVideoJob(item)) videoIndexes.push(index);
      else if (item.file.category === 'audio') audioIndexes.push(index);
      else if (isPdfJob(item)) pdfIndexes.push(index);
      else fastIndexes.push(index);
    });

    const runLane = async (indexes: number[], limit: number): Promise<void> => {
      let cursor = 0;
      const workerCount = Math.min(limit, indexes.length);
      const workers: Promise<void>[] = [];
      for (let worker = 0; worker < workerCount; worker += 1) {
        workers.push(
          (async () => {
            while (!cancelRequested) {
              const position = cursor;
              cursor += 1;
              const next = indexes[position];
              if (next === undefined) return;
              await convertItem(next, outcomes, useGpu);
            }
          })(),
        );
      }
      await Promise.all(workers);
    };

    const fastLimit = fastJobLimit();
    const audioLimit = fastLimit >= 5 ? PARALLEL_AUDIO_JOBS : 1;
    await Promise.all([
      runLane(fastIndexes, fastLimit),
      runLane(pdfIndexes, pdfJobLimit()),
      runLane(audioIndexes, audioLimit),
      runLane(videoIndexes, 1),
    ]);
    activeTasks.clear();
    if (cancelRequested) {
      finishCancel();
      return;
    }

    const successes: { item: QueueItem; outputs: OutputFile[] }[] = [];
    const failures: { item: QueueItem; message: LocalizedError }[] = [];
    const notConverted = localizedError(messages.fileNotConverted, language);
    for (let index = 0; index < total; index += 1) {
      const item = items[index];
      const outcome = outcomes[index];
      if (!outcome) {
        failures.push({ item, message: notConverted });
      } else if (outcome.ok) {
        successes.push({ item, outputs: outcome.outputs });
      } else {
        failures.push({ item, message: outcome.message });
      }
    }

    if (successes.length === 0) {
      phase = 'idle';
      syncRowStates();
      let message: StatusText = (t) => t.noFileConverted;
      if (failures.length === 1) {
        const firstMessage = failures[0].message;
        message = () => localizeError(firstMessage, language);
      } else if (failures.length > 1) {
        const count = failures.length;
        const firstMessage = failures[0].message;
        message = (t) => t.filesFailed(count, localizeError(firstMessage, language));
      }
      setStatus(message, 'error');
      renderChrome();
      void loadPendingFiles();
      return;
    }

    phase = 'saving';
    syncRowStates();
    const beside = besideSource.checked && successes.every(({ item }) => directoryOf(item.file.path) !== '');
    const entries: SaveItem[] = [];
    for (const { item, outputs } of successes) {
      const directory = beside ? directoryOf(item.file.path) : undefined;
      for (const output of outputs) entries.push({ ...output, directory });
    }
    const autoSave = beside && entries.every((entry) => entry.directory);
    if (autoSave) setStatus((t) => t.savingStatus);
    else {
      setStatus((t) =>
        entries.length > 1 ? t.doneChooseFolder : t.doneChooseLocation,
      );
    }
    renderChrome();

    let message: StatusText = (t) => t.notSaved;
    let kind: 'info' | 'error' | 'done' = 'info';
    let savedPath = '';
    try {
      if (entries.length === 1) {
        const savedOne = await window.mini.saveOutput(entries[0], lastSaveDir || undefined);
        if (savedOne.saved) {
          savedPath = savedOne.path ?? '';
          if (failures.length > 0) {
            kind = 'error';
            message = (t) => t.savedOfMany(1, total);
          } else {
            kind = 'done';
            message = (t) => t.saved;
          }
        }
      } else {
        const savedMany = await window.mini.saveOutputs(entries, lastSaveDir || undefined);
        if (savedMany.saved) {
          const savedCount = savedMany.count ?? 0;
          const failedSave = savedMany.failed ?? 0;
          savedPath = savedMany.path ?? '';
          if (failedSave > 0) {
            kind = 'error';
            const entryCount = entries.length;
            message = (t) => `${t.savedOfMany(savedCount, entryCount)} ${t.notSavedCount(failedSave)}`;
          } else if (failures.length > 0) {
            kind = 'error';
            const successCount = successes.length;
            message = (t) => t.savedOfMany(successCount, total);
          } else {
            kind = 'done';
            message = (t) => t.filesSaved(savedCount);
          }
        }
      }
    } catch (saveError) {
      console.error(saveError);
      phase = 'idle';
      syncRowStates();
      setStatus((t) => t.saveFailedHint, 'error');
      renderChrome();
      void loadPendingFiles();
      return;
    }

    if (savedPath) {
      revealPath = savedPath;
      const folder = directoryOf(savedPath);
      if (folder) {
        lastSaveDir = folder;
        storeValue(STORAGE_LAST_DIR, folder);
      }
    }
    phase = 'idle';
    syncRowStates();
    setStatus(message, kind);
    renderChrome();
    void loadPendingFiles();
  }

  function applyTargetToAll(target: string): void {
    if (phase !== 'idle') return;
    let changed = false;
    for (const item of items) {
      if (item.target === target) continue;
      if (!outputOptionsFor(item.file.category, item.file.ext).includes(target)) continue;
      item.target = target;
      rememberTarget(item.file, target);
      changed = true;
    }
    if (!changed) {
      renderChrome();
      return;
    }
    clearResult();
    renderQueue();
  }

  async function checkForUpdates(manual: boolean): Promise<void> {
    if (updateBusy) return;
    updateBusy = true;
    checkingManual = manual;
    if (manual) setStatus((t) => t.searchingUpdates);
    renderChrome();
    try {
      const found = await check();
      if (found) {
        availableUpdate = found;
        if (phase === 'idle' && (manual || status === null)) {
          setStatus((t) => t.updateAvailable(found.version), 'info');
        }
      } else {
        availableUpdate = null;
        if (manual) setStatus((t) => t.upToDate, 'done');
      }
    } catch (error) {
      console.error(error);
      if (manual) setStatus((t) => t.updateCheckFailed, 'error');
    } finally {
      updateBusy = false;
      checkingManual = false;
      renderChrome();
    }
  }

  async function installUpdate(): Promise<void> {
    if (!availableUpdate || phase !== 'idle' || updateBusy) return;
    const update = availableUpdate;
    phase = 'updating';
    updateBusy = true;
    setStatus((t) => t.downloadingUpdate);
    let downloaded = 0;
    let contentLength = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          const length = event.data.contentLength ?? 0;
          contentLength = length;
          setStatus((t) => (length > 0 ? t.downloadingUpdatePercent(0) : t.downloadingUpdate));
        } else if (event.event === 'Progress') {
          downloaded += event.data.chunkLength;
          if (contentLength > 0) {
            const percent = Math.min(100, Math.round((downloaded / contentLength) * 100));
            setStatus((t) => t.downloadingUpdatePercent(percent));
          }
        } else if (event.event === 'Finished') {
          setStatus((t) => t.installingUpdate);
        }
      });
      setStatus((t) => t.installingUpdate);
      await relaunch();
    } catch (error) {
      console.error(error);
      phase = 'idle';
      updateBusy = false;
      setStatus((t) => t.updateFailed, 'error');
      renderChrome();
    }
  }

  formatsButton.addEventListener('click', () => {
    void window.mini.openFormats().catch((error) => {
      console.error(error);
      setStatus((t) => t.openFormatsFailed, 'error');
    });
  });

  updateButton.addEventListener('click', () => {
    if (phase !== 'idle' || updateBusy) return;
    if (availableUpdate) void installUpdate();
    else void checkForUpdates(true);
  });

  bulkTarget.addEventListener('change', () => {
    const target = normalizeFormat(bulkTarget.value);
    bulkTarget.value = '';
    if (!target || phase !== 'idle') return;
    applyTargetToAll(target);
  });

  pickButton.addEventListener('click', (event) => {
    event.stopPropagation();
    void pickFiles();
  });

  drop.addEventListener('click', () => {
    void pickFiles();
  });

  drop.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      void pickFiles();
    }
  });

  addButton.addEventListener('click', () => {
    void pickFiles();
  });

  clearButton.addEventListener('click', () => {
    if (phase !== 'idle') return;
    items = [];
    clearResult();
    renderQueue();
  });

  besideSource.addEventListener('change', () => {
    saveBesideSource = besideSource.checked;
    storeValue(STORAGE_BESIDE, saveBesideSource ? '1' : '0');
  });

  revealButton.addEventListener('click', () => {
    if (!revealPath) return;
    void window.mini.revealInExplorer(revealPath).catch((error) => {
      console.error(error);
      setStatus((t) => t.revealFailed, 'error');
    });
  });

  goButton.addEventListener('click', () => {
    if (phase === 'converting') {
      requestCancel();
      return;
    }
    if (phase !== 'idle') return;
    void runConversions();
  });

  void onLanguageChange((value) => applyLanguageChoice(normalizeLanguage(value))).catch(() => undefined);

  void onFileDrop({
    onEnter: () => {
      if (phase === 'idle') {
        app.classList.add('is-over');
        drop.classList.add('is-over');
      }
    },
    onLeave: () => {
      app.classList.remove('is-over');
      drop.classList.remove('is-over');
    },
    onDrop: (paths) => {
      app.classList.remove('is-over');
      drop.classList.remove('is-over');
      void acceptPaths(paths);
    },
  }).catch(() => undefined);

  window.mini.onProgress((event) => {
    if (phase !== 'converting' || cancelRequested) return;
    const task = activeTasks.get(event.id);
    if (!task) return;
    const percent = Math.max(task.percent, Math.min(100, Math.max(0, event.progress)));
    if (percent === task.percent && task.item.progress === percent) return;
    task.percent = percent;
    task.item.progress = percent;
    syncRowStates();
    updateProgressStatus();
  });

  void window.mini.setLanguage(language).catch(() => undefined);
  void window.mini
    .videoGpuInfo()
    .then((info) => {
      gpuInfo = info;
      picker.setVideoState(videoEncoder, gpuInfo);
    })
    .catch(() => undefined);
  applyLanguage();
  window.setTimeout(() => {
    void checkForUpdates(false);
  }, UPDATE_CHECK_DELAY_MS);
  void onOpenFiles(() => {
    void loadPendingFiles();
  })
    .then(() => {
      void loadPendingFiles();
    })
    .catch(() => {
      void loadPendingFiles();
    });
}

if (window.location.hash === '#formate' || window.__miniFormatsWindow) {
  renderFormatsPage(root);
} else {
  renderConverter(root);
}
