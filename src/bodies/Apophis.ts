import { MathUtils, Vector3, type Group } from 'three';
import apophisData from '../data/generated/apophis.json';
import { JD_J2000 } from '../config/astro';
import { scale } from '../core/scale';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Loader } from '../core/Loader';
import { ECLIPTIC_TO_SCENE } from '../physics/frames';
import {
  OsculatingOrbit,
  type OrbitModel,
  type OrbitalElements,
  type OsculatingElementsData,
} from '../physics/orbits';
import { smallBodyOrbit } from '../physics/theory';
import { Planet, type HeliocentricBodyData } from './Planet';

interface ApophisData {
  before: OsculatingElementsData;
  after: OsculatingElementsData;
  closestJd: number;
  closestKm: number;
  geocentric: { t0: number; step: number; r: number[] };
}

const DATA = apophisData as unknown as ApophisData;
/** Days at each end of the geocentric table over which the two mappings blend. */
const BLEND_DAYS = 1.5;

/**
 * Two osculating ellipses joined at the 2029 encounter: Earth's pull turns
 * Apophis's orbit from an Aten (a < 1 AU) into an Apollo (a > 1 AU).
 */
class EncounterOrbit implements OrbitModel {
  private readonly before = smallBodyOrbit('apophis', DATA.before)!;
  private readonly after = new OsculatingOrbit(DATA.after);
  private readonly switchDays = DATA.closestJd - JD_J2000;
  elements(d: number, out?: OrbitalElements): OrbitalElements {
    return (d < this.switchDays ? this.before : this.after).elements(d, out);
  }
}

/**
 * 99942 Apophis. Away from 2029 it is an ordinary small body on its
 * ellipse; for ±6 days around the 13 April 2029 pass it follows JPL's
 * geocentric positions, drawn about the Earth through the moons' distance
 * curve, so that in the compressed scale it still passes inside the drawn
 * Moon's orbit and just outside the drawn Earth.
 */
export class Apophis extends Planet {
  private readonly geo = DATA.geocentric;
  private readonly geoStart = DATA.geocentric.t0;
  private readonly geoEnd = DATA.geocentric.t0 + (DATA.geocentric.r.length / 3 - 1) * DATA.geocentric.step;
  private readonly g = new Vector3();
  private readonly h = new Vector3();

  constructor(
    data: HeliocentricBodyData,
    private readonly earth: Planet,
    world: Group,
    origin: FloatingOrigin,
    loader: Loader,
  ) {
    super(data, new EncounterOrbit(), world, origin, loader);
  }

  /** Geocentric ecliptic position (km) from the table, linear between 10-minute samples. */
  private geocentricKm(jd: number, out: Vector3): Vector3 {
    const { r, step } = this.geo;
    const n = r.length / 3;
    const x = MathUtils.clamp((jd - this.geoStart) / step, 0, n - 1);
    const i = Math.min(Math.floor(x), n - 2);
    const f = x - i;
    const a = i * 3;
    return out.set(
      r[a] + (r[a + 3] - r[a]) * f,
      r[a + 1] + (r[a + 4] - r[a + 1]) * f,
      r[a + 2] + (r[a + 5] - r[a + 2]) * f,
    );
  }

  /** 0 outside the table, 1 well inside it. */
  private weight(jd: number): number {
    if (jd <= this.geoStart || jd >= this.geoEnd) return 0;
    return Math.min(
      MathUtils.smoothstep(jd, this.geoStart, this.geoStart + BLEND_DAYS),
      1 - MathUtils.smoothstep(jd, this.geoEnd - BLEND_DAYS, this.geoEnd),
    );
  }

  override trueHelioKm(out: Vector3): Vector3 {
    const jd = this.jdNow;
    if (this.weight(jd) <= 0) return super.trueHelioKm(out);
    this.earth.trueHelioKm(out);
    return out.add(this.geocentricKm(jd, this.g));
  }

  private jdNow = JD_J2000;

  /** Distance from the Earth's centre (km): JPL's table in the encounter window, else the two ellipses. */
  get earthDistanceKm(): number {
    if (this.weight(this.jdNow) > 0) return this.geocentricKm(this.jdNow, this.g).length();
    return this.trueHelioKm(this.g).sub(this.earth.trueHelioKm(this.h)).length();
  }

  protected override updatePosition(d: number): void {
    super.updatePosition(d);
    const jd = d + JD_J2000;
    this.jdNow = jd;
    const w = this.weight(jd);
    if (w <= 0) return;
    // About the Earth, like a moon: true direction, distance through the satellite curve.
    const g = this.geocentricKm(jd, this.g);
    const km = g.length();
    const p = this.h.copy(g).applyMatrix3(ECLIPTIC_TO_SCENE).normalize().multiplyScalar(scale.satelliteDistance(km, this.earth.radiusKm));
    p.add(this.earth.getAbsolutePosition(this.tmp2));
    this.absolutePosition.lerp(p, w);
    // True heliocentric distance for lighting.
    this.earth.trueHelioKm(this.tmp3);
    this.sunDistanceKm = this.tmp3.add(g).length();
  }
}
