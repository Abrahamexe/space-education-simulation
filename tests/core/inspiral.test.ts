import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { apart, at, freqAt, samples, timeLeft, wave, type Pair } from '../../src/core/inspiral.ts';

const first: Pair = { m1: 34.6, m2: 30, mf: 61.5, z: 0.1 };
const stars: Pair = { m1: 1.46, m2: 1.27, z: 0.01 };
const within = (x: number, a: number, b: number) => assert.ok(x > a && x < b, `${x} outside ${a}–${b}`);

test('GW150914: rings near 250 Hz here, 0.2 s in band from 35 Hz', () => {
  const w = wave(first);
  within(w.fRing / 1.1, 235, 285);
  within(w.damp * 1.1 * 1000, 3, 5);
  within(timeLeft(w, 35 * 1.1) * 1.1, 0.12, 0.3);
  within(apart(first, w.fEnd), 200, 500);
});

test('GW170817: about 100 s from 24 Hz, and some 3000 turns', () => {
  const w = wave(stars);
  within(timeLeft(w, 24), 80, 140);
  within(w.fEnd, 1000, 2200);
});

test('time and frequency are each other’s inverse; the join has no step', () => {
  const w = wave(first);
  for (const f of [20, 50, 100]) assert.ok(Math.abs(freqAt(w, timeLeft(w, f)) - f) < 1e-6);
  const [a, b] = [at(w, -1e-9), at(w, 1e-9)];
  assert.ok(Math.abs(a.f - b.f) < 0.01 && Math.abs(a.a - b.a) < 1e-3);
  assert.ok(at(w, 0.1).a < 1e-6);
});

test('every listed merger gives a finite sound', () => {
  const { events } = JSON.parse(readFileSync(new URL('../../public/data/universe/mergers.json', import.meta.url), 'utf8')) as { events: { name: string; m1: number[]; m2: number[]; mf: number[] | null; z: number }[] };
  assert.ok(events.length > 300);
  assert.equal(new Set(events.map((e) => e.name)).size, events.length);
  for (const e of events) {
    const s = samples({ m1: e.m1[0], m2: e.m2[0], mf: e.mf?.[0], z: e.z }, 2000, 1, 20);
    assert.ok(s.data.length > 10 && s.data.every((x) => Number.isFinite(x) && Math.abs(x) < 3), e.name);
  }
});
