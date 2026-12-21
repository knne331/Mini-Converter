import {
  AUDIO_INPUTS,
  AUDIO_OUTPUTS,
  DATA_INPUTS,
  DATA_OUTPUTS,
  FORMAT_ALIASES,
  IMAGE_OUTPUTS,
  SUBTITLE_INPUTS,
  SUBTITLE_OUTPUTS,
  TEXT_INPUTS,
  TEXT_OUTPUTS,
  VIDEO_INPUTS,
  VIDEO_OUTPUTS,
  VISUAL_INPUTS,
  formatLabel,
  normalizeFormat,
} from '../../shared/formats';
import type { CategoryId } from '../../shared/types';
import { onLanguageChange } from './api';
import {
  loadLanguage,
  messagesFor,
  normalizeLanguage,
  saveLanguage,
  type Language,
} from './i18n';
import { createLanguagePicker } from './language-picker';

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderFormatsPage(container: HTMLElement): void {
  document.body.classList.add('is-formats');
  let language: Language = loadLanguage();

  function applyLanguageChoice(next: Language): void {
    if (next === language) return;
    language = next;
    saveLanguage(language);
    render();
  }

  const picker = createLanguagePicker({
    language,
    onChange: (next) => {
      if (next === language) return;
      applyLanguageChoice(next);
      void window.mini.setLanguage(language).catch(() => undefined);
    },
  });

  function render(): void {
    const t = messagesFor(language);
    document.documentElement.lang = language;
    document.title = t.supportedFormatsTitle;

    const sections: {
      id: CategoryId;
      accent: string;
      inputs: readonly string[];
      outputs: readonly string[];
    }[] = [
      {
        id: 'visual',
        accent: '#8ee6a8',
        inputs: VISUAL_INPUTS,
        outputs: IMAGE_OUTPUTS,
      },
      {
        id: 'audio',
        accent: '#8bb8ff',
        inputs: AUDIO_INPUTS,
        outputs: AUDIO_OUTPUTS,
      },
      {
        id: 'video',
        accent: '#ffbe7a',
        inputs: VIDEO_INPUTS,
        outputs: VIDEO_OUTPUTS,
      },
      {
        id: 'text',
        accent: '#d7b5ff',
        inputs: TEXT_INPUTS,
        outputs: TEXT_OUTPUTS,
      },
      {
        id: 'subtitle',
        accent: '#ffa3d1',
        inputs: SUBTITLE_INPUTS,
        outputs: SUBTITLE_OUTPUTS,
      },
      {
        id: 'data',
        accent: '#7fdbe0',
        inputs: DATA_INPUTS,
        outputs: DATA_OUTPUTS,
      },
    ];

    const aliasesByFormat = new Map<string, string[]>();
    for (const [alias, canonical] of Object.entries(FORMAT_ALIASES)) {
      const list = aliasesByFormat.get(canonical) ?? [];
      list.push(alias);
      aliasesByFormat.set(canonical, list);
    }

    const aliasesFor = (list: readonly string[]): string[] => {
      const seen = new Set<string>();
      for (const format of list) {
        for (const alias of aliasesByFormat.get(normalizeFormat(format)) ?? []) {
          seen.add(alias.toUpperCase());
        }
      }
      return [...seen];
    };

    const chips = (list: readonly string[]) =>
      list.map((format) => `<span class="chip">${escapeHtml(formatLabel(format))}</span>`).join('');

    const totalInputs = sections.reduce((sum, section) => sum + section.inputs.length, 0);
    const totalOutputs = sections.reduce((sum, section) => sum + section.outputs.length, 0);

    container.innerHTML = `
      <main class="formats-page">
        <header class="formats-head">
          <h1>${escapeHtml(t.supportedFormatsTitle)}</h1>
          <p class="formats-lead">${escapeHtml(t.formatsLead(totalInputs, sections.length, totalOutputs))}</p>
        </header>
        ${sections
          .map((section) => {
            const title = t.categoryLabels[section.id];
            const note = t.formatNotes[section.id];
            const aliases = aliasesFor(section.inputs);
            return `
          <section class="format-group" style="--accent: ${section.accent}">
            <header class="group-head">
              <span class="group-dot" aria-hidden="true"></span>
              <h2>${escapeHtml(title)}</h2>
              <span class="group-meta">${escapeHtml(t.formatGroupMeta(section.inputs.length, section.outputs.length))}</span>
            </header>
            <div class="format-block">
              <span class="format-label">${escapeHtml(t.openLabel)}</span>
              <div class="chips">${chips(section.inputs)}</div>
              ${aliases.length > 0 ? `<p class="format-aliases"><span>${escapeHtml(t.aliasesLabel)}</span> ${aliases.map(escapeHtml).join(' · ')}</p>` : ''}
            </div>
            <div class="format-block">
              <span class="format-label">${escapeHtml(t.saveLabel)}</span>
              <div class="chips">${chips(section.outputs)}</div>
            </div>
            <p class="format-note">${escapeHtml(note)}</p>
          </section>`;
          })
          .join('')}
      </main>`;
    picker.setLanguage(language);
    container.append(picker.element);
  }

  void onLanguageChange((value) => applyLanguageChoice(normalizeLanguage(value))).catch(() => undefined);
  void window.mini.setLanguage(language).catch(() => undefined);
  render();
}
