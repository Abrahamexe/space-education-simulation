import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LG_EXERCISES } from '../../src/localgroup/exercises.ts';

const ans = (id: string) => LG_EXERCISES.find((e) => e.id === id)!.answer!;

test('three Local Group exercises with numeric answers, hints and solutions', () => {
  assert.equal(LG_EXERCISES.length, 3);
  for (const e of LG_EXERCISES) {
    assert.ok(e.answer && Number.isFinite(e.answer.value) && e.answer.tol > 0);
    assert.ok(e.hint.length > 5 && e.solution.length > 20);
    assert.doesNotMatch(e.solution, /NaN|Infinity|undefined/);
  }
});

test('timing exercise answer is the timing mass (3.5-5.5e12)', () => {
  const a = ans('lg1');
  assert.ok(a.value > 3.5e12 && a.value < 5.5e12, String(a.value));
});

test('Draco exercise answer is the Wolf mass 1.70e7 within its tolerance', () => {
  const a = ans('lg2');
  assert.ok(Math.abs(1.70e7 / a.value - 1) < a.tol);
});

test('Leo I point-mass bound: v^2 r / 2G = 1.16e12 Msun', () => {
  const a = ans('lg3');
  const expect = (196 ** 2 * 260) / (2 * 4.30091e-6);
  assert.ok(Math.abs(expect / a.value - 1) < 0.01, String(a.value));
});
