import { strings } from '../i18n';
import { QUALITY_ORDER } from '../config/quality';
import { LangSwitch } from './LangSwitch';
import { icon } from './icons';
import { popButton, popGroup, segmented, type PopButton } from './popButton';
import { UI_SIZE_ORDER, uiScale } from './UiScale';
import { isTypingOrChord } from './Toolbar';
import type { UiContext } from './context';
import { tx } from '../i18n/core.ts';

/**
 * The menu at the end of the top line, the same in every view: language, picture quality, interface
 * size, the controls (also "?") and the sources.
 */
export class MainMenu {
  readonly el: HTMLElement;
  private readonly pb: PopButton;

  constructor(ctx: UiContext) {
    const t = strings().tools;
    const h = strings().help;
    this.pb = popButton({ cls: 'main-menu', ic: 'list', label: tx('Menü'), title: tx('Paylaşma, dil, yardım ve ayarlar (?)'), iconOnly: true });
    this.el = this.pb.el;
    this.el.dataset.reveal = '';
    this.el.style.setProperty('--i', '1');

    const quality = segmented(
      t.quality,
      QUALITY_ORDER.map((level) => ({
        label: t.qualityLevels[level],
        isOn: () => level === ctx.quality.level,
        pick: () => {
          ctx.quality.auto = false;
          ctx.quality.set(level);
          auto.checked = false;
        },
      })),
    );
    const autoRow = document.createElement('label');
    autoRow.className = 'pb-check';
    autoRow.innerHTML = `<input type="checkbox"> ${t.autoQuality}`;
    const auto = autoRow.querySelector('input') as HTMLInputElement;
    auto.checked = ctx.quality.auto;
    auto.addEventListener('change', () => (ctx.quality.auto = auto.checked));
    ctx.quality.onChange(() => {
      quality.sync();
      auto.checked = ctx.quality.auto;
    });
    const size = segmented(
      t.uiSize,
      UI_SIZE_ORDER.map((id) => ({ label: t.uiSizes[id], isOn: () => id === uiScale.size, pick: () => uiScale.set(id) })),
    );
    uiScale.onChange(size.sync);

    const keys = (title: string, items: readonly (readonly [string, string])[]) => {
      const d = document.createElement('details');
      d.className = 'pb-keys';
      d.innerHTML = `<summary>${title}</summary><dl class="keys">${items.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
      return d;
    };
    const help = popGroup(h.title, keys(h.mouse, h.mouseItems), keys(h.touch, h.touchItems), keys(h.keyboard, h.keyItems));
    const credits = document.createElement('p');
    credits.className = 'pb-note';
    credits.textContent = t.creditsText;
    const share = document.createElement('div');
    share.className = 'pb-acts';
    share.innerHTML = `
      <button type="button" data-do="photo">${icon('camera')}<span>${tx('Fotoğraf çek')}</span><kbd>J</kbd></button>
      <button type="button" data-do="link">${icon('link')}<span>${tx('Bağlantıyı kopyala')}</span></button>`;
    share.addEventListener('click', (e) => {
      const what = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
      if (!what) return;
      this.pb.setOpen(false);
      if (what === 'photo') ctx.share?.photo();
      else ctx.share?.copyLink();
    });
    const tour = document.createElement('div');
    tour.className = 'pb-acts';
    tour.innerHTML = `<button type="button">${icon('play')}<span>${tx('Açılış turunu oynat')}</span></button>`;
    tour.firstElementChild!.addEventListener('click', () => {
      this.pb.setOpen(false);
      ctx.tour?.();
    });
    this.pb.pop.append(popGroup(tx('Bu görünüm'), share, tour), popGroup(tx('Dil'), new LangSwitch().el), popGroup(t.quality, quality.el, autoRow), popGroup(t.uiSize, size.el), help, popGroup(t.credits, credits));

    window.addEventListener('keydown', (e) => {
      if (e.key !== '?' || isTypingOrChord(e)) return;
      const open = !this.pb.isOpen;
      this.pb.setOpen(open);
      if (!open) return;
      const all = help.querySelectorAll('details');
      all.forEach((d, i) => (d.open = i === all.length - 1));
      help.scrollIntoView({ block: 'start' });
    });
  }
}
