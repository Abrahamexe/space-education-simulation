import { AGE_NOW, CosmicWebSim } from '../../../universe/CosmicWebSim';
import { DM_UNKNOWNS } from '../../lab/content';
import { mainQuality } from '../gate';
import type { Stage } from '../render/Stage';
import type { ChapterRuntime } from './chapters';
import { WebBackdrop } from './webBackdrop';
import { tx } from '../../../i18n/core.ts';

/** Closing card over today's cosmic web, turning slowly. */
export async function buildUnknowns(stage: Stage, overlay: HTMLElement): Promise<ChapterRuntime> {
  const web = new WebBackdrop(stage, new CosmicWebSim(7, { detail: mainQuality() === 'low' ? 300_000 : 1_000_000 }), 1 / 30);
  stage.controls.target.set(0, 0, 0);
  stage.camera.position.set(0, 1.2, 7.5);
  overlay.innerHTML = tx`<div class="dm-card"><h2>Bildiklerimiz, bilmediklerimiz</h2>${DM_UNKNOWNS}</div>`;
  let light = 0;
  let last = performance.now();
  return {
    update() {
      // The card has no running time of its own: turn by the clock.
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (web.sim.ready) light = Math.min(1, light + dt / 2);
      web.set(AGE_NOW, 1, 1.3 * light, dt);
    },
    dispose() {
      web.dispose();
      overlay.innerHTML = '';
    },
  };
}
