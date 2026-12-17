import { Group, Matrix4, Vector3, type ShaderMaterial } from 'three';
import { AU_PER_PC, RS_KM_PER_SUN, type ClusterDef } from '../../config/deepsky';
import { KM_PER_AU } from '../../config/astro';
import { equatorialToScene } from '../../physics/frames';
import { Random } from '../../utils/random';
import { makePoints } from '../GalaxyModel';
import { rotationOf, skyFrame, type BlackHoleInfo, type DeepContext, type DeepObject, type DeepTarget, type StarPoints } from './common';
import { makeGlow } from './StarGlow';
import { tx } from '../../i18n/core.ts';

type Pop = 'old' | 'intermediate' | 'young' | 'massive';

/** How a cluster looks: its age class, how many bright members stand out, how many are giants, its gas. */
interface Look {
  pop: Pop;
  bright: number;
  giants?: number;
  gas?: [number, number, number];
}

/** Per cluster (globulars default to 'old'). Giants: Hyades' four orange giants, h and χ Persei's red supergiants. */
const LOOKS: Record<string, Look> = {
  hyades: { pop: 'intermediate', bright: 8, giants: 2 },
  beehive: { pop: 'intermediate', bright: 14, giants: 5 },
  pleiades: { pop: 'young', bright: 4 },
  hpersei: { pop: 'young', bright: 24, giants: 3 },
  chipersei: { pop: 'young', bright: 22, giants: 4 },
  arches: { pop: 'massive', bright: 32, gas: [1, 0.42, 0.32] },
  quintuplet: { pop: 'massive', bright: 20, giants: 3, gas: [1, 0.55, 0.38] },
};

const mix = (x: readonly number[], y: readonly number[], t: number): [number, number, number] => [
  x[0] + (y[0] - x[0]) * t,
  x[1] + (y[1] - x[1]) * t,
  x[2] + (y[2] - x[2]) * t,
];

/** A field star's colour from its population, luminosity (0…1) and a random draw. */
function fieldColour(pop: Pop, lum: number, k: number): [number, number, number] {
  switch (pop) {
    case 'old':
      if (lum > 0.25 && k < 0.6) return [1, 0.62, 0.34]; // red giants
      if (k < 0.05) return [0.62, 0.74, 1]; // horizontal branch, blue stragglers
      return mix([1, 0.8, 0.58], [1, 0.9, 0.74], k);
    case 'intermediate':
      return mix([0.86, 0.9, 1], [1, 0.86, 0.66], Math.min(1, k * (1.3 - lum)));
    case 'young':
      return mix([0.66, 0.78, 1], [0.95, 0.95, 1], Math.min(1, k * (1.2 - lum)));
    default:
      return mix([0.58, 0.7, 1], [0.85, 0.9, 1], k * (1 - lum));
  }
}

/** A bright member's colour: giants orange or red, the rest by population. */
function brightColour(pop: Pop, giant: boolean, k: number): [number, number, number] {
  if (giant) return pop === 'intermediate' ? [1, 0.72, 0.44] : [1, 0.5 + 0.1 * k, 0.3];
  if (pop === 'old') return k < 0.75 ? [1, 0.66 + 0.1 * k, 0.4] : [0.66, 0.78, 1];
  if (pop === 'intermediate') return mix([0.9, 0.93, 1], [1, 0.95, 0.85], k);
  return mix([0.6, 0.74, 1], [0.8, 0.88, 1], k);
}

/**
 * A star cluster in 3-D. Globular: a Plummer sphere of old stars (yellow,
 * red giants, a few blue stragglers), the glow of its unresolved core, its
 * brightest giants and its central black hole. Young massive clusters at the
 * Galactic Centre: hot blue stars in their red gas. Open
 * (Ülker): its named bright members at their true sky positions, fainter
 * members around them, and the blue reflection nebula their light picks
 * out of the dust cloud they are passing through.
 */
export class Cluster implements DeepObject {
  readonly group = new Group();
  readonly targets: DeepTarget[] = [];
  readonly blackHoles: BlackHoleInfo[] = [];
  readonly position: Vector3;
  private readonly clouds: StarPoints[] = [];
  private readonly glows: ReturnType<typeof makeGlow>[] = [];
  private brightGroup: Group | null = null;

  constructor(readonly def: ClusterDef) {
    const dir = equatorialToScene(def.ra, def.dec);
    this.position = dir.clone().multiplyScalar(def.distPc);
    const frame: Matrix4 = skyFrame(dir, this.position);
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(frame);
    this.group.name = `deepsky-${def.id}`;
    const rnd = new Random(def.id.length * 104729);

    const a = def.scalePc;
    const look: Look = LOOKS[def.id] ?? (def.globular ? { pop: 'old', bright: 40 } : { pop: 'intermediate', bright: 10 });
    // Plummer sphere: r = a / sqrt(u^(−2/3) − 1); `k` < 1 packs a population closer in (mass segregation).
    const plummer = (k = 1): [number, number, number] => {
      const u = Math.max(rnd.next(), 1e-6);
      const r = Math.min((a * k) / Math.sqrt(Math.pow(u, -2 / 3) - 1), a * 12);
      const ct = rnd.range(-1, 1);
      const st = Math.sqrt(1 - ct * ct);
      const ph = rnd.next() * Math.PI * 2;
      return [r * st * Math.cos(ph), r * st * Math.sin(ph), r * ct];
    };

    // The field: most stars faint, a few bright (a steep luminosity function), coloured by the
    // cluster's age: old globulars yellow with orange giants and blue horizontal-branch stars,
    // young clusters blue-white, middle-aged ones white to yellow.
    const pos: number[] = [];
    const col: number[] = [];
    const size: number[] = [];
    for (let i = 0; i < def.stars; i++) {
      const lum = Math.pow(rnd.next(), 5);
      pos.push(...plummer(lum > 0.3 ? 0.8 : 1));
      const c = fieldColour(look.pop, lum, rnd.next());
      col.push(c[0], c[1], c[2]);
      size.push(a * (def.globular ? 0.009 + 0.03 * lum : 0.016 + 0.05 * lum));
    }
    // A globular's ~10^5 stars: soft light where they crowd, points where they thin out. Open
    // clusters stay sharp (their stars are resolved one by one).
    const field = makePoints(pos, col, size, {
      brightness: def.globular ? 0.32 : 0.8,
      nearFade: a * 0.05,
      minPx: 0,
      maxPx: 7,
      ...(def.globular ? { soft: 'haze' as const, cloudPc: a * 0.05, glow: 1.6 } : {}),
    });
    field.name = `${def.id}-stars`;
    this.clouds.push(field);
    this.group.add(field);

    // The unresolved light of a globular's dense core: a warm glow that makes it a fuzzy ball from afar.
    if (def.globular) {
      const core = makeGlow([1, 0.82, 0.6], a * 3.2, 0.5, 0, 0);
      this.glows.push(core);
      this.group.add(core);
    }

    // The brightest members as stars with glare: what the eye picks out first in a cluster.
    const bright = new Group();
    bright.name = `${def.id}-bright`;
    for (let i = 0; i < look.bright; i++) {
      const lum = 1 - i / Math.max(1, look.bright);
      const giant = i < (look.giants ?? 0);
      const c = brightColour(look.pop, giant, rnd.next());
      const g = makeGlow(c, a * (0.012 + 0.016 * lum + (giant ? 0.01 : 0)), 1.6 + 2.2 * lum, 3 + 4 * lum, 0.35);
      g.position.set(...plummer(look.pop === 'old' ? 1 : 0.6));
      this.glows.push(g);
      bright.add(g);
    }
    this.brightGroup = bright;
    this.group.add(bright);

    // Young massive clusters at the Galactic Centre sit in the glowing gas they formed from.
    if (look.gas) {
      const hp: number[] = [];
      const hc: number[] = [];
      const hs: number[] = [];
      for (let i = 0; i < 7000; i++) {
        const r = Math.abs(rnd.gaussian()) * a * 2.6;
        const ct = rnd.range(-1, 1);
        const st = Math.sqrt(1 - ct * ct);
        const ph = rnd.next() * Math.PI * 2;
        hp.push(r * st * Math.cos(ph) * 1.4, r * st * Math.sin(ph) * 0.8, r * ct);
        const f = 0.4 + 0.6 * rnd.next();
        hc.push(look.gas[0] * f, look.gas[1] * f, look.gas[2] * f);
        hs.push(a * (0.12 + rnd.next() * 0.22));
      }
      const gas = makePoints(hp, hc, hs, { brightness: 0.02, nearFade: a * 0.1, minPx: 0, maxPx: 60, soft: 'haze', cloudPc: a * 0.2, glow: 1 });
      gas.name = `${def.id}-gas`;
      this.clouds.push(gas);
      this.group.add(gas);
    }

    const toSun = dir.clone().negate();
    const north = new Vector3().setFromMatrixColumn(frame, 1).normalize();
    this.targets.push({
      id: def.id,
      name: def.name,
      fact: def.facts.text,
      facts: def.facts,
      kind: 'cluster',
      category: def.category,
      position: this.position,
      range: [0, 8000],
      framePc: def.framePc,
      priority: 8,
      viewDir: toSun.clone().addScaledVector(north, 0.3).normalize(),
      minPc: a * 0.02,
      maxDistPc: 6000,
      distPc: def.distPc,
    });

    // Named members (open clusters) at their real sky positions.
    if (def.members) {
      const inv = new Matrix4().copy(frame).invert();
      const memberGlows: ReturnType<typeof makeGlow>[] = [];
      for (const m of def.members) {
        const w = equatorialToScene(m.ra, m.dec).multiplyScalar(def.distPc + rnd.gaussian() * 1.5);
        const local = w.clone().applyMatrix4(inv);
        const g = makeGlow(m.color, 0.02, 2.4, 6, 0.5);
        g.position.copy(local);
        memberGlows.push(g);
        this.glows.push(g);
        this.group.add(g);
        this.targets.push({
          id: `${def.id}-${m.name}`,
          name: m.name,
          fact: def.facts.text,
          kind: 'star',
          position: w,
          range: [0, a * 12],
          framePc: a * 1.2,
          priority: 3,
          maxDistPc: a * 30,
        });
      }
      if (def.reflectionNebula) {
        // Blue haze: dust lit by the bright members, densest round Merope.
        const hp: number[] = [];
        const hc: number[] = [];
        const hs: number[] = [];
        for (const g of memberGlows) {
          const weight = g === memberGlows[4] ? 2200 : 900;
          for (let i = 0; i < weight; i++) {
            const r = Math.abs(rnd.gaussian()) * 0.55;
            const ct = rnd.range(-1, 1);
            const st = Math.sqrt(1 - ct * ct);
            const ph = rnd.next() * Math.PI * 2;
            // Wispy: stretched along one direction, like the real streaks.
            hp.push(g.position.x + r * st * Math.cos(ph) * 1.6, g.position.y + r * st * Math.sin(ph) * 0.6, g.position.z + r * ct * 0.8);
            const f = 0.5 + 0.5 * rnd.next();
            hc.push(0.35 * f, 0.5 * f, 1.0 * f);
            hs.push(0.18 + rnd.next() * 0.2);
          }
        }
        const haze = makePoints(hp, hc, hs, { brightness: 0.07, nearFade: 0.05, minPx: 0, maxPx: 60, soft: 'haze', cloudPc: 0.25, glow: 1 });
        haze.name = `${def.id}-haze`;
        this.clouds.push(haze);
        this.group.add(haze);
      }
    }

    if (def.blackHoleMassSun) {
      const rsPc = (def.blackHoleMassSun * RS_KM_PER_SUN) / KM_PER_AU / AU_PER_PC;
      this.blackHoles.push({ id: `${def.id}-hole`, position: this.position.clone(), rsPc, rot: rotationOf(frame), disc: null });
      this.targets.push({
        id: `${def.id}-hole`,
        name: tx('Merkezdeki kara delik'),
        fact: tx("Omega Centauri'nin çekirdeğindeki hızlı yıldızlardan bulunan, en az 8.200 Güneş kütleli ara kütleli kara delik (Häberle ve ark. 2024)."),
        kind: 'blackhole',
        position: this.position.clone(),
        range: [0, 3],
        framePc: rsPc * 60,
        priority: 6,
        viewDir: toSun,
        minPc: rsPc * 2.4,
        maxDistPc: 20,
      });
    }
  }

  scaled(): ShaderMaterial[] {
    return [...this.clouds.map((c) => c.material), ...this.glows.map((g) => g.material)];
  }

  update(ctx: DeepContext): void {
    const dist = ctx.camera.position.distanceTo(this.position);
    this.group.visible = dist < this.def.scalePc * 4000;
    // The bright members only matter close up (each is a draw call).
    if (this.brightGroup) this.brightGroup.visible = dist < this.def.scalePc * 400;
  }
}
