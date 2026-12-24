import assert from 'node:assert/strict';
import test from 'node:test';
import { chanceAt, geomagneticLat, kpAt, kpDays, kpOverhead, parseKp, parseOval, stormLevel } from '../../src/core/spaceWeather.ts';

const rows = [
  { time_tag: '2026-12-24T18:00:00', kp: 2.33, observed: 'observed' },
  { time_tag: '2026-12-24T21:00:00', kp: 3, observed: 'estimated' },
  { time_tag: '2026-12-25T00:00:00', kp: 4.67, observed: 'predicted' },
  { time_tag: '2026-12-25T03:00:00', kp: 5.33, observed: 'predicted' },
];

test('K index: read as UTC, the step of a moment, the greatest of each day', () => {
  const s = parseKp(rows);
  assert.equal(s.length, 4);
  assert.equal(s[0].time.toISOString(), '2026-12-24T18:00:00.000Z');
  assert.deepEqual(s.map((x) => x.known), [true, true, false, false]);
  const now = Date.UTC(2026, 11, 24, 22, 10);
  assert.equal(kpAt(s, now)?.kp, 3);
  assert.deepEqual(kpDays(s, now, () => 0).map((d) => d.kp), [3, 5.33]);
  // In Turkey 21:00 UTC is the next day already.
  assert.deepEqual(kpDays(s, now, () => 180).map((d) => d.kp), [5.33]);
  assert.deepEqual([3.67, 4.33, 4.67, 5.33, 9].map(stormLevel), [0, 0, 1, 1, 5]);
});

test('the oval: overhead in Tromsø, out of reach from Ankara', () => {
  const coordinates: [number, number, number][] = [];
  for (let lo = 0; lo < 360; lo++) for (let la = -90; la <= 90; la++) coordinates.push([lo, la, la > 64 && la < 74 ? 40 : 0]);
  const m = parseOval({ 'Observation Time': '2026-12-24T19:37:00Z', 'Forecast Time': '2026-12-24T20:22:00Z', coordinates })!;
  assert.deepEqual(chanceAt(m, 69.65, 18.96), { over: 40, near: 40 });
  assert.deepEqual(chanceAt(m, 60, 25), { over: 0, near: 40 });
  assert.deepEqual(chanceAt(m, 39.9, 32.9), { over: 0, near: 0 });
  assert.equal(parseOval({}), null);
  assert.ok(Math.abs(geomagneticLat(39.93, 32.86) - 36) < 2);
  assert.ok(kpOverhead(geomagneticLat(39.93, 32.86)) > 9);
  assert.ok(kpOverhead(geomagneticLat(69.65, 18.96)) < 1);
});
