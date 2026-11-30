import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analemma, noonAltitude, northPoleAt, planetPath, stationaryPoints } from '../../src/surface/lessonMath.ts';

const ankara = { latDeg: 39.925, lonDeg: 32.837, heightM: 938 };
const DEG = Math.PI / 180;
const sep = (a: number[], b: number[]) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / DEG;
const radec = (ra: number, dec: number) => [Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG)];

test('noon altitude in Ankara: ≈ 73.5° at the June solstice, ≈ 26.6° in December', () => {
  assert.ok(Math.abs(noonAltitude(39.925, 23.44) - 73.5) < 0.1);
  assert.ok(Math.abs(noonAltitude(39.925, -23.44) - 26.6) < 0.1);
});

test('analemma: a year of points, altitude swing = 2 × 23.44°, a figure-8 in azimuth', () => {
  // 09:50 UT ≈ local mean noon at 32.8° E.
  const pts = analemma(ankara, 2026, 9 + 50 / 60);
  assert.equal(pts.length, 365);
  const alts = pts.map((p) => p.alt);
  const swing = Math.max(...alts) - Math.min(...alts);
  assert.ok(Math.abs(swing - 46.9) < 0.6, String(swing));
  const azs = pts.map((p) => p.az);
  // The equation of time moves the noon Sun ±4° in azimuth or so around south.
  assert.ok(Math.max(...azs) > 182 && Math.min(...azs) < 178);
});

test('Mars retrograde around the 2027-02-19 opposition: two stationary points', () => {
  const p = planetPath('Mars', new Date('2027-02-19T00:00:00Z'), 120, 2);
  const st = stationaryPoints(p);
  assert.equal(st.length, 2, String(st));
  // Stationary dates straddle the opposition.
  assert.ok(p[st[0]].date < new Date('2027-02-19') && p[st[1]].date > new Date('2027-02-19'));
});

test('precession: Thuban in −2800, Polaris now, near Vega around 14000', () => {
  const thuban = radec(211.097, 64.376);
  const polaris = radec(37.955, 89.264);
  const vega = radec(279.235, 38.784);
  assert.ok(sep(northPoleAt(-2800), thuban) < 0.5);
  assert.ok(sep(northPoleAt(2100), polaris) < 0.6);
  assert.ok(sep(northPoleAt(14000), vega) < 7);
});
