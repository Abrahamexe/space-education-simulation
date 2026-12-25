import { MathUtils, Mesh, Vector3, type BufferGeometry, type Group } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Loader } from '../core/Loader';
import { Random } from '../utils/random';
import { CelestialBody, irregularGeometry, type BodyDescriptor } from './CelestialBody';

/** Lumpy shapes shared out among the asteroids: seed and unevenness. */
const SHAPES = [
  { seed: 211, amplitude: 0.16 },
  { seed: 307, amplitude: 0.22 },
  { seed: 419, amplitude: 0.13 },
] as const;

const DESC = (): BodyDescriptor => ({
  id: 'flyby-rock',
  name: '',
  type: 'asteroid',
  radiusKm: { equatorial: 0.05, polar: 0.05 },
  render: {
    shader: 'procedural',
    style: 'cratered',
    orbitColor: [1, 1, 1],
    markerColor: [1, 1, 1],
    colorA: [0.2, 0.185, 0.17],
    colorB: [0.29, 0.265, 0.24],
    regionScale: 1.6,
    craterDensity: 0.55,
    craterScale: 3.4,
    relief: 0.9,
    rimBrightness: 0.12,
    lommel: 0.6,
    irregularity: SHAPES[0].amplitude,
    seed: SHAPES[0].seed,
  },
});

/**
 * The asteroid passing by, seen from close up. Nobody has seen their shapes: size is the one its brightness gives,
 * shape, craters and the way it lies are made up from its name (the card says so). One body serves them all.
 */
export class FlybyRock extends CelestialBody {
  private readonly shapes: (BufferGeometry | undefined)[] = [];
  private readonly pole = new Vector3(0, 1, 0);
  private turn = 0;

  constructor(world: Group, origin: FloatingOrigin, loader: Loader) {
    super(DESC(), world, origin, loader);
    this.shapes[0] = (this.lod.levels[0].object as Mesh).geometry;
    this.root.visible = false;
  }

  /** Becomes the asteroid of this name and diameter (m). */
  become(name: string, metres: number): void {
    (this as { name: string }).name = name;
    let h = 7;
    for (const c of name) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
    const rnd = new Random(h);
    const i = Math.floor(rnd.next() * SHAPES.length);
    this.shapes[i] ??= irregularGeometry(SHAPES[i].amplitude, SHAPES[i].seed);
    (this.lod.levels[0].object as Mesh).geometry = this.shapes[i]!;
    const [b, c] = [0.74 + 0.22 * rnd.next(), 0.66 + 0.24 * rnd.next()];
    this.body.scale.set(1, c, b);
    this.surfaceMaterial.uniforms.uSeed.value = 1 + rnd.next() * 40;
    const y = rnd.next() * 1.6 - 0.8;
    const a = rnd.next() * Math.PI * 2;
    this.pole.set(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
    this.turn = rnd.next() * 360;
    // The diameter is that of a ball as bright: the long axis is longer.
    this.desc.radiusKm.equatorial = this.desc.radiusKm.polar = metres / 2000 / Math.cbrt(b * c);
    this.applyScale();
  }

  /** Its place (absolute); null: not there. */
  put(at: Vector3 | null, sunKm: number): void {
    this.root.visible = !!at;
    if (!at) return;
    this.absolutePosition.copy(at);
    this.root.position.copy(at);
    this.sunDistanceKm = sunKm;
    this.updateOrientation();
  }

  get orbitPhase(): number {
    return 0;
  }

  /** The path's own dot marks it from afar. */
  protected override markerWeight(): number {
    return 0;
  }

  protected updatePosition(): void {
    // Set by put().
  }

  protected updateOrientation(): void {
    this.setOrientBasis(this.pole, Math.abs(this.pole.x) < 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1));
    this.spin.rotation.y = MathUtils.degToRad(this.turn);
  }
}
