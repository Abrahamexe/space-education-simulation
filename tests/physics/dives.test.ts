import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIVES } from '../../src/config/dives.ts';
import { column, fallSpeed, fallTime, TABLE_N, type Column } from '../../src/physics/dives.ts';

const near = (got: number, want: number, share: number, what: string) => assert.ok(Math.abs(got / want - 1) <= share, `${what}: ${got}, expected ${want}`);
const of = (id: string) => {
  const d = DIVES.find((x) => x.id === id)!;
  const c = column(d.air, d.light);
  return { d, c, v: fallSpeed(d.air, c, d.speed), at: (t: ArrayLike<number>, h: number) => t[Math.round(((h - c.low) / (c.high - c.low)) * (TABLE_N - 1))] };
};
const mean = (c: Column, i: number) => c.mean[i * 3] + c.mean[i * 3 + 1] + c.mean[i * 3 + 2];

test('pressures of the measured airs', () => {
  const [j, v, t, e] = ['jupiter', 'venus', 'titan', 'earth'].map(of);
  near(j.at(j.c.P, -132), 22, 0.04, 'Galileo, last signal');
  near(v.at(v.c.P, 50), 1.066, 0.02, 'VIRA at 50 km');
  near(v.at(v.c.P, 10), 47.39, 0.01, 'VIRA at 10 km');
  near(t.at(t.c.P, 44), 0.115, 0.04, 'HASI at 44 km');
  near(e.at(e.c.P, 11), 0.2263, 0.02, 'standard atmosphere at 11 km');
});

test('the falls last as long as the real ones', () => {
  const [j, v, t] = ['jupiter', 'venus', 'titan'].map(of);
  near(fallTime(j.c, j.v, 24, -132) / 60, 58, 0.08, 'Galileo');
  near(fallTime(v.c, v.v, 62, 0) / 60, 62, 0.1, 'Venera 13');
  near(fallTime(t.c, t.v, 155, 0) / 60, 148, 0.08, 'Huygens');
});

test('light never grows by itself and dies out within Jupiter', () => {
  for (const d of DIVES) {
    const { c } = of(d.id);
    for (let i = 0; i < TABLE_N; i++) assert.ok(mean(c, i) >= 0 && mean(c, i) < 6, `${d.id} ${i}: ${mean(c, i)}`);
  }
  const { c } = of('jupiter');
  assert.ok(mean(c, 0) < 1e-3 * mean(c, TABLE_N - 1));
});
