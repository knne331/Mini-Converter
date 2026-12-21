import {
  messagesFor,
  normalizeLanguage,
  type Language,
} from './i18n';

export interface LanguagePickerOptions {
  language: Language;
  onChange: (language: Language) => void;
}

export interface LanguagePicker {
  element: HTMLElement;
  setLanguage: (language: Language) => void;
}

const GEAR_ICON = `
  <svg class="gear-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
`;

export function createLanguagePicker(options: LanguagePickerOptions): LanguagePicker {
  let current = options.language;
  let open = false;

  const wrapper = document.createElement('div');
  wrapper.className = 'language-picker';
  wrapper.innerHTML = `
    <button type="button" class="corner-btn gear-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="languageMenu">
      ${GEAR_ICON}
    </button>
    <div class="language-menu" id="languageMenu" role="menu" hidden>
      <button type="button" class="language-option" role="menuitemradio" data-language="de" aria-checked="false">
        <span>Deutsch</span>
        <span class="lang-check" aria-hidden="true">✓</span>
      </button>
      <button type="button" class="language-option" role="menuitemradio" data-language="en" aria-checked="false">
        <span>English</span>
        <span class="lang-check" aria-hidden="true">✓</span>
      </button>
    </div>
  `;

  const button = wrapper.querySelector<HTMLButtonElement>('.gear-btn')!;
  const menu = wrapper.querySelector<HTMLDivElement>('.language-menu')!;
  const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('.language-option'));

  function sync(): void {
    const text = messagesFor(current);
    button.setAttribute('aria-label', text.languageTitle);
    button.title = text.languageTitle;
    menu.setAttribute('aria-label', text.languageMenuLabel);
    for (const item of items) {
      const selected = normalizeLanguage(item.dataset.language) === current;
      item.setAttribute('aria-checked', selected ? 'true' : 'false');
      item.tabIndex = selected ? 0 : -1;
    }
  }

  function setOpen(next: boolean, focusSelected = false): void {
    open = next;
    menu.hidden = !open;
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && focusSelected) {
      const selected = items.find((item) => item.getAttribute('aria-checked') === 'true') ?? items[0];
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
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') {
      return;
    }
    event.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex = index < 0 ? 0 : index;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    else if (event.key === 'ArrowDown') nextIndex = (index + 1 + items.length) % items.length;
    else nextIndex = (index - 1 + items.length) % items.length;
    items[nextIndex]?.focus();
  });

  for (const item of items) {
    item.addEventListener('click', () => {
      const next = normalizeLanguage(item.dataset.language);
      const changed = next !== current;
      current = next;
      sync();
      setOpen(false);
      if (changed) options.onChange(next);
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
      current = normalizeLanguage(language);
      sync();
    },
  };
}
