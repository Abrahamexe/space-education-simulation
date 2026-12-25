import {
  AdditiveBlending,
  Color,
  Group,
  MathUtils,
  Mesh,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
  type PerspectiveCamera,
} from 'three';
import surfaceVert from '../../shaders/deepsky/star.vert?raw';
import surfaceFrag from '../../shaders/deepsky/star.frag?raw';
import coronaVert from '../../shaders/deepsky/corona.vert?raw';
import coronaFrag from '../../shaders/deepsky/starcorona.frag?raw';
import { SUN_VISUAL as V } from '../../config/visual';
import { Random } from '../../utils/random';
import { temperatureColor } from './common';

const SPHERE = new SphereGeometry(1, 160, 112);
const QUAD = new PlaneGeometry(2, 2);
const FL = V.flares;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * How a star looks up close, by type (star.frag, starcorona.frag):
 *  - dwarf: red dwarf, a flare star (Proxima, TRAPPIST-1): large starspots, frequent strong flares;
 *  - sunlike: granulation, spot groups, a rayed corona;
 *  - giant: red supergiant (Betelgeuse, UY Scuti): a few huge convection cells, lumpy, shedding gas;
 *  - hot: hot star (Sirius A, R136a1): radiative envelope, smooth, a thin wind;
 *  - white: white dwarf: a small, dense, featureless globe;
 *  - brown: brown dwarf (Luhman 16, WISE 0855): no fusion, dim, banded clouds, no corona.
 */
export type StarKind = 'dwarf' | 'sunlike' | 'giant' | 'hot' | 'white' | 'brown';

export function starKind(tempK: number, radiusSun: number, supergiant: boolean): StarKind {
  if (supergiant) return 'giant';
  // The size of a planet and hotter than any brown dwarf.
  if (radiusSun < 0.03 && tempK > 3000) return 'white';
  if (tempK >= 7600) return 'hot';
  // Below ~2300 K (L and T types) nothing fuses: a brown dwarf.
  if (tempK < 2300) return 'brown';
  if (tempK < 3900 && radiusSun < 0.7) return 'dwarf';
  // Red and orange giants: few, large cells as well.
  if (tempK < 5000 && radiusSun > 15) return 'giant';
  return 'sunlike';
}

const KIND_INDEX: Record<StarKind, number> = { giant: 0, sunlike: 1, dwarf: 2, hot: 3, white: 4, brown: 5 };

interface Look {
  brightness: number;
  flareEvery: [number, number];
  flareIntensity: number;
  flareSize: number;
  corona: number;
  coronaExtent: number;
  /** How far a giant's cells push it out of round (fraction of the radius). */
  lump: number;
  /** Visual rotation period (real seconds). */
  spinS: number;
}

const LOOKS: Record<StarKind, Look> = {
  sunlike: { brightness: 1.0, flareEvery: [FL.intervalMin, FL.intervalMax], flareIntensity: 2.2, flareSize: 0.07, corona: 1, coronaExtent: 5, lump: 0, spinS: 120 },
  dwarf: { brightness: 1.1, flareEvery: [3, 8], flareIntensity: 3, flareSize: 0.13, corona: 1, coronaExtent: 4.5, lump: 0, spinS: 60 },
  giant: { brightness: 1.25, flareEvery: [1e6, 1e6], flareIntensity: 0, flareSize: 0.1, corona: 1, coronaExtent: 5, lump: 0.055, spinS: 900 },
  brown: { brightness: 0.9, flareEvery: [60, 120], flareIntensity: 0.3, flareSize: 0.06, corona: 1, coronaExtent: 1.6, lump: 0, spinS: 30 },
  hot: { brightness: 1.0, flareEvery: [1e6, 1e6], flareIntensity: 0, flareSize: 0.05, corona: 1, coronaExtent: 4.5, lump: 0, spinS: 40 },
  white: { brightness: 1.0, flareEvery: [1e6, 1e6], flareIntensity: 0, flareSize: 0.05, corona: 1, coronaExtent: 5, lump: 0, spinS: 40 },
};

/** The colour of a temperature, deepened below ~7000 K so that a surface has room for lighter and darker parts. */
function starTint(tempK: number): Color {
  const c = temperatureColor(tempK);
  const k = tempK < 5700 ? MathUtils.lerp(1.9, 3.3, MathUtils.smoothstep(tempK, 3800, 5600)) : MathUtils.lerp(3.3, 1, MathUtils.smoothstep(tempK, 5700, 7800));
  return c.setRGB(c.r ** k, c.g ** k, c.b ** k);
}

interface Flare {
  dir: Vector3;
  age: number;
}

/**
 * A star up close (galaxy view, lab): its surface, corona and flares, by type and temperature. Lives
 * in a parent group in AU; `radiusAu` scales the unit-sphere parts. Its spin axis is the group's +Y.
 */
export class AnimatedStar {
  readonly group = new Group();
  readonly surface: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly spin = new Group();
  /** Pulsating variables: current radius and light relative to the mean (see pulse()). */
  private radiusFactor = 1;
  private baseBrightness = 1;
  private readonly corona: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly look: Look;
  private readonly rng: Random;
  private readonly flares: Flare[] = [];
  private nextFlareIn: number;
  /** Turns made (fraction). */
  private turned = 0;
  private readonly tmp = new Vector3();
  private readonly tmp2 = new Vector3();
  private readonly tmpQ = new Quaternion();
  private readonly axisW = new Vector3();
  private readonly bursts = [new Vector4(), new Vector4()];

  constructor(
    private readonly radiusAu: number,
    private readonly auToView: number,
    tempK: number,
    readonly kind: StarKind,
    seed: number,
    /** Spun flat: polar over equatorial radius (Vega 0.89). */
    private readonly squash = 1,
  ) {
    const L = (this.look = LOOKS[kind]);
    this.rng = new Random(seed);
    this.nextFlareIn = this.rng.range(1, L.flareEvery[1]);
    const tint = starTint(tempK);
    const defines = { KIND: KIND_INDEX[kind] };
    const uSeed = { value: (seed % 89) * 0.37 };
    this.spin.scale.set(radiusAu, radiusAu * squash, radiusAu);
    this.group.add(this.spin);

    this.surface = new Mesh(
      SPHERE,
      new ShaderMaterial({
        vertexShader: surfaceVert,
        fragmentShader: surfaceFrag,
        defines,
        uniforms: {
          uTime: { value: 0 },
          uBrightness: { value: L.brightness },
          uFade: this.fade,
          uTint: { value: tint },
          uSeed,
          uLump: { value: L.lump },
          // von Zeipel: gravity, and with it the light, falls towards a flattened star's equator.
          uGravity: { value: Math.min(0.65, (1 - squash) * 4.5) },
          uFlares: { value: Array.from({ length: FL.maxActive }, () => new Vector4()) },
          uFlareSize: { value: L.flareSize },
          uFlareIntensity: { value: L.flareIntensity },
          uFlareColor: { value: new Color(1, 0.86, 0.78) },
        },
      }),
    );
    this.surface.frustumCulled = false;
    this.baseBrightness = L.brightness;
    this.spin.add(this.surface);

    this.corona = new Mesh(
      QUAD,
      new ShaderMaterial({
        vertexShader: coronaVert,
        fragmentShader: coronaFrag,
        defines,
        uniforms: {
          uTime: { value: 0 },
          uAxis: { value: this.axisW },
          uExtent: { value: L.coronaExtent },
          uLimbRadius: { value: 1 },
          uIntensity: { value: L.corona },
          uPuff: { value: 1 },
          uFade: this.fade,
          uSwirl: { value: 0 },
          uBreath: { value: 1 },
          uSeed,
          uSquash: { value: squash },
          uTint: { value: tint },
          uBurst: { value: this.bursts },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.corona.frustumCulled = false;
    this.corona.renderOrder = 10;
    this.group.add(this.corona);
  }

  private readonly fade = { value: 1 };

  /** Its clouds are drawn by the scene it stands in. */
  hidePuffs(): void {
    this.corona.material.uniforms.uPuff.value = 0;
  }

  /** For a star that changes with age: its temperature, and how far this kind of surface shows (1: alone). */
  become(tempK: number, fade: number): void {
    (this.surface.material.uniforms.uTint.value as Color).copy(starTint(tempK));
    this.fade.value = fade;
    this.group.visible = fade > 0.003;
    // Always: another setting would be another shader, compiled in the middle of the change.
    this.surface.material.transparent = true;
  }

  private lastElapsed = -1;

  /** A pulsating variable's swing: radius and surface light as fractions of the mean. */
  pulse(radiusFactor: number, lightFactor: number): void {
    this.radiusFactor = radiusFactor;
    const r = this.radiusAu * radiusFactor;
    this.spin.scale.set(r, r * this.squash, r);
    this.surface.material.uniforms.uBrightness.value = this.baseBrightness * lightFactor;
  }

  /**
   * Per frame. `elapsed` is the galaxy view's animation clock (stops when
   * paused); the step is taken from it, not from the sped-up orbit time.
   * `simDt` 0: the real speed, at which no star is seen to turn.
   */
  update(simDt: number, elapsed: number, camera: PerspectiveCamera): void {
    const L = this.look;
    const dt = this.lastElapsed < 0 ? 0 : Math.min(Math.max(elapsed - this.lastElapsed, 0), 0.1);
    this.lastElapsed = elapsed;
    if (simDt > 0) this.turned = (this.turned + dt / L.spinS) % 1;
    this.spin.rotation.y = this.turned * Math.PI * 2;
    this.surface.material.uniforms.uTime.value = elapsed;

    // View-dependent parts, camera-relative.
    this.group.updateMatrixWorld(true);
    const center = this.tmp.setFromMatrixPosition(this.group.matrixWorld);
    const rView = this.radiusAu * this.radiusFactor * this.auToView;
    const dist = center.distanceTo(camera.position);
    const k = Math.min(rView / Math.max(dist, 1e-30), 0.999);
    const cu = this.corona.material.uniforms;
    cu.uLimbRadius.value = rView / Math.sqrt(1 - k * k);
    cu.uTime.value = elapsed;
    cu.uSwirl.value = (elapsed * V.corona.swirlSpeed) % (Math.PI * 2);
    cu.uBreath.value = 1 + V.corona.breathAmp * Math.sin((elapsed * Math.PI * 2) / V.corona.breathPeriodS);
    this.axisW.set(0, 1, 0).transformDirection(this.spin.matrixWorld);

    this.spin.getWorldQuaternion(this.tmpQ).invert();
    const localView = this.tmp2.copy(camera.position).sub(center).applyQuaternion(this.tmpQ).normalize();
    this.updateFlares(dt, localView);
    this.spin.getWorldQuaternion(this.tmpQ);
    const slots = this.surface.material.uniforms.uFlares.value as Vector4[];
    this.bursts.forEach((b, i) => {
      const d = this.tmp2.set(slots[i].x, slots[i].y, slots[i].z).applyQuaternion(this.tmpQ);
      b.set(d.x, d.y, d.z, slots[i].w * Math.min(1, L.flareIntensity));
    });
  }

  private updateFlares(dt: number, localView: Vector3): void {
    const L = this.look;
    const slots = this.surface.material.uniforms.uFlares.value as Vector4[];
    for (let i = this.flares.length - 1; i >= 0; i--) {
      this.flares[i].age += dt;
      if (this.flares[i].age > FL.riseS + FL.decayS * 4) this.flares.splice(i, 1);
    }
    this.nextFlareIn -= dt;
    if (this.nextFlareIn <= 0 && !reducedMotion()) {
      this.nextFlareIn = this.rng.range(L.flareEvery[0], L.flareEvery[1]);
      if (this.flares.length < FL.maxActive) {
        for (let t = 0; t < 12; t++) {
          const lat = MathUtils.degToRad(this.rng.range(5, 40)) * (this.rng.next() < 0.5 ? -1 : 1);
          const lon = this.rng.range(0, Math.PI * 2);
          const v = new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
          if (v.dot(localView) > FL.minFacing) {
            this.flares.push({ dir: v, age: 0 });
            break;
          }
        }
      }
    }
    for (let i = 0; i < slots.length; i++) {
      const fl = this.flares[i];
      if (!fl) {
        slots[i].w = 0;
        continue;
      }
      const rise = Math.min(1, fl.age / FL.riseS);
      const env = fl.age < FL.riseS ? 1 - Math.pow(1 - rise, 3) : Math.exp(-(fl.age - FL.riseS) / FL.decayS);
      slots[i].set(fl.dir.x, fl.dir.y, fl.dir.z, env);
    }
  }
}
