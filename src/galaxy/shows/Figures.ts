import { Color, Group, MathUtils, Vector3 } from 'three';
import { lang } from '../../i18n/core.ts';
import { equatorialToScene } from '../../physics/frames';
import { bvToKelvin } from '../../surface/astro';
import { blackbodyLinear, saturate } from '../../utils/color';
import { Lights } from './Lights';
import { SpaceLines } from './SpaceLines';

export interface FigureStar {
  name: string;
  hip: number;
  vmag: number;
  bv: number;
  /** Place today (pc) and velocity (pc per million years), scene axes, from the Sun. */
  at: Vector3;
  v: Vector3;
  color: Color;
  /** Its distance is measured well enough to stand somewhere. */
  known: boolean;
  /** Where it stands at the moment shown. */
  now: Vector3;
}

export interface Figure {
  id: string;
  name: string;
  other: string;
  rank: number;
  lines: readonly (readonly number[])[];
  /** Its stars, brightest first. */
  stars: readonly number[];
}

const X = equatorialToScene(0, 0);
const Y = equatorialToScene(90, 0);
const Z = equatorialToScene(0, 90);
const toScene = (x: number, y: number, z: number) => new Vector3().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z);

const LINE = '#9fc3ff';
const SIGHT = '#6f7f99';

/** The constellations' stars at their measured places, joined as we see them from the Earth, and moving as they do. */
export class Figures {
  readonly group = new Group();
  stars: FigureStar[] = [];
  figures: Figure[] = [];
  private readonly lines = new SpaceLines(1400);
  /** From the Sun to each star: only seen from outside. */
  private readonly sight = new SpaceLines(80);
  private lights: Lights | null = null;
  private loading: Promise<void> | null = null;
  private shown: Figure | 'all' | null = null;
  private readonly sun = new Vector3();

  constructor() {
    this.group.name = 'figures';
    this.group.visible = false;
    this.group.add(this.lines.mesh, this.sight.mesh);
  }

  ready(): Promise<void> {
    return (this.loading ??= this.load().catch((e) => {
      this.loading = null;
      throw e;
    }));
  }

  private async load(): Promise<void> {
    const base = `${import.meta.env.BASE_URL}data/stars/`;
    const [f, cons] = await Promise.all(
      ['figures.json', 'constellations.json'].map(async (n) => {
        const r = await fetch(base + n);
        if (!r.ok) throw new Error(`${r.status} ${n}`);
        return r.json() as Promise<unknown>;
      }),
    );
    const data = f as { stars: (number | string)[][]; figures: { id: string; lines: number[][] }[] };
    const names = new Map((cons as { id: string; la: string; en: string; tr: string; rank: number }[]).map((c) => [c.id, c]));
    this.stars = data.stars.map((s) => {
      const [x, y, z, vx, vy, vz, vmag, bv, name, hip, known] = s as [number, number, number, number, number, number, number, number, string, number, number];
      const color = blackbodyLinear(bvToKelvin(bv), new Color());
      saturate(color, 1.25);
      const at = toScene(x, y, z);
      return { name, hip, vmag, bv, at, v: toScene(vx, vy, vz), color, known: known === 1, now: at.clone() };
    });
    this.figures = data.figures.map((g) => {
      const c = names.get(g.id)!;
      const ids = [...new Set(g.lines.flat())].filter((i) => this.stars[i].known).sort((a, b) => this.stars[a].vmag - this.stars[b].vmag);
      return { id: g.id, name: lang === 'tr' ? c.tr : c.la, other: lang === 'tr' ? c.la : c.en, rank: c.rank, lines: g.lines, stars: ids };
    });
    this.lights = new Lights(this.stars.length + 1);
    this.group.add(this.lights.points);
  }

  show(f: Figure | 'all' | null): void {
    this.shown = f;
    this.group.visible = !!f;
    if (f) this.setTime(0);
  }

  /** The stars where they are `kyr` thousand years from now, on straight paths. */
  setTime(kyr: number): void {
    const { shown, lights, lines } = this;
    if (!shown || !lights) return;
    for (const s of this.stars) s.now.copy(s.at).addScaledVector(s.v, kyr / 1000);
    lines.clear();
    this.sight.clear();
    const list = shown === 'all' ? this.figures : [shown];
    const use = new Set<number>();
    for (const f of list)
      for (const l of f.lines) {
        // A star of unknown distance stands nowhere: the line goes on to the next.
        const way = l.filter((i) => this.stars[i].known);
        way.forEach((i, k) => {
          use.add(i);
          if (k) lines.add(this.stars[way[k - 1]].now, this.stars[i].now, { color: LINE, alpha: shown === 'all' ? 0.34 : 0.85, width: shown === 'all' ? 1.1 : 1.8, gap: 7 });
        });
      }
    if (shown !== 'all') for (const i of use) this.sight.add(this.sun, this.stars[i].now, { color: SIGHT, alpha: 0.42, width: 1, gap: 9, dash: 3 });
    this.stars.forEach((s, i) => lights.set(i, s.now, s.color, Math.min(46, Math.max(12, 38 - s.vmag * 5.2)), use.has(i) ? 1 : 0));
    this.sight.commit();
    this.placeSun();
    lines.commit();
    lights.commit();
  }

  private away = 0;

  /** `d`: how far the eye is from the Sun (pc). From its side there is no Sun to see, nor the lines from it. */
  seenFrom(d: number): void {
    const k = MathUtils.smoothstep(d, 1, 12);
    if (Math.abs(k - this.away) < 0.004 && k !== 0 && k !== 1) return;
    if (k === this.away) return;
    this.away = k;
    this.sight.opacity = k;
    this.placeSun();
    this.lights?.commit();
  }

  private placeSun(): void {
    this.sight.opacity = this.away;
    this.lights?.set(this.stars.length, this.sun, new Color('#ffd98a'), 26, this.away);
  }

  /** Middle direction of a figure's stars on our sky now, and how far they reach from it (rad). */
  aim(f: Figure): { dir: Vector3; angle: number } {
    const dir = new Vector3();
    for (const i of f.stars) dir.add(this.stars[i].at.clone().normalize());
    dir.normalize();
    return { dir, angle: Math.max(...f.stars.map((i) => this.stars[i].at.angleTo(dir))) };
  }
}
