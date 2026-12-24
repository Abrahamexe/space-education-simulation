import assert from 'node:assert/strict';
import test from 'node:test';
import { computeWorldSky, solarHour, sunAt, worldAltitude, worldPassage } from '../../src/surface/worldSky.ts';

const A11 = { latDeg: 0.67416, lonDeg: 23.47314, heightM: 0 };
const A17 = { latDeg: 20.1911, lonDeg: 30.7723, heightM: 0 };
const GALE = { latDeg: -4.5895, lonDeg: 137.4417, heightM: 0 };

test('the Sun stood 10.8° over Tranquility Base when Eagle landed, in the east', () => {
  const s = computeWorldSky('Moon', new Date('1969-07-20T20:17:40Z'), A11);
  assert.ok(Math.abs(s.bodies.Sun.alt - 10.8) < 0.4, `${s.bodies.Sun.alt}`);
  assert.ok(Math.abs(s.bodies.Sun.az - 89) < 3, `${s.bodies.Sun.az}`);
});

test('the Earth hangs over the landing sites, within the librations', () => {
  for (const d of ['1972-12-12T00:00:00Z', '2026-12-24T00:00:00Z']) {
    const e = computeWorldSky('Moon', new Date(d), A17).bodies.Earth;
    // 90° less the angle to the middle of the near side: about 54° of it here.
    assert.ok(Math.abs(e.alt - 53.7) < 11, `${e.alt}`);
    assert.ok(e.az > 200 && e.az < 270, `${e.az}`);
    assert.ok(Math.abs((2 * e.radius * 180) / Math.PI - 1.92) < 0.16);
    assert.deepEqual(worldPassage('Moon', 'Earth', new Date(d), A17).rise, null);
  }
});

test('a new Moon here is a full Earth there', () => {
  const s = computeWorldSky('Moon', new Date('2026-08-12T17:46:00Z'), A11);
  assert.ok(s.bodies.Earth.phase > 0.99);
  assert.ok(s.bodies.Earth.mag < -16.5 && s.bodies.Earth.mag > -18, `${s.bodies.Earth.mag}`);
});

test('sols at Gale: Curiosity landed in the afternoon, about 15:00 of Mars', () => {
  const s = computeWorldSky('Mars', new Date('2012-08-06T05:17:57Z'), GALE);
  assert.ok(Math.abs(solarHour(s) - 15.05) < 0.8, `${solarHour(s)}`);
  assert.ok(s.bodies.Sun.az > 180, `${s.bodies.Sun.az}`);
  // The Earth's distance on that day: 1.66 AU.
  assert.ok(Math.abs(s.bodies.Earth.distKm / 149597870.7 - 1.66) < 0.03);
});

test('rise, noon and setting follow each other and lie on the horizon', () => {
  const p = worldPassage('Mars', 'Sun', new Date('2026-12-24T00:00:00Z'), GALE);
  assert.ok(Math.abs(worldAltitude('Mars', 'Sun', p.rise!, GALE)) < 0.05);
  assert.ok(Math.abs(worldAltitude('Mars', 'Sun', p.set!, GALE)) < 0.05);
  const day = (p.set!.getTime() - p.rise!.getTime()) / 3600e3;
  assert.ok((day > 11 && day < 14) || (day < 0 && day > -14));
  const t = sunAt('Moon', 12, true, new Date('2026-12-24T00:00:00Z'), A11)!;
  assert.ok(Math.abs(worldAltitude('Moon', 'Sun', t, A11) - 12) < 0.05);
});
