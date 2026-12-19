import {
  AUDIO_INPUTS,
  AUDIO_OUTPUTS,
  CATEGORY_BY_ID,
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

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderFormatsPage(container: HTMLElement): void {
  document.body.classList.add('is-formats');
  document.title = 'Unterstützte Formate';

  const sections: {
    id: CategoryId;
    accent: string;
    note?: string;
    inputs: readonly string[];
    outputs: readonly string[];
  }[] = [
    {
      id: 'visual',
      accent: '#8ee6a8',
      note: 'Bilder behalten ihre Größe und werden in hoher Qualität gespeichert. Transparenz und Farbprofil bleiben erhalten, soweit das Zielformat sie unterstützt. Ein PDF aus einem Bild wird mit 288 dpi angelegt; nur bei Bildern über 14400 Pixel wird die Seite auf 200 Zoll begrenzt. PDF-Seiten werden mit 288 dpi in Bilder umgewandelt. GIF kann auch in Videoformate (MP4, MKV, MOV, WebM, AVI) umgewandelt werden.',
      inputs: VISUAL_INPUTS,
      outputs: IMAGE_OUTPUTS,
    },
    {
      id: 'audio',
      accent: '#8bb8ff',
      note: 'Audio behält Abtastrate, Kanäle und Bittiefe, soweit das Zielformat sie unterstützt. Passen die Codecs zum Zielformat, wird der Ton ohne Neukodierung übernommen (z. B. FLAC → MKA). Sonst wird in hoher Qualität umgewandelt.',
      inputs: AUDIO_INPUTS,
      outputs: AUDIO_OUTPUTS,
    },
    {
      id: 'video',
      accent: '#ffbe7a',
      note: 'Video behält Auflösung, Bildrate und Farbtiefe, soweit das Zielformat sie unterstützt. Passen die Codecs zum Zielformat, wird das Video ohne Neukodierung übernommen (z. B. MP4 → MKV). Sonst wird in hoher Qualität umgewandelt. GIF behält Auflösung und Bildrate, hat aber nur 256 Farben.',
      inputs: VIDEO_INPUTS,
      outputs: VIDEO_OUTPUTS,
    },
    {
      id: 'text',
      accent: '#d7b5ff',
      note: 'DOCX, ODT, PPTX und EPUB werden gelesen und in Text, Markdown oder HTML umgewandelt.',
      inputs: TEXT_INPUTS,
      outputs: TEXT_OUTPUTS,
    },
    {
      id: 'subtitle',
      accent: '#ffa3d1',
      note: 'ASS und SSA werden gelesen. Aus Untertiteln wird auch reiner Text.',
      inputs: SUBTITLE_INPUTS,
      outputs: SUBTITLE_OUTPUTS,
    },
    {
      id: 'data',
      accent: '#7fdbe0',
      note: 'XLSX wird als Tabelle gelesen und kann in jedes Datenformat gespeichert werden. Mehrere Blätter kommen mit: als Blatt-Spalte in CSV/TSV, sonst je Blatt benannt.',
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
        <h1>Unterstützte Formate</h1>
        <p class="formats-lead">Mini Converter öffnet ${totalInputs} Formate in ${sections.length} Gruppen und bietet zusammen ${totalOutputs} Zielformate. Alternative Endungen stehen unter „Auch“.</p>
      </header>
      ${sections
        .map((section) => {
          const title = CATEGORY_BY_ID[section.id].label;
          const aliases = aliasesFor(section.inputs);
          return `
        <section class="format-group" style="--accent: ${section.accent}">
          <header class="group-head">
            <span class="group-dot" aria-hidden="true"></span>
            <h2>${escapeHtml(title)}</h2>
            <span class="group-meta">${section.inputs.length} öffnen · ${section.outputs.length} speichern</span>
          </header>
          <div class="format-block">
            <span class="format-label">Öffnen</span>
            <div class="chips">${chips(section.inputs)}</div>
            ${aliases.length > 0 ? `<p class="format-aliases"><span>Auch:</span> ${aliases.map(escapeHtml).join(' · ')}</p>` : ''}
          </div>
          <div class="format-block">
            <span class="format-label">Speichern</span>
            <div class="chips">${chips(section.outputs)}</div>
          </div>
          ${section.note ? `<p class="format-note">${escapeHtml(section.note)}</p>` : ''}
        </section>`;
        })
        .join('')}
    </main>`;
}
