import test from 'node:test';
import assert from 'node:assert/strict';
import { allEvents, bestMoment, bodyAltitude, centralPath, lunarEclipses, moonPhases, planetEvents, seasons, shadowPoint, showerPeaks, solarEclipses } from '../../src/core/skyEvents.ts';

const ANKARA = { latDeg: 39.93, lonDeg: 32.86, heightM: 890 };
const utc = (s: string) => new Date(`${s}Z`);
const near = (a: Date, b: string, min: number) => assert.ok(Math.abs(a.getTime() - utc(b).getTime()) < min * 60000, `${a.toISOString()} ≠ ${b}`);

test('solar eclipse of 2 August 2027: kind, moment and place as NASA gives them', () => {
  const [e] = solarEclipses(utc('2027-07-01T00:00'), utc('2027-09-01T00:00'), ANKARA);
  assert.equal(e.sub, 'total');
  near(e.time, '2027-08-02T10:07', 2);
  assert.ok(Math.abs(e.where!.lat - 25.5) < 0.3 && Math.abs(e.where!.lon - 33.2) < 0.5);
  // Partial from Ankara.
  assert.ok(e.here && e.covered! > 0.3 && e.covered! < 0.95, String(e.covered));
  // The path runs from the Atlantic to the Indian Ocean, west to east, about three and a half hours.
  assert.ok((e.to.getTime() - e.from.getTime()) / 3.6e6 > 2.8);
});

test('the shadow axis meets the ground where the eclipse is greatest', () => {
  const p = shadowPoint(utc('2027-08-02T10:07'))!;
  assert.ok(Math.abs(p.lat - 25.5) < 0.6 && Math.abs(p.lon - 33.2) < 0.8, `${p.lat} ${p.lon}`);
  const path = centralPath(utc('2027-08-02T10:07'));
  assert.ok(path[0].lon < -10 && path.at(-1)!.lon > 60);
  // A partial eclipse has no path, but a nearest point.
  assert.equal(centralPath(utc('2025-03-29T10:48')).length, 0);
  assert.ok(shadowPoint(utc('2025-03-29T10:48'), true)!.lat > 55);
});

test('lunar eclipse of 7 September 2025: total, 82 minutes', () => {
  const [e] = lunarEclipses(utc('2025-08-01T00:00'), utc('2025-10-01T00:00'), ANKARA);
  assert.equal(e.sub, 'total');
  near(e.time, '2025-09-07T18:12', 3);
  assert.ok(Math.abs(e.minutes! - 82) < 2);
  assert.ok(e.here);
});

test('planets: Mars at opposition, the great conjunction, a transit of Mercury', () => {
  const mars = planetEvents(utc('2027-01-01T00:00'), utc('2027-04-01T00:00'), ANKARA).find((e) => e.kind === 'opposition' && e.body === 'Mars')!;
  near(mars.time, '2027-02-19T16:00', 720);
  const great = planetEvents(utc('2020-12-01T00:00'), utc('2021-01-01T00:00'), ANKARA).find((e) => e.kind === 'conjunction')!;
  near(great.time, '2020-12-21T18:20', 60);
  assert.ok(Math.abs(great.angle! * 60 - 6.1) < 0.3, String(great.angle! * 60));
  const tr = planetEvents(utc('2032-11-01T00:00'), utc('2032-12-01T00:00'), ANKARA).find((e) => e.kind === 'transit')!;
  near(tr.time, '2032-11-13T08:54', 5);
});

test('phases, seasons and showers fall on their dates', () => {
  near(moonPhases(utc('2027-01-01T00:00'), utc('2027-02-01T00:00')).find((e) => e.sub === 'full')!.time, '2027-01-22T12:17', 3);
  const s = seasons(utc('2027-01-01T00:00'), utc('2028-01-01T00:00'));
  near(s.find((e) => e.sub === 'mar')!.time, '2027-03-20T20:25', 3);
  near(s.find((e) => e.sub === 'near')!.time, '2027-01-03T02:33', 60);
  near(showerPeaks(utc('2027-06-01T00:00'), utc('2027-12-31T00:00'), [{ id: 'PER', peakLon: 140 }])[0].time, '2027-08-13T08:00', 720);
});

test('a year of everything is in order and has unique ids', () => {
  const all = allEvents(utc('2027-01-01T00:00'), utc('2028-01-01T00:00'), ANKARA, []);
  assert.ok(all.every((e, i) => !i || e.time >= all[i - 1].time));
  assert.equal(new Set(all.map((e) => e.id)).size, all.length);
});

test('the best moment is dark and has the body up', () => {
  const t = bestMoment(utc('2027-02-19T16:00'), ANKARA, bodyAltitude('Mars', ANKARA))!;
  assert.ok(bodyAltitude('Mars', ANKARA)(t) > 50);
  assert.ok(bodyAltitude('Sun', ANKARA)(t) < -8);
});
