import { tx } from '../i18n/core.ts';
import type { UiContext } from './context';
import { closePops } from './popButton';

const SEEN = 'uzay.tourSeen';
/** A leg that does not arrive (a slow network) does not hold the tour longer than this (s). */
const PATIENCE_S = 25;

interface Stop {
  title: string;
  text: string;
  /** At least this long, and until its flight is over. */
  seconds: number;
  go: () => Promise<unknown> | void;
}

const wait = (s: number) => new Promise<void>((r) => window.setTimeout(r, s * 1000));

/**
 * The opening tour: some forty seconds from the Sun past the Earth and Saturn out to the Milky Way and back, a
 * sentence at each stop. Plays by itself on the first visit; a click, a key or "Turu geç" ends it at once.
 */
export class Tour {
  private readonly el = document.createElement('div');
  private token = 0;
  private running = false;
  private finish: () => void = () => undefined;

  constructor(private readonly ctx: UiContext) {
    this.el.className = 'tour';
    this.el.setAttribute('role', 'region');
    this.el.setAttribute('aria-label', tx('Açılış turu'));
  }

  get on(): boolean {
    return this.running;
  }

  /** On the first visit only, and not for those who ask for less motion. */
  static wanted(): boolean {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    try {
      return localStorage.getItem(SEEN) !== '1';
    } catch {
      return false;
    }
  }

  private stops(opening?: () => Promise<unknown>): Stop[] {
    const { nav, views } = this.ctx;
    const fly = (id: string, s: number) => () => nav.glide(nav.entry(id)!, s);
    return [
      {
        title: tx('Güneş'),
        text: tx('Yıldızımız. İçine 1,3 milyon Dünya sığar; ışığı bize sekiz dakikada gelir.'),
        seconds: 8,
        go: opening ?? fly('sun', 4),
      },
      { title: tx('Dünya'), text: tx('Evimiz. Gündüzü, gecesi ve Ay’ı şu anki yerlerinde.'), seconds: 8, go: fly('earth', 5) },
      { title: tx('Satürn'), text: tx('Halkaları çoğu yerde on metre kadar kalın, ama Dünya ile Ay arasının dörtte üçü genişliğinde.'), seconds: 8, go: fly('saturn', 5) },
      {
        title: tx('Samanyolu'),
        text: tx('Güneş, buradaki yüz milyarlarca yıldızdan biri. Daha uzakta başka galaksiler ve gözlenebilir evren var.'),
        seconds: 12,
        go: () => {
          views.navigateTo('milkyWay');
          return this.until(() => views.inGalaxy && !views.moving && !views.galaxy.moving);
        },
      },
      {
        title: tx('Sıra sende'),
        text: tx('Sürükle, yaklaş, bir cisme tıkla. Soldaki listeden gezegenlere, alttaki çizgiden bütün evrene gidersin.'),
        seconds: 6,
        go: () => {
          views.navigateTo('solar');
          return this.until(() => !views.inGalaxy && !views.moving);
        },
      },
    ];
  }

  /** `opening`: the approach to the Sun already prepared at start-up. */
  async run(opening?: () => Promise<unknown>): Promise<void> {
    if (this.running) return;
    const { ctx } = this;
    this.running = true;
    const token = ++this.token;
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      /* storage unavailable: fine */
    }
    closePops();
    ctx.playground?.exit();
    ctx.selection.select(null);
    // "Where they are right now": the clock too.
    const { time } = ctx.engine;
    time.setNow();
    time.setRate(1 / 86_400);
    time.paused = false;
    const stops = this.stops(opening);
    this.el.innerHTML = `
      <div class="tour-text" aria-live="polite"><h2></h2><p></p></div>
      <div class="tour-foot"><ol aria-hidden="true">${stops.map(() => '<li></li>').join('')}</ol><button type="button" class="pill" data-skip>${tx('Turu geç')}</button></div>`;
    document.body.append(this.el);
    document.body.classList.add('tour-on');
    const over = new Promise<void>((r) => (this.finish = r));
    const stop = (e: Event) => {
      const own = this.el.contains(e.target as Node);
      if (e instanceof KeyboardEvent) {
        // The skip button keeps its keys; a view's own Escape would leave it.
        if (e.key === 'Tab' || e.key === 'Shift' || (own && (e.key === 'Enter' || e.key === ' '))) return;
        if (e.key === 'Escape') e.stopImmediatePropagation();
      } else if (own) return;
      this.end(token);
    };
    for (const t of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(t, stop, { capture: true, passive: true });
    this.el.querySelector('[data-skip]')!.addEventListener('click', () => {
      this.end(token);
      if (!ctx.views.inGalaxy && !ctx.views.moving) void ctx.nav.home();
    });

    const play = async () => {
      if (ctx.views.level !== 'solar') {
        ctx.views.navigateTo('solar');
        await this.until(() => ctx.views.level === 'solar' && !ctx.views.moving);
      }
      const text = this.el.querySelector<HTMLElement>('.tour-text')!;
      const bars = [...this.el.querySelectorAll<HTMLElement>('li')];
      for (const [i, s] of stops.entries()) {
        if (token !== this.token) return;
        text.dataset.on = 'false';
        const move = Promise.resolve(s.go()).catch(() => undefined);
        await wait(i ? 0.45 : 0.05);
        text.querySelector('h2')!.textContent = s.title;
        text.querySelector('p')!.textContent = s.text;
        text.dataset.on = 'true';
        bars[i].style.setProperty('--s', `${s.seconds}s`);
        bars[i].dataset.on = 'true';
        await Promise.all([wait(s.seconds - 0.45), Promise.race([move, wait(PATIENCE_S)])]);
      }
      this.end(token);
    };
    void play();
    await over;
    for (const t of ['pointerdown', 'wheel', 'keydown']) window.removeEventListener(t, stop, { capture: true });
  }

  private end(token: number): void {
    if (token !== this.token || !this.running) return;
    this.token++;
    this.running = false;
    document.body.classList.remove('tour-on');
    this.el.remove();
    this.finish();
  }

  private until(ok: () => boolean): Promise<void> {
    const token = this.token;
    return new Promise((r) => {
      const off = this.ctx.engine.onFrame(() => {
        if (!ok() && token === this.token) return;
        off();
        r();
      });
    });
  }
}
