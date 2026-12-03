import { lang, setLanguage, type Lang } from '../i18n/core.ts';
import { tx } from '../i18n/core.ts';

const LANGS: readonly [Lang, string][] = [
  ['tr', tx('Türkçe')],
  ['en', 'English'],
];

/**
 * TR · EN in the top line, beside help and settings (it stays in every view).
 * Picking the other language stores it and reloads the page.
 */
export class LangSwitch {
  readonly el: HTMLElement;

  constructor() {
    const el = document.createElement('div');
    el.className = 'lang';
    el.dataset.reveal = '';
    el.style.setProperty('--i', '1');
    el.setAttribute('role', 'radiogroup');
    el.setAttribute('aria-label', 'Dil / Language');
    for (const [code, name] of LANGS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(code === lang));
      b.lang = code;
      b.title = name;
      b.textContent = code.toUpperCase();
      b.addEventListener('click', () => setLanguage(code));
      el.appendChild(b);
    }
    this.el = el;
  }
}
