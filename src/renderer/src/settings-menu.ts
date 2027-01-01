import type { VideoGpuInfo } from '../../shared/types';
import {
  messagesFor,
  normalizeLanguage,
  type Language,
} from './i18n';

export type VideoEncoderChoice = 'gpu' | 'cpu';

export interface VideoSettingsOptions {
  encoder: VideoEncoderChoice;
  gpu: VideoGpuInfo | null;
  onChange: (encoder: VideoEncoderChoice) => void;
}

export interface SettingsMenuOptions {
  language: Language;
  onChange: (language: Language) => void;
  video?: VideoSettingsOptions;
}

export interface SettingsMenu {
  element: HTMLElement;
  setLanguage: (language: Language) => void;
  setVideoState: (encoder: VideoEncoderChoice, gpu: VideoGpuInfo | null) => void;
}

function normalizeVideoEncoder(value: string | null | undefined): VideoEncoderChoice {
  return value === 'cpu' ? 'cpu' : 'gpu';
}

const GEAR_ICON = `
  <svg class="gear-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
`;

export function createSettingsMenu(options: SettingsMenuOptions): SettingsMenu {
  let currentLanguage = normalizeLanguage(options.language);
  let currentEncoder: VideoEncoderChoice = normalizeVideoEncoder(options.video?.encoder);
  let currentGpu: VideoGpuInfo | null = options.video?.gpu ?? null;
  let open = false;

  const wrapper = document.createElement('div');
  wrapper.className = 'settings-picker';
  wrapper.innerHTML = `
    <button type="button" class="corner-btn gear-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="settingsMenu">
      ${GEAR_ICON}
    </button>
    <div class="settings-menu" id="settingsMenu" role="menu" hidden>
      <div class="menu-section" role="group" aria-labelledby="languageHeading">
        <span class="menu-heading" id="languageHeading" data-role="language-heading"></span>
        <button type="button" class="menu-option language-option" role="menuitemradio" data-language="de" aria-checked="false">
          <span>Deutsch</span>
          <span class="menu-check" aria-hidden="true">✓</span>
        </button>
        <button type="button" class="menu-option language-option" role="menuitemradio" data-language="en" aria-checked="false">
          <span>English</span>
          <span class="menu-check" aria-hidden="true">✓</span>
        </button>
      </div>
      <div class="menu-divider" data-role="divider" hidden></div>
      <div class="menu-section" data-role="video-section" role="group" aria-labelledby="videoHeading" hidden>
        <span class="menu-heading" id="videoHeading" data-role="video-heading"></span>
        <button type="button" class="menu-option encoder-option" role="menuitemradio" data-encoder="gpu" aria-checked="false">
          <span class="menu-option-text">
            <span data-role="gpu-label"></span>
            <span class="menu-option-hint" data-role="gpu-hint"></span>
          </span>
          <span class="menu-check" aria-hidden="true">✓</span>
        </button>
        <button type="button" class="menu-option encoder-option" role="menuitemradio" data-encoder="cpu" aria-checked="false">
          <span class="menu-option-text">
            <span data-role="cpu-label"></span>
            <span class="menu-option-hint" data-role="cpu-hint"></span>
          </span>
          <span class="menu-check" aria-hidden="true">✓</span>
        </button>
        <span class="menu-note" data-role="gpu-note" hidden></span>
        <span class="menu-note" data-role="gpu-scope" hidden></span>
      </div>
    </div>
  `;

  const button = wrapper.querySelector<HTMLButtonElement>('.gear-btn')!;
  const menu = wrapper.querySelector<HTMLDivElement>('.settings-menu')!;
  const languageHeading = wrapper.querySelector<HTMLSpanElement>('[data-role="language-heading"]')!;
  const videoSection = wrapper.querySelector<HTMLDivElement>('[data-role="video-section"]')!;
  const divider = wrapper.querySelector<HTMLDivElement>('[data-role="divider"]')!;
  const videoHeading = wrapper.querySelector<HTMLSpanElement>('[data-role="video-heading"]')!;
  const gpuLabel = wrapper.querySelector<HTMLSpanElement>('[data-role="gpu-label"]')!;
  const gpuHint = wrapper.querySelector<HTMLSpanElement>('[data-role="gpu-hint"]')!;
  const cpuLabel = wrapper.querySelector<HTMLSpanElement>('[data-role="cpu-label"]')!;
  const cpuHint = wrapper.querySelector<HTMLSpanElement>('[data-role="cpu-hint"]')!;
  const gpuNote = wrapper.querySelector<HTMLSpanElement>('[data-role="gpu-note"]')!;
  const gpuScope = wrapper.querySelector<HTMLSpanElement>('[data-role="gpu-scope"]')!;
  const languageItems = Array.from(menu.querySelectorAll<HTMLButtonElement>('.language-option'));
  const encoderItems = Array.from(menu.querySelectorAll<HTMLButtonElement>('.encoder-option'));
  const allItems = Array.from(menu.querySelectorAll<HTMLButtonElement>('.menu-option'));

  if (options.video) {
    videoSection.hidden = false;
    divider.hidden = false;
  }

  function sync(): void {
    const text = messagesFor(currentLanguage);
    button.setAttribute('aria-label', text.settingsTitle);
    button.title = text.settingsTitle;
    menu.setAttribute('aria-label', text.settingsMenuLabel);
    languageHeading.textContent = text.languageHeading;
    for (const item of languageItems) {
      const selected = normalizeLanguage(item.dataset.language) === currentLanguage;
      item.setAttribute('aria-checked', selected ? 'true' : 'false');
      item.tabIndex = selected ? 0 : -1;
    }
    if (!options.video) return;

    videoHeading.textContent = text.videoEncodingHeading;
    const gpuAvailable = currentGpu?.available !== false;
    const effectiveEncoder: VideoEncoderChoice =
      currentEncoder === 'gpu' && gpuAvailable ? 'gpu' : 'cpu';
    gpuLabel.textContent = text.videoEncoderGpu;
    gpuHint.textContent = gpuAvailable
      ? text.videoEncoderGpuHint
      : text.videoEncoderUnavailable;
    cpuLabel.textContent = text.videoEncoderCpu;
    cpuHint.textContent = text.videoEncoderCpuHint;
    for (const item of encoderItems) {
      const choice = normalizeVideoEncoder(item.dataset.encoder);
      const selected = choice === effectiveEncoder;
      const disabled = choice === 'gpu' && !gpuAvailable;
      item.setAttribute('aria-checked', selected ? 'true' : 'false');
      item.disabled = disabled;
      item.tabIndex = selected && !disabled ? 0 : -1;
    }
    let note = '';
    if (currentGpu) {
      note = currentGpu.available
        ? text.videoEncoderGpuAvailable(currentGpu.name ?? 'GPU')
        : text.videoEncoderGpuUnavailable;
    }
    gpuNote.textContent = note;
    gpuNote.hidden = note === '';
    const scope = gpuAvailable ? text.videoEncoderGpuScope : '';
    gpuScope.textContent = scope;
    gpuScope.hidden = scope === '';
  }

  function enabledItems(): HTMLButtonElement[] {
    return allItems.filter((item) => !item.disabled);
  }

  function setOpen(next: boolean, focusSelected = false): void {
    open = next;
    menu.hidden = !open;
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && focusSelected) {
      const enabled = enabledItems();
      const selected =
        enabled.find((item) => item.getAttribute('aria-checked') === 'true') ?? enabled[0];
      selected?.focus();
    }
  }

  function closeAndFocusButton(): void {
    setOpen(false);
    button.focus();
  }

  button.addEventListener('click', (event) => {
    event.stopPropagation();
    setOpen(!open, !open);
  });

  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true, true);
    }
  });

  wrapper.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeAndFocusButton();
    }
  });

  menu.addEventListener('keydown', (event) => {
    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }
    event.preventDefault();
    const enabled = enabledItems();
    if (enabled.length === 0) return;
    const index = enabled.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = index < 0 ? 0 : index;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = enabled.length - 1;
    else if (event.key === 'ArrowDown') nextIndex = (index + 1 + enabled.length) % enabled.length;
    else nextIndex = (index - 1 + enabled.length) % enabled.length;
    enabled[nextIndex]?.focus();
  });

  for (const item of languageItems) {
    item.addEventListener('click', () => {
      const next = normalizeLanguage(item.dataset.language);
      const changed = next !== currentLanguage;
      currentLanguage = next;
      sync();
      setOpen(false);
      if (changed) options.onChange(next);
      button.focus();
    });
  }

  for (const item of encoderItems) {
    item.addEventListener('click', () => {
      if (!options.video || item.disabled) return;
      const next = normalizeVideoEncoder(item.dataset.encoder);
      const changed = next !== currentEncoder;
      currentEncoder = next;
      sync();
      setOpen(false);
      if (changed) options.video.onChange(next);
      button.focus();
    });
  }

  wrapper.addEventListener('focusout', (event) => {
    const next = event.relatedTarget as Node | null;
    if (open && next && !wrapper.contains(next)) setOpen(false);
  });

  document.addEventListener('pointerdown', (event) => {
    if (open && !wrapper.contains(event.target as Node)) setOpen(false);
  });

  sync();

  return {
    element: wrapper,
    setLanguage: (language: Language) => {
      currentLanguage = normalizeLanguage(language);
      sync();
    },
    setVideoState: (encoder: VideoEncoderChoice, gpu: VideoGpuInfo | null) => {
      currentEncoder = normalizeVideoEncoder(encoder);
      currentGpu = gpu;
      sync();
    },
  };
}
