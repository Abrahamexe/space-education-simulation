import * as A from 'astronomy-engine';

/**
 * Sky positions for the surface view, from astronomy-engine (Don Cross, MIT): VSOP87-based planets,
 * a truncated ELP/MPP02 Moon, IAU 2006 precession + IAU 2000B nutation, aberration and topocentric
 * parallax — about one arcminute. Pure maths, no Three.js; tested in node.
 *
 * Frames:
 *   EQJ  equatorial J2000 (catalogue frame of the stars)
 *   HOR  local horizon: x = north, y = west, z = zenith (astronomy-engine's convention)
 *   view the surface scene: x = east, y = zenith, z = south (right-handed, three.js "y up")
 */

export type Vec3 = [number, number, number];
/** Row-major 3×3. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export interface Site {
  latDeg: number;
  lonDeg: number;
  heightM: number;
}

export const SKY_BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Earth'] as const;
export type SkyBodyId = (typeof SKY_BODIES)[number];

/** Mean radii (km) for the apparent angular size. */
export const BODY_RADIUS_KM: Record<SkyBodyId, number> = {
  Sun: 695_700,
  Moon: 1_737.4,
  Mercury: 2_439.7,
  Venus: 6_051.8,
  Mars: 3_389.5,
  Jupiter: 69_911,
  Saturn: 58_232,
  Uranus: 25_362,
  Neptune: 24_622,
  Earth: 6_371,
};

const KM_PER_AU = 149_597_870.7;
const DEG = Math.PI / 180;

export function observer(site: Site): A.Observer {
  return new A.Observer(site.latDeg, site.lonDeg, site.heightM);
}

/** EQJ → view rotation at `date` for `site` (precession, nutation, Earth rotation, the horizon). */
export function eqjToView(date: Date, site: Site): Mat3 {
  const r = A.Rotation_EQJ_HOR(date, observer(site)).rot;
  // astronomy-engine applies rot as out_i = Σ_j rot[j][i] · v_j, so HOR = Rᵀ-layout: H[i][j] = rot[j][i].
  const H = (i: number, j: number) => r[j][i];
  // view rows = (−HOR.y, HOR.z, −HOR.x)
  return [
    -H(1, 0), -H(1, 1), -H(1, 2),
    H(2, 0), H(2, 1), H(2, 2),
    -H(0, 0), -H(0, 1), -H(0, 2),
  ];
}

export function mulMat3Vec(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

/** Unit vector of RA/Dec (radians) in an equatorial frame. */
export function radecToVec(ra: number, dec: number): Vec3 {
  const c = Math.cos(dec);
  return [c * Math.cos(ra), c * Math.sin(ra), Math.sin(dec)];
}

/** Altitude (deg) of a view-frame direction, and azimuth (deg, from north through east). */
export function altAz(v: Vec3): { alt: number; az: number } {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  const alt = Math.asin(Math.max(-1, Math.min(1, v[1] / len))) / DEG;
  // north = −z, east = +x
  let az = Math.atan2(v[0], -v[2]) / DEG;
  if (az < 0) az += 360;
  return { alt, az };
}

/** View-frame unit vector from altitude / azimuth (deg). */
export function fromAltAz(alt: number, az: number): Vec3 {
  const ca = Math.cos(alt * DEG);
  return [ca * Math.sin(az * DEG), Math.sin(alt * DEG), -ca * Math.cos(az * DEG)];
}

/**
 * Atmospheric refraction (deg) for an airless altitude `h` (deg): Saemundsson 1986, standard
 * 10 °C and 1010 hPa; 34′ at the horizon. Held at the −1° value below that (the sky is under the
 * ground there anyway). The same formula runs in the star shader.
 */
export function refraction(h: number): number {
  const hh = Math.max(h, -1);
  return 1.02 / Math.tan((hh + 10.3 / (hh + 5.11)) * DEG) / 60;
}

/** Raise a view-frame direction by refraction (in place, returns it). */
export function refract(v: Vec3): Vec3 {
  const { alt, az } = altAz(v);
  if (alt < -2) return v;
  const r = fromAltAz(alt + refraction(alt), az);
  v[0] = r[0];
  v[1] = r[1];
  v[2] = r[2];
  return v;
}

/** Relative air mass at airless altitude `h` (deg): Kasten & Young 1989. */
export function airmass(h: number): number {
  const hh = Math.max(h, 0);
  return 1 / (Math.sin(hh * DEG) + 0.50572 * Math.pow(hh + 6.07995, -1.6364));
}

export interface BodyState {
  id: SkyBodyId;
  /** Topocentric direction in the view frame, refracted. */
  dir: Vec3;
  /** Same, without refraction (for the sky's light sources). */
  geomDir: Vec3;
  alt: number;
  az: number;
  /** Topocentric J2000 RA (hours) and Dec (deg). */
  ra: number;
  dec: number;
  distKm: number;
  /** Apparent angular radius (rad). */
  radius: number;
  /** Visual magnitude (Sun −26.7, the Moon by phase). */
  mag: number;
  /** Illuminated fraction 0…1. */
  phase: number;
  /** Direction body → Sun in the view frame (unit; lights the disc). */
  sunward: Vec3;
  /** Body's north pole and prime meridian in the view frame (orients the texture). */
  pole: Vec3;
  meridian: Vec3;
}

/** Everything the surface view needs for one instant and place. */
export interface SkyState {
  date: Date;
  site: Site;
  eqjToView: Mat3;
  bodies: Record<SkyBodyId, BodyState>;
  /** The world stood on: under the feet, not in the sky. */
  home: 'Earth' | 'Moon' | 'Mars';
  /** Local sidereal time (hours). */
  lst: number;
}

/** The world stood on, kept out of its own sky. */
export function underfoot(id: SkyBodyId): BodyState {
  return { id, dir: [0, -1, 0], geomDir: [0, -1, 0], alt: -90, az: 0, ra: 0, dec: 0, distKm: BODY_RADIUS_KM[id], radius: 1e-6, mag: 99, phase: 0, sunward: [0, 1, 0], pole: [0, 1, 0], meridian: [0, 0, -1] };
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function norm(a: Vec3): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** Body orientation (IAU WGCCRE via astronomy-engine): pole and prime meridian in EQJ. */
export function axisEqj(body: A.Body, date: Date): { pole: Vec3; meridian: Vec3 } {
  const ax = A.RotationAxis(body, date);
  const pole = norm([ax.north.x, ax.north.y, ax.north.z]);
  // Ascending node of the body's equator on the J2000 equator, then the prime meridian W east of it.
  const node = norm(cross([0, 0, 1], pole));
  const east = cross(pole, node);
  const w = ax.spin * DEG;
  const meridian: Vec3 = [
    node[0] * Math.cos(w) + east[0] * Math.sin(w),
    node[1] * Math.cos(w) + east[1] * Math.sin(w),
    node[2] * Math.cos(w) + east[2] * Math.sin(w),
  ];
  return { pole, meridian };
}

/** Positions of the Sun, Moon and planets for `date` at `site`. */
export function computeSky(date: Date, site: Site): SkyState {
  const obs = observer(site);
  const m = eqjToView(date, site);
  const topo = new Map<SkyBodyId, Vec3>();
  const eq = new Map<SkyBodyId, A.EquatorialCoordinates>();
  for (const id of SKY_BODIES) {
    if (id === 'Earth') continue;
    const e = A.Equator(A.Body[id], date, obs, false, true);
    eq.set(id, e);
    topo.set(id, [e.vec.x, e.vec.y, e.vec.z]); // AU, EQJ, topocentric
  }
  const sunEqj = topo.get('Sun')!;
  const bodies = {} as Record<SkyBodyId, BodyState>;
  for (const id of SKY_BODIES) {
    if (id === 'Earth') {
      bodies.Earth = underfoot('Earth');
      continue;
    }
    const e = eq.get(id)!;
    const v = topo.get(id)!;
    const geomDir = norm(mulMat3Vec(m, v));
    const dir = refract([...geomDir] as Vec3);
    const { alt, az } = altAz(dir);
    const distKm = e.dist * KM_PER_AU;
    let mag: number;
    let phase = 1;
    if (id === 'Sun') mag = -26.74;
    else {
      const ill = A.Illumination(A.Body[id], date);
      mag = ill.mag;
      phase = ill.phase_fraction;
    }
    const sunward = id === 'Sun' ? geomDir : norm(mulMat3Vec(m, sub(sunEqj, v)));
    let pole: Vec3 = [0, 1, 0];
    let meridian: Vec3 = [0, 0, -1];
    if (id !== 'Sun') {
      const ax = axisEqj(A.Body[id], date);
      pole = norm(mulMat3Vec(m, ax.pole));
      meridian = norm(mulMat3Vec(m, ax.meridian));
    }
    bodies[id] = {
      id,
      dir,
      geomDir,
      alt,
      az,
      ra: e.ra,
      dec: e.dec,
      distKm,
      radius: Math.asin(Math.min(1, BODY_RADIUS_KM[id] / distKm)),
      mag,
      phase,
      sunward,
      pole,
      meridian,
    };
  }
  const gst = A.SiderealTime(date);
  const lst = (((gst + site.lonDeg / 15) % 24) + 24) % 24;
  return { date, site, eqjToView: m, bodies, lst, home: 'Earth' };
}

/** Constellation (IAU abbreviation) containing an EQJ RA (hours) / Dec (deg). */
export function constellationAt(raHours: number, decDeg: number): string {
  return A.Constellation(raHours, decDeg).symbol;
}

/** Next rise / transit / set of a body after `date` (null when it never does within a day). */
export function riseTransitSet(id: SkyBodyId, date: Date, site: Site): { rise: Date | null; transit: Date | null; set: Date | null } {
  const obs = observer(site);
  const body = A.Body[id];
  const start = new Date(date.getTime() - 12 * 3600e3);
  const rise = A.SearchRiseSet(body, obs, +1, start, 1.5);
  const set = A.SearchRiseSet(body, obs, -1, rise ? rise.date : start, 1.5);
  const tr = A.SearchHourAngle(body, obs, 0, start, +1);
  return { rise: rise?.date ?? null, transit: tr?.time.date ?? null, set: set?.date ?? null };
}

/** Rise / set of a fixed EQJ star: the hour angle where its altitude crosses −0.57° (refraction). */
export function starRiseSet(_raHours: number, decDeg: number, site: Site): { circumpolar: boolean; neverRises: boolean; semiArcH: number } {
  const phi = site.latDeg * DEG;
  const d = decDeg * DEG;
  const h0 = -0.5667 * DEG;
  const cosH = (Math.sin(h0) - Math.sin(phi) * Math.sin(d)) / (Math.cos(phi) * Math.cos(d));
  if (cosH < -1) return { circumpolar: true, neverRises: false, semiArcH: 12 };
  if (cosH > 1) return { circumpolar: false, neverRises: true, semiArcH: 0 };
  return { circumpolar: false, neverRises: false, semiArcH: Math.acos(cosH) / DEG / 15 };
}

/** B−V colour index → effective temperature (K): Ballesteros 2012. */
export function bvToKelvin(bv: number): number {
  const b = Math.max(-0.4, Math.min(2.0, bv));
  return 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
}

/**
 * Naked-eye limiting magnitude at the zenith for the Sun's altitude, the site's Bortle class and the
 * Moon (altitude, illuminated fraction). Night values follow Bortle's own table (class 1 ≈ 7.6 …
 * class 9 ≈ 4.0); twilight follows the drop of sky brightness (≈ 1 mag per degree of Sun altitude,
 * Schaefer 1993); full Moon high up costs about 1.5 mag under a dark sky.
 */
export function limitingMagnitude(sunAlt: number, bortle: number, moonAlt: number, moonPhase: number): number {
  const night = 7.6 - (Math.min(9, Math.max(1, bortle)) - 1) * 0.45;
  // Day: only Venus-class objects (≈ −4) show; twilight interpolates.
  let lim: number;
  if (sunAlt >= 0) lim = -3.5 - Math.min(sunAlt, 10) * 0.05;
  else if (sunAlt <= -18) lim = night;
  else {
    const t = -sunAlt / 18; // 0 at sunset, 1 at astronomical night
    lim = -3.5 + (night + 3.5) * Math.pow(t, 0.9);
    lim = Math.min(lim, night);
  }
  if (moonAlt > 0 && sunAlt < -6) {
    const moonLoss = 1.6 * moonPhase * Math.sin(Math.min(moonAlt, 60) * DEG) / Math.sin(60 * DEG);
    // The loss matters less where light pollution already dominates.
    lim -= moonLoss * Math.max(0.2, (night - 4) / 3.6);
  }
  return lim;
}
