import { AdditiveBlending, Color, DoubleSide, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { PC_PER_LY } from '../../config/galaxy';
import { equatorialToScene } from '../../physics/frames';
import { bvToKelvin } from '../../surface/astro';
import { blackbodyLinear, saturate } from '../../utils/color';
import { Lights } from './Lights';
import { SpaceLines } from './SpaceLines';

export interface NearbyStar {
  name: string;
  at: Vector3;
  /** Light years. */
  ly: number;
  vmag: number;
  planets: number;
  /** Its small planets lit about as much as the Earth. */
  temperate: readonly string[];
  color: Color;
  px: number;
}

const VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-p.xyz);
  gl_Position = projectionMatrix * p;
}`;
/** A shell of light: thin where it is looked through, bright at its edge. */
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uLight;
varying vec3 vN;
varying vec3 vV;
void main() {
  float c = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - c, 5.0) * smoothstep(0.0, 0.05, c);
  gl_FragColor = vec4(uColor * (rim * 0.85 + 0.012) * uLight, 1.0);
}`;

/** Distances marked by rings on the plane of the Earth's equator (light years). */
export const RINGS = [10, 25, 50, 100, 150];

/** The light that left the Earth on a day, as the sphere it has grown to, among the stars it has passed. */
export class LightSphere {
  readonly group = new Group();
  stars: NearbyStar[] = [];
  private lights: Lights | null = null;
  private readonly rings = new SpaceLines(RINGS.length * 128);
  private readonly shell: Mesh<SphereGeometry, ShaderMaterial>;
  private loading: Promise<void> | null = null;
  private shown = -1;

  constructor() {
    this.group.name = 'light-sphere';
    this.group.visible = false;
    this.shell = new Mesh(
      new SphereGeometry(1, 160, 100),
      new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uColor: { value: new Color('#8fd0ff') }, uLight: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, blending: AdditiveBlending }),
    );
    this.shell.frustumCulled = false;
    this.shell.renderOrder = 6;
    this.group.add(this.shell, this.rings.mesh);
    const x = equatorialToScene(0, 0);
    const y = equatorialToScene(90, 0);
    const a = new Vector3();
    const b = new Vector3();
    const on = (out: Vector3, r: number, t: number) => out.set(0, 0, 0).addScaledVector(x, r * Math.cos(t)).addScaledVector(y, r * Math.sin(t));
    for (const ly of RINGS)
      for (let i = 0; i < 128; i++) this.rings.add(on(a, ly * PC_PER_LY, (i / 128) * Math.PI * 2), on(b, ly * PC_PER_LY, ((i + 1) / 128) * Math.PI * 2), { color: '#7d8da6', alpha: 0.2, width: 1 });
    this.rings.commit();
  }

  ready(): Promise<void> {
    return (this.loading ??= this.load().catch((e) => {
      this.loading = null;
      throw e;
    }));
  }

  private async load(): Promise<void> {
    const r = await fetch(`${import.meta.env.BASE_URL}data/stars/nearby.json`);
    if (!r.ok) throw new Error(`${r.status} nearby.json`);
    const data = (await r.json()) as { stars: [number, number, number, number, number, string, number?, string[]?][] };
    const [x, y, z] = [equatorialToScene(0, 0), equatorialToScene(90, 0), equatorialToScene(0, 90)];
    this.stars = data.stars.map(([a, b, c, vmag, bv, name, planets = 0, temperate = []]) => {
      const at = new Vector3().addScaledVector(x, a).addScaledVector(y, b).addScaledVector(z, c);
      const color = blackbodyLinear(bvToKelvin(bv), new Color());
      saturate(color, 1.25);
      const d = at.length();
      const abs = vmag - 5 * Math.log10(d / 10);
      return { name, at, ly: d / PC_PER_LY, vmag, planets, temperate, color, px: Math.min(34, Math.max(5, 23 - abs * 1.5)) };
    });
    this.lights = new Lights(this.stars.length + 1);
    this.group.add(this.lights.points);
  }

  show(on: boolean): void {
    this.group.visible = on;
    this.shown = -1;
  }

  /** The sphere `ly` light years across its radius: stars inside are lit, those just reached flare. */
  setRadius(ly: number): void {
    if (!this.lights || Math.abs(ly - this.shown) < 0.004) return;
    this.shown = ly;
    this.shell.visible = ly > 0.02;
    this.shell.scale.setScalar(Math.max(ly, 0.01) * PC_PER_LY);
    // Thousands of stars in a large sphere would run together into one glare.
    const thin = Math.min(1, Math.sqrt(38 / Math.max(ly, 1)));
    this.stars.forEach((s, i) => {
      const past = ly - s.ly;
      const flare = past >= 0 ? Math.exp(-past / 2.5) : 0;
      this.lights!.set(i, s.at, s.color, s.px * (0.35 + 0.65 * thin) * (1 + flare * 0.9), past >= 0 ? 0.75 * thin + flare * thin : 0.16);
    });
    this.lights.set(this.stars.length, SUN, SUN_COLOR, 24, 1);
    this.lights.commit();
  }

  within(ly: number): number {
    // Nearest first.
    let [a, b] = [0, this.stars.length];
    while (a < b) {
      const m = (a + b) >> 1;
      if (this.stars[m].ly <= ly) a = m + 1;
      else b = m;
    }
    return a;
  }
}

const SUN = new Vector3();
const SUN_COLOR = new Color('#ffd98a');
