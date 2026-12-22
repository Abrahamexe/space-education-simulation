import { Group, MathUtils, Matrix4, Quaternion, Vector3, Vector4, type ShaderMaterial } from 'three';
import { AU_PER_PC, RS_KM_PER_SUN, type ClusterDef } from '../../config/deepsky';
import { KM_PER_AU } from '../../config/astro';
import { equatorialToScene } from '../../physics/frames';
import { Random } from '../../utils/random';
import { GAL, makePoints, thinOut } from '../GalaxyModel';
import { GasBody } from './GasBody';
import { rotationOf, skyFrame, type BlackHoleInfo, type DeepContext, type DeepObject, type DeepTarget, type StarPoints } from './common';
import { StarDots } from './StarDots';
import { makeGlow } from './StarGlow';
import { tx } from '../../i18n/core.ts';

/** Stars a cluster keeps however small it is on screen. */
const FEWEST = 6000;

type Pop = 'old' | 'intermediate' | 'young' | 'massive';

/** How a cluster looks: its age class, how many bright members stand out, how many are giants, its gas. */
interface Look {
  pop: Pop;
  bright: number;
  giants?: number;
  /** Size of the arched gas round it (pc). */
  gas?: number;
  /** Share of blue horizontal-branch stars among a globular's bright ones (few in metal-rich clusters). */
  blueShare?: number;
  /** How many of a globular's giants are drawn one by one. */
  dots?: number;
}

/** Per cluster (globulars default to 'old'). Giants: Hyades' four orange giants, h and χ Persei's red supergiants. */
const LOOKS: Record<string, Look> = {
  hyades: { pop: 'intermediate', bright: 8, giants: 2 },
  beehive: { pop: 'intermediate', bright: 14, giants: 5 },
  pleiades: { pop: 'young', bright: 4 },
  hpersei: { pop: 'young', bright: 24, giants: 3 },
  chipersei: { pop: 'young', bright: 22, giants: 4 },
  arches: { pop: 'massive', bright: 32, gas: 0.75 },
  quintuplet: { pop: 'massive', bright: 20, giants: 3, gas: 1.2 },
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
      return mix([1, 0.74, 0.46], [1, 0.84, 0.62], k);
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
 * red giants, blue horizontal-branch stars), each a point of its own, the
 * golden glow of its unresolved core and its central black hole. Young massive clusters at the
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
  private dots: StarDots | null = null;
  private readonly fieldLight: number;
  private gas: GasBody | null = null;
  private brightGroup: Group | null = null;

  constructor(readonly def: ClusterDef) {
    const dir = equatorialToScene(def.ra, def.dec);
    this.position = dir.clone().multiplyScalar(def.distPc);
    const frame: Matrix4 = skyFrame(dir, this.position);
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(frame);
    this.group.name = `deepsky-${def.id}`;
    const rnd = new Random(def.seed ?? def.id.length * 104729);

    const a = def.scalePc;
    const look: Look = LOOKS[def.id] ?? def.look ?? (def.globular ? { pop: 'old', bright: 0 } : { pop: 'intermediate', bright: 10 });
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
      size.push(a * (def.globular ? 0.006 + 0.014 * lum : 0.016 + 0.05 * lum));
    }
    // Resolved star by star, down to the crowded middle.
    this.fieldLight = def.globular ? 0.42 : 0.8;
    const field = makePoints(pos, col, size, {
      brightness: this.fieldLight,
      nearFade: a * (def.globular ? 0.02 : 0.05),
      minPx: 0,
      maxPx: def.globular ? 5 : 7,
    });
    field.name = `${def.id}-stars`;
    this.clouds.push(field);
    this.group.add(field);

    // The unresolved light of a globular's dense core: a warm, golden glow. Before it its bright stars, one by
    // one: red and orange giants, blue stars of the horizontal branch, the rest pale yellow.
    // A poor cluster has no crowded core to glow, and its few stars count for more.
    const share = (look.dots ?? 4200) / 4200;
    if (def.globular) {
      const core = makeGlow([1, 0.66, 0.34], a * 3.2, 0.34 * share ** 0.8, 0, 0);
      this.glows.push(core);
      this.group.add(core);
      const list: number[][] = [];
      const blue = 0.62 + (look.blueShare ?? 0.2);
      for (let i = 0; i < (look.dots ?? 4200); i++) {
        const k = rnd.next();
        const c = k < 0.62 ? [1, 0.5 + 0.16 * rnd.next(), 0.2 + 0.14 * rnd.next()] : k < blue ? [0.42, 0.62, 1] : [1, 0.92, 0.8];
        list.push([...plummer(0.95), ...c, 0.05 + (1 - share) * 0.12 + 0.6 * rnd.next() ** 3.6]);
      }
      this.dots = new StarDots(list, 14, a * 12);
      this.dots.points.name = `${def.id}-giants`;
      this.group.add(this.dots.points);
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

    // The two clusters near the Galactic Centre light the gas round them: thin arched filaments, as in
    // the radio maps (Yusef-Zadeh et al. 1984; Lang et al. 2001). Arranged here for the look.
    if (look.gas) {
      const turn = new Quaternion().setFromRotationMatrix(frame).invert();
      const axis = (v: Vector3) => v.clone().applyQuaternion(turn);
      this.gas = new GasBody({ model: 'arches', half: [2.6, 2.6, 2.2], unit: look.gas, gain: 0.8, axis: new Vector3(rnd.next(), rnd.next(), rnd.next()) }).place(new Vector3(), axis(GAL.xs.clone().negate()), axis(GAL.ys), axis(GAL.n));
      this.gas.mesh.name = `${def.id}-gas`;
      this.group.add(this.gas.mesh);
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
        // Blue haze: dust lit by the bright members, brightest round Merope, in fine streaks.
        const lit = memberGlows.map((g, i) => new Vector4(g.position.x, g.position.y, g.position.z, i === 4 ? 0.16 : i < 4 ? 0.09 : 0.05));
        this.gas = new GasBody({ model: 'reflection', half: [4.5, 4.5, 4.5], unit: 1, gain: 2.4, points: lit });
        this.gas.mesh.name = `${def.id}-haze`;
        this.group.add(this.gas.mesh);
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
    return [...this.clouds.map((c) => c.material), ...this.glows.map((g) => g.material), ...(this.dots ? [this.dots.points.material] : [])];
  }

  update(ctx: DeepContext): void {
    const dist = ctx.camera.position.distanceTo(this.position);
    this.group.visible = dist < this.def.scalePc * 4000;
    if (!this.group.visible) return;
    // A globular a few dozen pixels wide has several of its 160 000 stars in each: fewer carry the same light.
    const px = ((this.def.scalePc / Math.max(dist, 1e-9)) * (window.innerHeight / 2)) / Math.tan(MathUtils.degToRad(ctx.camera.fov) / 2);
    const field = this.clouds[0];
    const all = field.geometry.getAttribute('position').count;
    if (all > 2 * FEWEST) thinOut(field, Math.min(1, Math.max(FEWEST / all, (px / 90) ** 2)), this.fieldLight);
    this.dots?.update(ctx.camera, 1.3);
    this.gas?.update(ctx.camera, 1 - MathUtils.smoothstep(dist, this.def.framePc * 30, this.def.framePc * 90));
    // The bright members only matter close up (each is a draw call).
    if (this.brightGroup) this.brightGroup.visible = dist < this.def.scalePc * 400;
  }
}
