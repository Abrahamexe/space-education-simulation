import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from 'astronomy-engine';
import {
  airmass,
  altAz,
  bvToKelvin,
  computeSky,
  eqjToView,
  fromAltAz,
  limitingMagnitude,
  mulMat3Vec,
  radecToVec,
  refraction,
  starRiseSet,
} from '../../src/surface/astro.ts';

const ankara = { latDeg: 39.93, lonDeg: 32.86, heightM: 938 };
const DEG = Math.PI / 180;

test('alt/az round trip and frame handedness', () => {
  for (const [alt, az] of [[10, 0], [45, 90], [-5, 200], [80, 300]]) {
    const r = altAz(fromAltAz(alt, az));
    assert.ok(Math.abs(r.alt - alt) < 1e-9);
    assert.ok(Math.abs(r.az - az) < 1e-9);
  }
  // East is +x, zenith +y, north −z.
  assert.deepEqual(fromAltAz(0, 90).map((x) => Math.round(x) + 0), [1, 0, 0]);
  assert.deepEqual(fromAltAz(0, 0).map((x) => Math.round(x) + 0), [0, 0, -1]);
});

test('EQJ → view matrix agrees with astronomy-engine Horizon() for the Moon', () => {
  const date = new Date('2026-03-14T21:30:00Z');
  const obs = new A.Observer(ankara.latDeg, ankara.lonDeg, ankara.heightM);
  const eqj = A.Equator(A.Body.Moon, date, obs, false, true);
  const eqd = A.Equator(A.Body.Moon, date, obs, true, true);
  const hor = A.Horizon(date, obs, eqd.ra, eqd.dec);
  const v = mulMat3Vec(eqjToView(date, ankara), [eqj.vec.x, eqj.vec.y, eqj.vec.z]);
  const mine = altAz(v);
  assert.ok(Math.abs(mine.alt - hor.altitude) < 0.01, `alt ${mine.alt} vs ${hor.altitude}`);
  let dAz = Math.abs(mine.az - hor.azimuth);
  dAz = Math.min(dAz, 360 - dAz);
  assert.ok(dAz < 0.02, `az ${mine.az} vs ${hor.azimuth}`);
});

test('Polaris sits at the latitude, due north', () => {
  const m = eqjToView(new Date('2026-01-01T00:00:00Z'), ankara);
  const p = altAz(mulMat3Vec(m, radecToVec(37.95456 * DEG, 89.26411 * DEG)));
  assert.ok(Math.abs(p.alt - ankara.latDeg) < 1.0, `alt ${p.alt}`);
  assert.ok(Math.min(p.az, 360 - p.az) < 1.5, `az ${p.az}`);
});

test('2026-08-12 total solar eclipse: Moon covers the Sun from Burgos', () => {
  const burgos = { latDeg: 42.344, lonDeg: -3.697, heightM: 860 };
  const ecl = A.SearchLocalSolarEclipse(new Date('2026-08-01T00:00:00Z'), new A.Observer(burgos.latDeg, burgos.lonDeg, burgos.heightM));
  assert.equal(ecl.kind, 'total');
  const s = computeSky(ecl.peak.time.date, burgos);
  const sun = s.bodies.Sun.geomDir;
  const moon = s.bodies.Moon.geomDir;
  const sep = Math.acos(Math.min(1, sun[0] * moon[0] + sun[1] * moon[1] + sun[2] * moon[2]));
  assert.ok(sep < s.bodies.Moon.radius - s.bodies.Sun.radius + 1e-4, `sep ${sep / DEG}°`);
  assert.ok(s.bodies.Moon.radius > s.bodies.Sun.radius);
});

test('Sun and Moon apparent sizes about half a degree', () => {
  const s = computeSky(new Date('2026-06-01T12:00:00Z'), ankara);
  for (const id of ['Sun', 'Moon'] as const) {
    const d = (2 * s.bodies[id].radius) / DEG;
    assert.ok(d > 0.48 && d < 0.57, `${id} ${d}`);
  }
  // Jupiter is tens of arcseconds.
  const j = (2 * s.bodies.Jupiter.radius) / DEG * 3600;
  assert.ok(j > 29 && j < 51, `Jupiter ${j}″`);
});

test('refraction: ≈ 29′ for a true altitude of 0 (34′ apparent), ≈ 1′ at 45°', () => {
  assert.ok(Math.abs(refraction(0) * 60 - 29) < 1);
  assert.ok(Math.abs(refraction(45) * 60 - 1.0) < 0.1);
  assert.ok(Math.abs(airmass(90) - 1) < 1e-3);
  assert.ok(airmass(0) > 35 && airmass(0) < 40);
});

test('B−V → temperature: Sun ≈ 5800 K, Vega ≈ 9800 K', () => {
  assert.ok(Math.abs(bvToKelvin(0.65) - 5800) < 250);
  assert.ok(Math.abs(bvToKelvin(0.0) - 9800) < 600);
});

test('limiting magnitude: Bortle table at night, bright twilight, Moon costs', () => {
  assert.ok(Math.abs(limitingMagnitude(-30, 1, -10, 0) - 7.6) < 1e-9);
  assert.ok(Math.abs(limitingMagnitude(-30, 9, -10, 0) - 4.0) < 1e-9);
  assert.ok(limitingMagnitude(20, 1, -10, 0) < -3);
  assert.ok(limitingMagnitude(-9, 1, -10, 0) < limitingMagnitude(-15, 1, -10, 0));
  assert.ok(limitingMagnitude(-30, 1, 50, 1) < 7.6 - 1);
});

test('star rise/set: Polaris circumpolar from Ankara; Canopus never rises there, barely from Antalya', () => {
  assert.ok(starRiseSet(2.53, 89.26, ankara).circumpolar);
  assert.ok(starRiseSet(6.399, -52.696, ankara).neverRises);
  const canopus = starRiseSet(6.399, -52.696, { latDeg: 36.9, lonDeg: 30.7, heightM: 0 });
  assert.ok(!canopus.circumpolar && !canopus.neverRises && canopus.semiArcH < 2);
  assert.ok(starRiseSet(14.66, -60.83, ankara).neverRises); // α Centauri
});
