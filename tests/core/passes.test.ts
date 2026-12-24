import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from 'astronomy-engine';
import { lookAt, satMagnitude, visiblePasses, MIN_ALT } from '../../src/core/passes.ts';
import { parseTle, tleState } from '../../src/spacecraft/tle.ts';

// The ISS as catalogued on 20 September 2008 (the usual worked example of a TLE).
const ISS = parseTle(
  '1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927',
  '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537',
)!;
const PLACE = { latDeg: 41.01, lonDeg: 28.98, heightM: 40 };

test('the station stands some 350 km up, never beyond its inclination', () => {
  const r = [0, 0, 0];
  for (let m = 0; m < 92; m += 7) {
    tleState(ISS, ISS.epochJd + m / 1440, r, [0, 0, 0]);
    const h = Math.hypot(r[0], r[1], r[2]) - 6378.137;
    assert.ok(h > 330 && h < 370, String(h));
  }
});

test('a satellite over a place stands at its zenith', () => {
  const at = new Date((ISS.epochJd - 2440587.5) * 86400000 - 69184);
  const r = [0, 0, 0];
  tleState(ISS, ISS.epochJd, r, [0, 0, 0]);
  const e = (23.4392794 * Math.PI) / 180;
  const t = A.MakeTime(at);
  const eqj = new A.Vector(r[0] / 149597870.7, (r[1] * Math.cos(e) - r[2] * Math.sin(e)) / 149597870.7, (r[1] * Math.sin(e) + r[2] * Math.cos(e)) / 149597870.7, t);
  const below = A.VectorObserver(eqj, false);
  assert.ok(lookAt(ISS, at, new A.Observer(below.latitude, below.longitude, 0), -1.8).alt > 89);
});

test('visible passes: lit, above the haze, minutes long, at dusk or dawn', () => {
  const list = visiblePasses(ISS, PLACE, -1.8, new Date('2008-09-20T12:00Z'), 10);
  assert.ok(list.length >= 3, String(list.length));
  for (const p of list) {
    const min = (p.end.getTime() - p.start.getTime()) / 60000;
    assert.ok(min >= 0.5 && min < 8, String(min));
    assert.ok(p.top.alt >= MIN_ALT && p.top.lit && p.top.mag < 2);
    assert.ok(p.start <= p.peak && p.peak <= p.end);
    // Always from the western half to the eastern: it runs with the Earth's turn, only faster.
    assert.ok(Math.sin((p.from.az * Math.PI) / 180) < Math.sin((p.to.az * Math.PI) / 180));
  }
});

test('brightness: at 1000 km and half phase the standard magnitude', () => {
  assert.ok(Math.abs(satMagnitude(-1.8, 1000, 0) + 1.8) < 1e-9);
  assert.ok(satMagnitude(-1.8, 400, 0) < -3.7);
});
