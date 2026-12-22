import { AdditiveBlending, BackSide, Group, MathUtils, Matrix4, Mesh, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type PerspectiveCamera } from 'three';
import shapes from '../../data/generated/dwarfs.json';
import { StarDots } from './StarDots';

/**
 * Dwarf galaxies without a photograph, as what they are: a few hundred to millions of stars, loose and
 * see-through. Size, flattening, tilt on the sky, luminosity and metallicity are measured (McConnachie
 * 2012, data/generated/dwarfs.json); the stars follow a Plummer profile of that half-light radius.
 * Estimated: the depth along the line of sight and where each star stands.
 */
export interface DwarfShape {
  name: string;
  type: string;
  mv: number;
  rhPc: number;
  ell: number | null;
  pa: number | null;
  feh: number | null;
  /** The galaxy's id in the Local Group scene. */
  id?: string;
}

export const DWARFS: readonly DwarfShape[] = shapes;

/** How far out the glow is drawn, in half-light radii. */
const REACH = 5;

/** Solar luminosities (V band). */
export const dwarfLight = (mv: number): number => 10 ** (-0.4 * (mv - 4.83));

const sphere = new SphereGeometry(REACH, 32, 20);

/** The light of the stars too faint to see one by one: a Plummer sphere, summed exactly along the ray. */
function glowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uCam: { value: new Vector3() }, uTint: { value: new Vector3() }, uK: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vP;
      void main() {
        vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vP; uniform vec3 uCam; uniform vec3 uTint; uniform float uK;
      void main() {
        #include <logdepthbuf_fragment>
        vec3 rd = normalize(vP - uCam);
        float s = dot(uCam, rd);
        vec3 near = uCam - rd * s;
        float c = 1.0 + dot(near, near);
        // Column of (1 + r^2)^(-5/2) from the camera on; 1 through the centre.
        float I = (1.0 - s * (2.0 * s * s + 3.0 * c) / (2.0 * pow(c + s * s, 1.5))) * 0.5 / (c * c);
        float edge = 1.0 / float(${((1 + REACH * REACH) ** 2).toFixed(1)});
        vec3 col = uTint * max(I - edge, 0.0) * uK;
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    side: BackSide,
    blending: AdditiveBlending,
  });
}

/** Repeatable random numbers. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** x, y, z (pc; west, north, towards us), colour and brightness of each drawn star. */
function starsOf(d: DwarfShape, axes: Vector3): number[][] {
  let seed = 7;
  for (const ch of d.name) seed = Math.imul(seed, 31) + ch.charCodeAt(0);
  const rnd = random(seed);
  const n = Math.round(MathUtils.clamp(40 * dwarfLight(d.mv) ** 0.3, 90, 4500));
  // Still forming stars: some are young and blue, in a few loose groups near the middle.
  const young = d.type.includes('Irr') ? (d.type.includes('dSph') ? 0.05 : 0.16) : 0;
  const groups = Array.from({ length: 5 }, () => [rnd() * 1.6 - 0.8, rnd() * 1.6 - 0.8, rnd() * 1.6 - 0.8]);
  // Metal-poor giants are less red.
  const red = MathUtils.clamp(((d.feh ?? -1.8) + 2.6) / 1.6, 0, 1);
  const out: number[][] = [];
  while (out.length < n) {
    const r = 1 / Math.sqrt(Math.max(rnd(), 1e-6) ** (-2 / 3) - 1);
    if (r > REACH * 0.9) continue;
    const z = rnd() * 2 - 1;
    const a = rnd() * 2 * Math.PI;
    const s = Math.sqrt(1 - z * z);
    let p = [r * s * Math.cos(a), r * s * Math.sin(a), r * z];
    let b = 0.02 + 0.5 * rnd() ** 7;
    let c: number[];
    if (rnd() < young) {
      const g = groups[Math.floor(rnd() * groups.length)];
      p = g.map((v, i) => v + p[i] * 0.16);
      b = 0.05 + 0.6 * rnd() ** 5;
      c = [0.62, 0.76, 1];
    } else if (rnd() < 0.14) c = [0.78, 0.86, 1];
    else {
      const k = rnd();
      c = [1, 0.88 - 0.14 * k - 0.1 * red, 0.74 - 0.26 * k - 0.16 * red];
    }
    out.push([p[0] * axes.x, p[1] * axes.y, p[2] * axes.z, ...c, b]);
  }
  return out;
}

/** One dwarf; its stars are made the first time it is near. */
class Dwarf {
  readonly group = new Group();
  k = 0;
  private readonly body = new Group();
  private readonly glow: Mesh<SphereGeometry, ShaderMaterial>;
  private dots: StarDots | null = null;
  private readonly axes: Vector3;
  private readonly inv = new Matrix4();

  constructor(readonly shape: DwarfShape, private readonly unit: number) {
    const q = 1 - (shape.ell ?? 0);
    this.axes = new Vector3(shape.rhPc, shape.rhPc * q, shape.rhPc * Math.sqrt(q));
    // Major axis: position angle from north through east (x is west).
    this.body.rotation.z = Math.PI / 2 + MathUtils.degToRad(shape.pa ?? 0);
    this.glow = new Mesh(sphere, glowMaterial());
    this.glow.scale.copy(this.axes);
    this.glow.frustumCulled = false;
    this.glow.renderOrder = 3;
    // Mean surface brightness inside the half-light radius (mag/arcsec²), its range narrowed for the eye.
    const mu = shape.mv + 2.5 * Math.log10(2 * Math.PI * shape.rhPc ** 2 * q) + 21.572;
    this.light = MathUtils.clamp(0.34 * 10 ** (-0.13 * (mu - 24)), 0.03, 0.6);
    const blue = shape.type.includes('Irr') ? 1 : 0;
    this.glow.material.uniforms.uTint.value.set(1 - 0.12 * blue, 0.88 + 0.02 * blue, 0.72 + 0.2 * blue);
    this.body.add(this.glow);
    this.group.add(this.body);
    this.group.scale.setScalar(unit);
    this.group.visible = false;
  }

  private readonly light: number;

  update(camera: PerspectiveCamera, scale: number, gain: number): void {
    const r = this.shape.rhPc * this.unit;
    const px = (2 * r * scale) / Math.max(camera.position.distanceTo(this.group.position), 1e-12);
    this.k = MathUtils.smoothstep(px, 3, 14);
    const on = this.k * gain;
    this.group.visible = on > 0.003;
    if (!this.group.visible) return;
    if (!this.dots) {
      this.dots = new StarDots(starsOf(this.shape, this.axes), 9, r * 3);
      this.body.add(this.dots.points);
    }
    this.group.updateMatrixWorld(true);
    const u = this.glow.material.uniforms;
    u.uCam.value.copy(camera.position).applyMatrix4(this.inv.copy(this.glow.matrixWorld).invert());
    u.uK.value = this.light * on;
    this.dots.update(camera, on);
  }

  dispose(): void {
    this.glow.material.dispose();
    this.dots?.points.geometry.dispose();
    this.dots?.points.material.dispose();
  }
}

/** All of them in one scene. */
export class DwarfStars {
  readonly group = new Group();
  private readonly items: Dwarf[] = [];
  private readonly byName = new Map<string, Dwarf>();

  /** `unit`: scene units per parsec; `place`: where a dwarf is and how the sky lies there (west, north, towards us), or null. */
  constructor(unit: number, place: (d: DwarfShape) => { position: Vector3; facing: Quaternion } | null) {
    for (const s of DWARFS) {
      const at = place(s);
      if (!at) continue;
      const d = new Dwarf(s, unit);
      d.group.position.copy(at.position);
      d.group.quaternion.copy(at.facing);
      this.group.add(d.group);
      this.items.push(d);
      this.byName.set(s.name, d);
    }
  }

  /** 0..1: how far the dwarf called `name` is drawn as stars (a point on the map gives way by as much). */
  amount(name: string): number {
    return this.byName.get(name)?.k ?? 0;
  }

  /** `scale`: device px per unit at distance 1. */
  update(camera: PerspectiveCamera, scale: number, gain: number): boolean {
    let any = false;
    for (const d of this.items) {
      d.update(camera, scale, gain);
      any ||= d.group.visible;
    }
    return any;
  }

  /** For the points' sizes: every star material in use. */
  scaled(scale: number): void {
    this.group.traverseVisible((o) => {
      const u = (o as Mesh<SphereGeometry, ShaderMaterial>).material?.uniforms?.uScale;
      if (u) u.value = scale;
    });
  }

  dispose(): void {
    for (const d of this.items) d.dispose();
  }
}
