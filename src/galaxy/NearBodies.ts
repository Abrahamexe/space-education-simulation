import type { Vector3 } from 'three';
import type { DeepSky } from './DeepSky';
import type { NearStars } from './NearStars';
import { nearStarDef } from './nearStarBody';

/** Built as a body within this distance of the camera (pc, ≈ 4000 AU), dropped past HOLD_PC. */
const NEAR_PC = 0.02;
const HOLD_PC = 0.03;
/** At most this many at once (an animated star is a full sun shader: keep integrated GPUs smooth). */
const MAX_BODIES = 4;
/** A catalogue star within 0.1° of a hand-built system (at a like distance) is that system. */
const COS_CURATED = Math.cos((0.1 * Math.PI) / 180);
/** Seconds between searches (a pass over every star of the layer, ~3 ms). */
const EVERY_S = 0.3;

/**
 * Every star of the N layer is a body up close: the few the camera comes within a few thousand AU of
 * are built as animated stars (true size and colour from the catalogue) and dropped again as it
 * leaves, so all ~600 000 can be visited while only a handful are ever drawn. The picked star (card,
 * flight) is DeepSky's 'pick' body and is skipped here.
 */
export class NearBodies {
  /** Star index shown as the picked body, if any. */
  picked = -1;
  private readonly shown = new Set<number>();
  private wait = 0;

  /** Hand-built destinations (Alfa Centauri, Sirius…): a catalogue star on one of them is not built twice. */
  private readonly curated: Vector3[];
  /** Catalogue objects on show now: the same rule for them. */
  guests: readonly Vector3[] = [];

  constructor(
    private readonly stars: NearStars,
    private readonly deep: DeepSky,
  ) {
    this.curated = deep.targets.filter((t) => t.kind === 'system' || t.kind === 'star' || t.kind === 'pulsar' || t.kind === 'blackhole').map((t) => t.position);
  }

  /**
   * The hand-built system a catalogue star (index) belongs to, if any: same place on the sky (0.1°) and
   * a distance within 10 % (the two sources' distances differ a little).
   */
  curatedAt(i: number): Vector3 | null {
    const p = this.stars.star(i).position;
    const d = p.length();
    for (const c of this.guests.length ? [...this.guests, ...this.curated] : this.curated) {
      const dc = c.length();
      if (!(dc > 0) || Math.abs(dc / d - 1) > 0.1) continue;
      if (c.dot(p) / (dc * d) > COS_CURATED) return c;
    }
    return null;
  }

  /** Hand a star over (it is about to be built as the picked body). */
  release(i: number): void {
    if (!this.shown.delete(i)) return;
    this.deep.setExtra(`near-${i}`, null);
  }

  /** Drop every auto body (layer off, view left). */
  clear(): void {
    for (const i of this.shown) this.deep.setExtra(`near-${i}`, null);
    this.shown.clear();
  }

  update(dt: number, cam: Vector3): void {
    if (!this.stars.on || !this.stars.loaded) {
      if (this.shown.size) this.clear();
      // The layer off takes the picked body with it (the HUD closes its card).
      if (this.picked >= 0) {
        this.deep.setExtra('pick', null);
        this.picked = -1;
      }
      return;
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = EVERY_S;
    const near = this.stars.within(cam, HOLD_PC, MAX_BODIES + 2);
    const want = new Set<number>();
    for (const { i, d } of near) {
      if (want.size >= MAX_BODIES) break;
      if (i === this.picked || this.curatedAt(i)) continue;
      // Already shown: kept until HOLD_PC; new ones only inside NEAR_PC.
      if (this.shown.has(i) || d < NEAR_PC) want.add(i);
    }
    for (const i of [...this.shown]) {
      if (want.has(i)) continue;
      this.deep.setExtra(`near-${i}`, null);
      this.shown.delete(i);
    }
    for (const i of want) {
      if (this.shown.has(i)) continue;
      const sys = this.deep.setExtra(`near-${i}`, nearStarDef(this.stars, i).def);
      if (sys) this.shown.add(i);
    }
  }
}
