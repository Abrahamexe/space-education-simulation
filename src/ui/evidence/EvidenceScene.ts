import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, RepeatWrapping, ShaderMaterial, SRGBColorSpace, Vector2 } from 'three';
import { M33_ROTATION } from '../../config/universe';
import { decodeBake, groupRange } from '../darkmatter/bake/format';
import { BULLET_GAIN, DM, STAR } from '../darkmatter/render/palette';
import { ParticleLayer } from '../darkmatter/render/ParticleLayer';
import { nfwGlow } from '../darkmatter/render/RadialGlow';
import { SpiralDisc } from '../darkmatter/render/SpiralDisc';
import { Stage } from '../darkmatter/render/Stage';
import { advance, vAt } from '../darkmatter/rotation';
import lensFrag from '../../shaders/darkmatter/lensView.frag?raw';
import { tx } from '../../i18n/core.ts';

/** One scene of an evidence card: two states to compare, and what is drawn. */
interface Live {
  update(dt: number, alt: number): void;
  dispose(): void;
}
interface Spec {
  /** Names of the two states; the second is the alternative. */
  states: [string, string];
  note: string;
  camera: [number, number, number];
  build(stage: Stage): Live | Promise<Live>;
}

function rng(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const smooth = (from: number, to: number, dt: number, rate = 2.5): number => from + (to - from) * (1 - Math.exp(-dt * rate));

/** Coma: galaxies racing about; without the unseen mass the same speeds carry them away. */
function buildComa(stage: Stage): Live {
  const n = 190;
  const r = rng(17);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(r(), 1e-9))) * Math.cos(2 * Math.PI * r());
  const GM = 1.6;
  const CORE = 0.45;
  const pos = new Float32Array(3 * n);
  const vel = new Float32Array(3 * n);
  const start = (): void => {
    for (let i = 0; i < n; i++) {
      const rad = 0.12 + 1.7 * r() ** 1.5;
      const z = 2 * r() - 1;
      const a = 2 * Math.PI * r();
      const s = Math.sqrt(1 - z * z);
      pos.set([rad * s * Math.cos(a), rad * z * 0.8, rad * s * Math.sin(a)], 3 * i);
      const v = 0.62 * Math.sqrt((GM * rad * rad) / (rad * rad + CORE * CORE) ** 1.5);
      vel.set([v * gauss(), v * gauss(), v * gauss()], 3 * i);
    }
  };
  start();
  const galaxies = new ParticleLayer({ count: n, kind: 'star', color: '#ffe6c4', size: 0.085, opacity: 1.1, maxPx: 14 });
  const halo = nfwGlow(0.5, 2.6, 1, DM);
  const gasGlow = nfwGlow(0.6, 1.7, 1, '#ffb27a');
  stage.scene.add(halo.mesh, gasGlow.mesh, galaxies.points);
  let dark = 1;
  let gone = 0;
  let fade = 1;
  return {
    update(dt, alt) {
      dark = smooth(dark, alt ? 0 : 1, dt);
      // The visible matter alone holds about a seventh of the pull.
      const gm = GM * (0.14 + 0.86 * dark);
      const steps = 2;
      const h = (dt * 0.55) / steps;
      for (let k = 0; k < steps; k++)
        for (let i = 0; i < 3 * n; i += 3) {
          const d2 = pos[i] ** 2 + pos[i + 1] ** 2 + pos[i + 2] ** 2 + CORE * CORE;
          const g = (-gm / (d2 * Math.sqrt(d2))) * h;
          for (let d = 0; d < 3; d++) {
            vel[i + d] += g * pos[i + d];
            pos[i + d] += vel[i + d] * h;
          }
        }
      // Dispersed: fade out and gather a new cluster, so the escape can be watched again. The same
      // after switching back, when most have already left.
      gone = alt ? gone + dt : gone > 1.5 ? 99 : 0;
      fade = smooth(fade, gone > 9 ? 0 : 1, dt, 3);
      if (gone > 9 && fade < 0.04) {
        start();
        gone = 0;
      }
      galaxies.setLight(Math.max(fade, 0.001));
      gasGlow.setGain(0.16 * fade * (0.35 + 0.65 * dark));
      halo.setGain(0.36 * dark);
      const p = pos.slice();
      galaxies.setFrames(p, p, 0);
    },
    dispose() {
      galaxies.dispose();
      halo.dispose();
      gasGlow.dispose();
    },
  };
}

/** M33 turning by its measured curve, or by the one its visible matter would give. */
function buildRotation(stage: Stage): Live {
  const disc = new SpiralDisc({ rd: 1.8, rMax: 16, scale: 0.4, stars: 14_000, omega: (r, k) => advance(0, r, vAt(k ? M33_ROTATION.visible : M33_ROTATION.observed, r), 1) });
  const halo = nfwGlow(12, 40, 0.4, DM);
  // Two marked stars, near the middle and near the edge.
  const marks = new ParticleLayer({ count: 2, kind: 'star', color: '#ffffff', size: 0.55, opacity: 2.4, maxPx: 16 });
  const R = [5, 13];
  const ang = [0.6, 0.6];
  stage.scene.add(halo.mesh, disc.group, marks.points);
  let dark = 1;
  return {
    update(dt, alt) {
      dark = smooth(dark, alt ? 0 : 1, dt);
      const myr = dt * 16;
      disc.advance(myr, alt ? 1 : 0);
      const p = new Float32Array(6);
      R.forEach((r, i) => {
        ang[i] = advance(ang[i], r, vAt(alt ? M33_ROTATION.visible : M33_ROTATION.observed, r), myr);
        p.set([0.4 * r * Math.cos(ang[i]), 0, 0.4 * r * Math.sin(ang[i])], 3 * i);
      });
      marks.setFrames(p, p, 0);
      halo.setGain(0.6 * dark);
    },
    dispose() {
      disc.dispose();
      halo.dispose();
      marks.dispose();
    },
  };
}

/** The far sky behind the lens: small, soft galaxies, tiling at the edges. */
function farSky(): HTMLCanvasElement {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#04050b';
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  const r = rng(29);
  for (let i = 0; i < 330; i++) {
    const x = r() * S;
    const y = r() * S;
    const size = 3 + 15 * r() ** 3;
    const flat = 0.35 + 0.65 * r();
    const turn = r() * Math.PI;
    const light = 0.35 + 0.6 * r();
    const hue = r() < 0.6 ? 205 + 25 * r() : 24 + 22 * r();
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      g.save();
      g.translate(x + ox, y + oy);
      g.rotate(turn);
      g.scale(1, flat);
      const f = g.createRadialGradient(0, 0, 0, 0, 0, size);
      f.addColorStop(0, `hsla(${hue}, 60%, 88%, ${light})`);
      f.addColorStop(0.25, `hsla(${hue}, 70%, 68%, ${light * 0.55})`);
      f.addColorStop(1, `hsla(${hue}, 80%, 45%, 0)`);
      g.fillStyle = f;
      g.fillRect(-size, -size, 2 * size, 2 * size);
      g.restore();
    }
  }
  return c;
}

function buildLensing(stage: Stage): Live {
  const sky = new CanvasTexture(farSky());
  sky.wrapS = sky.wrapT = RepeatWrapping;
  sky.colorSpace = SRGBColorSpace;
  sky.anisotropy = 4;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = new ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: lensFrag,
    uniforms: { uSky: { value: sky }, uAspect: { value: 1.7 }, uPower: { value: 1 }, uLens: { value: new Vector2() }, uSkyScale: { value: 0.21 } },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new Mesh(g, m);
  quad.frustumCulled = false;
  stage.scene.add(quad);
  // The cluster's own galaxies travel with it (scene units: half-heights at the camera's distance).
  const n = 26;
  const r = rng(5);
  const own = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const rad = i ? 0.75 * r() ** 1.4 : 0;
    const a = 2 * Math.PI * r();
    own.set([rad * Math.cos(a) * 1.3, rad * Math.sin(a), 0], 3 * i);
  }
  const cluster = new ParticleLayer({ count: n, kind: 'star', color: '#ffd9a6', size: 0.13, opacity: 1.3, maxPx: 22 });
  stage.scene.add(cluster.points);
  stage.controls.enabled = false;
  let t = 0;
  let power = 1;
  return {
    update(dt, alt) {
      t += dt;
      power = smooth(power, alt ? 0 : 1, dt);
      const x = 0.55 * Math.sin(t * 0.24);
      const y = 0.16 * Math.sin(t * 0.37);
      const aspect = stage.camera.aspect;
      m.uniforms.uAspect.value = aspect;
      m.uniforms.uPower.value = power;
      (m.uniforms.uLens.value as Vector2).set(x, y);
      const half = stage.camera.position.z * Math.tan((stage.camera.fov * Math.PI) / 360);
      const p = new Float32Array(3 * n);
      for (let i = 0; i < n; i++) p.set([(own[3 * i] + x) * half, (own[3 * i + 1] + y) * half, 0], 3 * i);
      cluster.setFrames(p, p, 0);
    },
    dispose() {
      sky.dispose();
      g.dispose();
      m.dispose();
      cluster.dispose();
    },
  };
}

/** The Bullet Cluster run of the film, looping. */
async function buildBullet(stage: Stage): Promise<Live> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/darkmatter/bullet.bin`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const baked = decodeBake(await res.arrayBuffer());
  const h = baked.header;
  const dmRange: [number, number] = [groupRange(h, 'dmMain')[0], groupRange(h, 'dmSub')[1]];
  const gasRange = groupRange(h, 'gas');
  const galRange = groupRange(h, 'gal');
  type Frame = { dm: Float32Array; gas: Float32Array; gal: Float32Array; rho: Float32Array };
  const frames = new Map<number, Frame>();
  const frameAt = (i: number): Frame => {
    let f = frames.get(i);
    if (!f) {
      const p = baked.positions(i);
      const cut = ([a, b]: [number, number]) => p.subarray(3 * a, 3 * b);
      f = { dm: cut(dmRange), gas: cut(gasRange), gal: cut(galRange), rho: baked.rho(i)! };
      frames.set(i, f);
      if (frames.size > 4) frames.delete(frames.keys().next().value!);
    }
    return f;
  };
  const dm = new ParticleLayer({ count: dmRange[1] - dmRange[0], kind: 'dm', gain: BULLET_GAIN.dm });
  const gas = new ParticleLayer({ count: gasRange[1] - gasRange[0], kind: 'gas', gain: BULLET_GAIN.gas });
  const gal = new ParticleLayer({ count: galRange[1] - galRange[0], kind: 'star', color: STAR, size: 0.05, opacity: 0.7 });
  stage.scene.add(dm.points, gas.points, gal.points);
  const sorted = Float32Array.from(frameAt(0).rho).sort();
  const ref = sorted[Math.floor(sorted.length * 0.99)];
  const end = h.times[h.times.length - 1];
  let t = 0;
  let dark = 1;
  let light = 0;
  return {
    update(dt, alt) {
      // 13 s for the run, a pause on its end, then again.
      t += dt / 13;
      if (t > 1.35) {
        t = 0;
        light = 0;
      }
      light = smooth(light, t > 1.28 ? 0 : 1, dt, 4);
      dark = smooth(dark, alt ? 0 : 1, dt);
      const { i, j, mix } = baked.locate(Math.min(1, t) * end);
      const a = frameAt(i);
      const b = frameAt(j);
      dm.setFrames(a.dm, b.dm, mix);
      gas.setFrames(a.gas, b.gas, mix);
      gas.setRho(a.rho, b.rho, ref);
      gal.setFrames(a.gal, b.gal, mix);
      dm.setLight(Math.max(light * dark, 1e-4));
      gas.setLight(Math.max(light, 1e-4));
      gal.setLight(Math.max(light, 1e-4));
    },
    dispose() {
      dm.dispose();
      gas.dispose();
      gal.dispose();
    },
  };
}

const SPECS: Record<string, Spec> = {
  coma: {
    states: [tx('Karanlık maddeyle'), tx('Karanlık maddesiz')],
    note: tx('Canlandırma: aynı hızlar. Görünmez kütle (mavi) olmayınca küme dağılır.'),
    camera: [0, 0.5, 4.6],
    build: buildComa,
  },
  rotation: {
    states: [tx('Ölçülen dönüş'), tx('Beklenen dönüş')],
    note: tx('Canlandırma: disk gerçek hız eğrileriyle dönüyor; işaretli iki yıldızı izle. 1 s = 16 milyon yıl.'),
    camera: [0, 6.6, 9.4],
    build: buildRotation,
  },
  lensing: {
    states: [tx('Kütle var'), tx('Kütle yok')],
    note: tx('Canlandırma: kümenin kütlesi (mavi) arkadaki galaksilerin ışığını büküp yaylara çeviriyor. Işın izleme, ince mercek; Abell 1689’un kendisi değil.'),
    camera: [0, 0, 5],
    build: buildLensing,
  },
  bullet: {
    states: [tx('Kütleyi göster'), tx('Kütleyi gizle')],
    note: tx('Canlandırma: parçacık benzetimi. Turuncu gaz yavaşlar, mavi kütle galaksilerle yoluna devam eder. 1,2 milyar yıl ≈ 13 s.'),
    camera: [0, 0.5, 5.4],
    build: buildBullet,
  },
};

export const evidenceStates = (id: string): [string, string] => SPECS[id].states;
export const evidenceNote = (id: string): string => SPECS[id].note;

/** The moving picture of an evidence card: a small stage of its own beside the running map. */
export class EvidenceScene {
  private readonly stage: Stage;
  private live: Live | null = null;
  private alt = 0;
  private gone = false;
  private readonly watch: number;

  constructor(private readonly host: HTMLElement, id: string, onError: () => void) {
    const spec = SPECS[id];
    const stage = (this.stage = new Stage(host, { fov: 40, hold: false }));
    stage.camera.position.set(...spec.camera);
    // The card scrolls: turning by drag only.
    stage.controls.enableZoom = false;
    stage.controls.enablePan = false;
    stage.controls.minDistance = 0.1;
    stage.onUpdate((dt) => this.live?.update(dt, this.alt));
    Promise.resolve()
      .then(() => spec.build(stage))
      .then((live) => {
        if (this.gone) live.dispose();
        else this.live = live;
      })
      .catch((err) => {
        console.warn('[evidence]', err);
        if (!this.gone) onError();
      });
    this.watch = window.setInterval(() => this.sync(), 400);
    this.sync();
  }

  /** 0: as observed, 1: the alternative. */
  setState(alt: 0 | 1): void {
    this.alt = alt;
  }

  /** Runs only while it can be seen: not behind the film, the Local Group scene or another view. */
  private sync(): void {
    if (!this.host.isConnected) {
      this.dispose();
      return;
    }
    const seen = this.host.getClientRects().length > 0 && !document.hidden && !document.querySelector('.dm-film, .lg-scene, .dm-stage-full');
    if (seen) this.stage.start();
    else this.stage.stop();
  }

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    window.clearInterval(this.watch);
    this.live?.dispose();
    this.stage.dispose();
  }
}
