import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { binary, HYDROGEN_S, periodAfter, yearsFrom, type MapPulsar } from '../../src/core/pulsarMap.ts';

const list = JSON.parse(readFileSync(new URL('../../public/data/stars/plaque.json', import.meta.url), 'utf8')) as MapPulsar[];

test('fourteen pulsars, each with a place and a measured period', () => {
  assert.equal(list.length, 14);
  for (const p of list) assert.ok(p.dist > 200 && p.dist < 5000 && p.p72 > 0.03 && p.p72 < 4 && p.p1 > 0, p.name);
});

test('the binary number is the period in hydrogen units', () => {
  for (const p of list) assert.ok(Math.abs(parseInt(binary(p.p72), 2) * HYDROGEN_S - p.p72) < HYDROGEN_S);
  // The Crab: 33 ms are 47 million periods of the hydrogen line, 26 binary digits.
  assert.equal(binary(list.find((p) => p.name === 'B0531+21')!.p72).length, 26);
});

test('the slowing tells the date back', () => {
  const crab = list.find((p) => p.name === 'B0531+21')!;
  // Measured in 2000: 33.4 ms.
  assert.ok(Math.abs(periodAfter(crab, 28) - 0.0335) < 0.0001);
  for (const y of [1, 1000, 100_000]) assert.ok(Math.abs(yearsFrom(crab, periodAfter(crab, y)) - y) < y * 1e-6 + 1e-3);
});
