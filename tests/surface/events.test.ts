import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discOverlap, findEvents } from '../../src/surface/events.ts';

const ankara = { latDeg: 39.925, lonDeg: 32.837, heightM: 938 };
const day = (d: Date) => d.toISOString().slice(0, 10);

test('disc overlap: none, full, half-ish, annular', () => {
  assert.equal(discOverlap(1, 1, 2.5), 0);
  assert.equal(discOverlap(1, 1.05, 0), 1);
  assert.ok(Math.abs(discOverlap(1, 1, 0) - 1) < 1e-9);
  const half = discOverlap(1, 1, 0.8);
  assert.ok(half > 0.4 && half < 0.6, String(half));
  assert.ok(Math.abs(discOverlap(1, 0.9, 0) - 0.81) < 1e-9);
});

test('2026–2028 from Ankara: the known eclipses and Mercury transit', () => {
  const ev = findEvents(new Date('2026-01-01T00:00:00Z'), 7, ankara);
  const pick = (kind: string, sub?: string) => ev.filter((e) => e.kind === kind && (!sub || e.sub === sub)).map((e) => day(e.time));
  // Total solar eclipse of 2026-08-12 (Spain): a partial one from Ankara near sunset.
  assert.ok([...pick('solarLocal'), ...pick('solarGlobal')].includes('2026-08-12'));
  // 2027-08-02: the long total eclipse (Egypt), partial from Ankara.
  const aug27 = ev.find((e) => e.kind === 'solarLocal' && day(e.time) === '2027-08-02');
  assert.ok(aug27 && aug27.sub === 'partial' && (aug27.obscuration ?? 0) > 0.5, JSON.stringify(aug27));
  // Total lunar eclipses 2026-03-03 and 2028-12-31.
  assert.ok(pick('lunar', 'total').includes('2026-03-03'));
  assert.ok(pick('lunar', 'total').includes('2028-12-31'));
  // Transit of Mercury 2032-11-13.
  assert.ok(pick('transit').includes('2032-11-13'));
  // Seasons: four a year.
  assert.equal(pick('season').filter((d) => d.startsWith('2027')).length, 4);
  // Sorted.
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i].time >= ev[i - 1].time);
});

test('Mars opposition 2027-02-19, Jupiter 2026-01-10', () => {
  const ev = findEvents(new Date('2026-01-01T00:00:00Z'), 2, ankara);
  const opp = (id: string) => ev.filter((e) => e.kind === 'opposition' && e.body === id).map((e) => day(e.time));
  assert.ok(opp('Mars').includes('2027-02-19'), opp('Mars').join());
  assert.ok(opp('Jupiter').includes('2026-01-10'), opp('Jupiter').join());
});
