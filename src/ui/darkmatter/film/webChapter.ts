import { cosmicAge, fieldsAt, RADII } from '../../lab/scenes/baoModel';
import { ageGyr, CosmicWebSim } from '../../../universe/CosmicWebSim';
import { mainQuality } from '../gate';
import { DM, GAS } from '../render/palette';
import { SHELL_COLORS, ShellView } from '../render/ShellView';
import type { Stage } from '../render/Stage';
import type { ChapterRuntime } from './chapters';
import { WebBackdrop } from './webBackdrop';
import { tx, locale } from '../../../i18n/core.ts';

/** 1 scene unit = 30 Mpc. */
const SCALE = 1 / 30;

/**
 * Time of the shell phase as log10(1+z): quick to the drag epoch (z ≈ 1060, 8 s), slow while the
 * shell freezes and the light leaves (8–12 s), then on to z ≈ 9 by 18 s.
 */
function shellS(t: number): number {
  const lerp = (a: number, b: number, u: number) => a + (b - a) * Math.min(1, Math.max(0, u));
  if (t < 8) return lerp(5, 3.03, t / 8);
  if (t < 12) return lerp(3.03, 2.6, (t - 8) / 4);
  return lerp(2.6, 1, (t - 12) / 6);
}

const ramp = (t: number, a: number, b: number): number => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

function formatAge(years: number): string {
  const sig = (x: number) => x.toLocaleString(locale, { maximumSignificantDigits: 3 });
  if (years < 1e6) return tx`${sig(years / 1e3)} bin yıl`;
  if (years < 1e9) return tx`${sig(years / 1e6)} milyon yıl`;
  return tx`${sig(years / 1e9)} milyar yıl`;
}

/**
 * "The dark web": first the BAO model's sound shell (a picture of its mass profiles, not a
 * simulation), then the web-formation run of the universe map: the dark matter collapses first and
 * the gas, held back by pressure, follows later into the wells.
 */
export async function buildWeb(stage: Stage, overlay: HTMLElement): Promise<ChapterRuntime> {
  const shells = new ShellView(RADII, SCALE);
  // The film tells the story of three of them.
  shells.setVisible('neutrino', false);
  const web = new WebBackdrop(stage, new CosmicWebSim(7, { detail: mainQuality() === 'low' ? 300_000 : 1_000_000 }), SCALE);
  stage.scene.add(shells.object);

  overlay.innerHTML = tx`
    <ul class="dm-legend">
      <li><i style="background:${DM}"></i>Karanlık madde (gerçekte görünmez)</li>
      <li><i style="background:${GAS}"></i>Normal madde (gaz)</li>
      <li data-photon><i style="background:${SHELL_COLORS.photon}"></i>Işık (fotonlar)</li>
    </ul>
    <span class="dm-clock" data-clock></span>`;
  const clock = overlay.querySelector<HTMLElement>('[data-clock]')!;
  const photonRow = overlay.querySelector<HTMLElement>('[data-photon]')!;
  let lastS = NaN;

  return {
    update(t, dt) {
      // 0–18 s: the sound shell (time as in shellS).
      const shellFade = 1 - ramp(t, 18, 21.5);
      shells.object.visible = shellFade > 0;
      if (shellFade > 0) {
        const s = shellS(t);
        if (!(Math.abs(s - lastS) <= 1e-3) || shellFade < 1) { // NaN-safe: lastS starts as NaN
          lastS = s;
          shells.set(fieldsAt(10 ** s - 1), shellFade);
        }
        clock.textContent = tx`Evren ${formatAge(cosmicAge(10 ** s - 1))} yaşında`;
      }
      photonRow.style.opacity = String(shellFade);

      // 18 s on: the web grows to today; the gas lags behind until ~32 s, then catches up.
      const a = 0.09 + 0.91 * ramp(t, 19, 45);
      const age = ageGyr(a);
      web.set(age, 0.35 + 0.65 * ramp(t, 22, 32), ramp(t, 18, 23), dt);
      if (shellFade <= 0) clock.textContent = tx`Evren ${formatAge(age * 1e9)} yaşında`;
    },
    dispose() {
      stage.scene.remove(shells.object);
      web.dispose();
      shells.dispose();
      overlay.innerHTML = '';
    },
  };
}
