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
import type { MiniFile, OutputFile, SaveItem } from '../../shared/types';
import { onFileDrop, onOpenFiles } from './api';
import { renderFormatsPage } from './formats-page';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

const STORAGE_LAST_DIR = 'mini.lastSaveDir';
const STORAGE_BESIDE = 'mini.saveBesideSource';
const STORAGE_TARGETS = 'mini.targetFormats';
const MAX_ITEMS = 200;
const PARALLEL_JOBS = 3;
const UPDATE_CHECK_DELAY_MS = 2500;

type Phase = 'idle' | 'converting' | 'saving' | 'updating';
type ItemState = 'idle' | 'active' | 'done' | 'error';
type AvailableUpdate = NonNullable<Awaited<ReturnType<typeof check>>>;
type ItemOutcome = { ok: true; outputs: OutputFile[] } | { ok: false; message: string };

interface QueueItem {
  key: string;
  file: MiniFile;
  target: string;
  state: ItemState;
  error?: string;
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

function formatBytes(bytes: number): string {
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
  const formatted = value.toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${formatted} ${units[unit]}`;
}

function isMediaJob(item: QueueItem): boolean {
  if (item.file.category === 'audio' || item.file.category === 'video') return true;
  return (
    item.file.category === 'visual' &&
    item.file.ext === 'gif' &&
    (VIDEO_OUTPUTS as readonly string[]).includes(item.target)
  );
}

function itemMetaText(item: QueueItem): string {
  const input = formatBytes(item.file.size);
  if (item.state === 'active') {
    return item.progress !== undefined
      ? `${input} · ${Math.round(item.progress)} %`
      : `${input} · läuft`;
  }
  if (item.state === 'done' && item.outputSize !== undefined) {
    return `${input} → ${formatBytes(item.outputSize)}`;
  }
  if (item.state === 'error') return `${input} · Fehler`;
  return input;
}

function renderConverter(container: HTMLElement): void {
  let items: QueueItem[] = [];
  let phase: Phase = 'idle';
  let cancelRequested = false;
  let cancelling = false;
  let status = '';
  let statusKind: 'info' | 'error' | 'done' = 'info';
  let revealPath = '';
  let lastSaveDir = loadStored(STORAGE_LAST_DIR);
  let saveBesideSource = loadStored(STORAGE_BESIDE) === '1';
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
        <span class="drop-text">Dateien hierher ziehen</span>
        <span class="drop-or">oder</span>
        <button type="button" class="pick" id="pick">Dateien auswählen</button>
      </div>
      <section class="queue" id="queue" hidden aria-label="Dateiliste">
        <div class="queue-head">
          <span id="queueSummary"></span>
          <select class="bulk-target" id="bulkTarget" aria-label="Alle auf ein Zielformat setzen" hidden></select>
          <div class="queue-actions">
            <button type="button" class="link-btn" id="addBtn">Hinzufügen</button>
            <button type="button" class="link-btn" id="clearBtn">Leeren</button>
          </div>
        </div>
        <div class="queue-list" id="queueList"></div>
      </section>
      <label class="same-folder" id="sameFolderRow" hidden>
        <input type="checkbox" id="besideSource">
        <span>Im gleichen Ordner wie Original speichern</span>
      </label>
      <div class="footer">
        <div class="status-line">
          <p class="status" id="status" aria-live="polite"></p>
          <button type="button" class="link-btn reveal" id="revealBtn" hidden>Im Explorer zeigen</button>
        </div>
        <button type="button" class="go" id="go" hidden>Umwandeln</button>
      </div>
      <div class="corner-actions">
        <button type="button" class="corner-btn" id="formatsBtn">Formate</button>
        <button type="button" class="corner-btn" id="updateBtn">Updates</button>
      </div>
    </main>
  `;

  const app = container.querySelector<HTMLElement>('#app')!;
  const drop = container.querySelector<HTMLDivElement>('#drop')!;
  const pickButton = container.querySelector<HTMLButtonElement>('#pick')!;
  const queue = container.querySelector<HTMLElement>('#queue')!;
  const queueList = container.querySelector<HTMLDivElement>('#queueList')!;
  const queueSummary = container.querySelector<HTMLSpanElement>('#queueSummary')!;
  const bulkTarget = container.querySelector<HTMLSelectElement>('#bulkTarget')!;
  const addButton = container.querySelector<HTMLButtonElement>('#addBtn')!;
  const clearButton = container.querySelector<HTMLButtonElement>('#clearBtn')!;
  const sameFolderRow = container.querySelector<HTMLLabelElement>('#sameFolderRow')!;
  const besideSource = container.querySelector<HTMLInputElement>('#besideSource')!;
  const statusEl = container.querySelector<HTMLParagraphElement>('#status')!;
  const revealButton = container.querySelector<HTMLButtonElement>('#revealBtn')!;
  const goButton = container.querySelector<HTMLButtonElement>('#go')!;
  const formatsButton = container.querySelector<HTMLButtonElement>('#formatsBtn')!;
  const updateButton = container.querySelector<HTMLButtonElement>('#updateBtn')!;

  besideSource.checked = saveBesideSource;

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
    const signature = options.join('|');
    if (bulkTarget.dataset.signature !== signature) {
      bulkTarget.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'Alle auf …';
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
      row.title = item.error ?? item.file.name;
      const meta = row.querySelector<HTMLElement>('.item-meta');
      if (meta) meta.textContent = itemMetaText(item);
      const select = row.querySelector<HTMLSelectElement>('.item-target');
      if (select) select.disabled = !idle;
      const remove = row.querySelector<HTMLButtonElement>('.item-remove');
      if (remove) remove.disabled = !idle;
    });
  }

  function renderChrome(): void {
    const hasItems = items.length > 0;
    app.classList.toggle('has-files', hasItems);
    drop.hidden = hasItems;
    queue.hidden = !hasItems;
    sameFolderRow.hidden = !hasItems;
    goButton.hidden = !hasItems;
    queueSummary.textContent = `${items.length} ${items.length === 1 ? 'Datei' : 'Dateien'}`;
    const idle = phase === 'idle';
    addButton.disabled = !idle || items.length >= MAX_ITEMS;
    clearButton.disabled = !idle;
    pickButton.disabled = !idle;
    besideSource.disabled = !idle;
    if (phase === 'converting') {
      goButton.disabled = cancelling;
      goButton.textContent = cancelling ? 'Wird abgebrochen…' : 'Abbrechen';
      goButton.classList.add('is-cancel');
      goButton.title = 'Laufende Umwandlung abbrechen';
    } else if (phase === 'saving') {
      goButton.disabled = true;
      goButton.textContent = 'Speichern…';
      goButton.classList.remove('is-cancel');
      goButton.title = '';
    } else if (phase === 'updating') {
      goButton.disabled = true;
      goButton.textContent = 'Wird aktualisiert…';
      goButton.classList.remove('is-cancel');
      goButton.title = '';
    } else {
      goButton.disabled = !hasItems;
      goButton.textContent = items.length > 1 ? 'Alle umwandeln' : 'Umwandeln';
      goButton.classList.remove('is-cancel');
      goButton.title = '';
    }
    statusEl.textContent = status;
    statusEl.dataset.kind = statusKind;
    revealButton.hidden = !revealPath || !idle;
    updateButton.disabled = !idle || updateBusy;
    if (phase === 'updating') {
      updateButton.textContent = 'Update läuft…';
      updateButton.title = '';
    } else if (updateBusy) {
      updateButton.textContent = checkingManual ? 'Prüfe…' : 'Updates';
      updateButton.title = 'Suche nach Updates';
    } else if (availableUpdate) {
      updateButton.textContent = `Update ${availableUpdate.version}`;
      updateButton.title = `Update auf ${availableUpdate.version} installieren`;
    } else {
      updateButton.textContent = 'Updates';
      updateButton.title = 'Nach Updates suchen';
    }
    syncBulkSelect();
    syncRowStates();
  }

  function setStatus(text: string, kind: 'info' | 'error' | 'done' = 'info'): void {
    status = text;
    statusKind = kind;
    renderChrome();
  }

  function clearResult(): void {
    revealPath = '';
    status = '';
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
      metaEl.textContent = itemMetaText(item);

      textWrap.append(nameEl, metaEl);

      const select = document.createElement('select');
      select.className = 'item-target';
      select.setAttribute('aria-label', `Zielformat für ${item.file.name}`);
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
      remove.title = 'Entfernen';
      remove.setAttribute('aria-label', `${item.file.name} entfernen`);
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

    const notes: string[] = [];
    if (unsupported > 0) notes.push(`${unsupported} nicht unterstützt`);
    if (overflow > 0) {
      notes.push(`${overflow} nicht hinzugefügt (höchstens ${MAX_ITEMS} Dateien)`);
    }
    if (duplicates > 0) notes.push(`${duplicates} bereits in der Liste`);

    if (added.length > 0) {
      clearResult();
      renderQueue();
      if (notes.length > 0) {
        setStatus(`${added.length} hinzugefügt, ${notes.join(', ')}.`, 'info');
      } else if (files.length > 1) {
        setStatus(`${added.length} Dateien hinzugefügt.`, 'info');
      } else {
        setStatus('');
      }
      return;
    }

    if (overflow > 0) {
      setStatus(`Es können höchstens ${MAX_ITEMS} Dateien in der Liste sein.`, 'error');
    } else if (duplicates > 0 && unsupported === 0) {
      setStatus('Diese Dateien sind bereits in der Liste.', 'info');
    } else if (unsupported > 0 && duplicates === 0) {
      setStatus('Keine der Dateien wird unterstützt.', 'error');
    } else if (unsupported > 0 || duplicates > 0) {
      setStatus('Keine Datei wurde hinzugefügt.', 'info');
    }
  }

  async function pickFiles(): Promise<void> {
    if (phase !== 'idle') return;
    try {
      const picked = await window.mini.selectFiles();
      if (phase !== 'idle') return;
      if (picked.status === 'ok') addFiles(picked.files, picked.skipped);
      else if (picked.status === 'unsupported') setStatus('Diese Dateien werden nicht unterstützt.', 'error');
    } catch (error) {
      console.error(error);
      setStatus('Der Dateidialog konnte nicht geöffnet werden.', 'error');
    }
  }

  async function acceptPaths(paths: string[]): Promise<void> {
    app.classList.remove('is-over');
    drop.classList.remove('is-over');
    if (phase !== 'idle') return;
    if (paths.length === 0) {
      setStatus('Die abgelegte Datei konnte nicht gelesen werden.', 'error');
      return;
    }
    const described = await window.mini.describePaths(paths).catch(() => []);
    if (phase !== 'idle') return;
    if (described.length === 0) {
      setStatus('Keine der abgelegten Dateien wird unterstützt.', 'error');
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
    setStatus(`Wird umgewandelt… ${overall} %`);
  }

  function requestCancel(): void {
    if (phase !== 'converting' || cancelRequested) return;
    cancelRequested = true;
    cancelling = true;
    setStatus('Wird abgebrochen…');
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
    setStatus('Abgebrochen.', 'info');
    renderChrome();
    void loadPendingFiles();
  }

  async function convertItem(index: number, outcomes: (ItemOutcome | undefined)[]): Promise<void> {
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
        settings: DEFAULT_SETTINGS,
      });
      if (cancelRequested) return;
      if (result.ok && result.outputs && result.outputs.length > 0) {
        item.state = 'done';
        item.progress = undefined;
        item.outputSize = result.outputs.reduce((sum, output) => sum + (output.size ?? 0), 0);
        outcomes[index] = { ok: true, outputs: result.outputs };
      } else {
        const message = result.error ?? 'Die Datei konnte nicht umgewandelt werden.';
        item.state = 'error';
        item.error = message;
        item.progress = undefined;
        outcomes[index] = { ok: false, message };
      }
    } catch (error) {
      if (cancelRequested) return;
      console.error(error);
      const message = 'Beim Umwandeln ist ein Fehler aufgetreten.';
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
      setStatus('Die Umwandlung konnte nicht gestartet werden.', 'error');
      renderChrome();
      return;
    }
    if (cancelRequested) {
      finishCancel();
      return;
    }

    const total = items.length;
    const outcomes: (ItemOutcome | undefined)[] = new Array(total);
    const fastIndexes: number[] = [];
    const mediaIndexes: number[] = [];
    items.forEach((item, index) => {
      if (isMediaJob(item)) mediaIndexes.push(index);
      else fastIndexes.push(index);
    });

    const runFastLane = async (): Promise<void> => {
      let cursor = 0;
      const workerCount = Math.min(PARALLEL_JOBS, fastIndexes.length);
      const workers: Promise<void>[] = [];
      for (let worker = 0; worker < workerCount; worker += 1) {
        workers.push(
          (async () => {
            while (!cancelRequested) {
              const position = cursor;
              cursor += 1;
              const next = fastIndexes[position];
              if (next === undefined) return;
              await convertItem(next, outcomes);
            }
          })(),
        );
      }
      await Promise.all(workers);
    };

    const runMediaLane = async (): Promise<void> => {
      for (const index of mediaIndexes) {
        if (cancelRequested) break;
        await convertItem(index, outcomes);
      }
    };

    await Promise.all([runFastLane(), runMediaLane()]);
    activeTasks.clear();
    if (cancelRequested) {
      finishCancel();
      return;
    }

    const successes: { item: QueueItem; outputs: OutputFile[] }[] = [];
    const failures: { item: QueueItem; message: string }[] = [];
    for (let index = 0; index < total; index += 1) {
      const item = items[index];
      const outcome = outcomes[index];
      if (!outcome) {
        failures.push({ item, message: 'Die Datei wurde nicht umgewandelt.' });
      } else if (outcome.ok) {
        successes.push({ item, outputs: outcome.outputs });
      } else {
        failures.push({ item, message: outcome.message });
      }
    }

    if (successes.length === 0) {
      phase = 'idle';
      syncRowStates();
      let message = 'Keine Datei konnte umgewandelt werden.';
      if (failures.length === 1) message = failures[0].message;
      else if (failures.length > 1) message = `${failures.length} Dateien fehlgeschlagen. ${failures[0].message}`;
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
    if (autoSave) setStatus('Wird gespeichert…');
    else setStatus(entries.length > 1 ? 'Fertig. Zielordner wählen…' : 'Fertig. Speicherort wählen…');
    renderChrome();

    let message = 'Nicht gespeichert.';
    let kind: 'info' | 'error' | 'done' = 'info';
    let savedPath = '';
    try {
      if (entries.length === 1) {
        const savedOne = await window.mini.saveOutput(entries[0], lastSaveDir || undefined);
        if (savedOne.saved) {
          savedPath = savedOne.path ?? '';
          if (failures.length > 0) {
            kind = 'error';
            message = `1 von ${total} Dateien gespeichert.`;
          } else {
            kind = 'done';
            message = 'Gespeichert.';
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
            message = `${savedCount} von ${entries.length} Dateien gespeichert. ${failedSave} nicht gespeichert.`;
          } else if (failures.length > 0) {
            kind = 'error';
            message = `${successes.length} von ${total} Dateien gespeichert.`;
          } else {
            kind = 'done';
            message = `${savedCount} Dateien gespeichert.`;
          }
        }
      }
    } catch (saveError) {
      console.error(saveError);
      phase = 'idle';
      syncRowStates();
      setStatus('Speichern fehlgeschlagen. Prüfe, ob der Zielort beschreibbar ist.', 'error');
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
    if (manual) setStatus('Suche nach Updates…');
    renderChrome();
    try {
      const found = await check();
      if (found) {
        availableUpdate = found;
        if (phase === 'idle' && (manual || status === '')) {
          setStatus(`Update ${found.version} verfügbar.`, 'info');
        }
      } else {
        availableUpdate = null;
        if (manual) setStatus('Mini Converter ist aktuell.', 'done');
      }
    } catch (error) {
      console.error(error);
      if (manual) setStatus('Updateprüfung nicht möglich. Prüfe die Internetverbindung.', 'error');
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
    setStatus('Update wird geladen…');
    let downloaded = 0;
    let contentLength = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          contentLength = event.data.contentLength ?? 0;
          setStatus(contentLength > 0 ? 'Update wird geladen… 0 %' : 'Update wird geladen…');
        } else if (event.event === 'Progress') {
          downloaded += event.data.chunkLength;
          if (contentLength > 0) {
            const percent = Math.min(100, Math.round((downloaded / contentLength) * 100));
            setStatus(`Update wird geladen… ${percent} %`);
          }
        } else if (event.event === 'Finished') {
          setStatus('Update wird installiert…');
        }
      });
      setStatus('Update wird installiert…');
      await relaunch();
    } catch (error) {
      console.error(error);
      phase = 'idle';
      updateBusy = false;
      setStatus('Update fehlgeschlagen. Bitte später erneut versuchen.', 'error');
      renderChrome();
    }
  }

  formatsButton.addEventListener('click', () => {
    void window.mini.openFormats().catch((error) => {
      console.error(error);
      setStatus('Das Formate-Fenster konnte nicht geöffnet werden.', 'error');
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
      setStatus('Der Ordner konnte nicht im Explorer geöffnet werden.', 'error');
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

  renderQueue();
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
