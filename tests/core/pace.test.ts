import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace } from '../../src/core/pace.ts';

/** `seconds` of a screen of `hz` with frames that cost `ms`; returns the pace settled on. */
function run(p: Pace, hz: number, ms: number, frames: number): void {
  let t = 1000;
  const R = 1000 / hz;
  for (let i = 0; i < frames; i++) {
    const drawn = p.due(t);
    if (drawn && i % 16 === 0) p.decide(ms, true);
    // A frame that takes longer than the refresh delays the next one.
    t += drawn && p.every === 1 ? Math.ceil(ms / R) * R : R;
  }
}

test('a quick view is drawn every refresh', () => {
  const p = new Pace();
  run(p, 144, 4, 400);
  assert.equal(p.every, 1);
  assert.ok(Math.abs(p.screen - 1000 / 144) < 0.1);
});

test('a view that keeps missing gets an even, slower pace, and the quick one back later', () => {
  const p = new Pace();
  run(p, 144, 4, 100);
  for (let i = 0; i < 4; i++) p.decide(9, true);
  assert.equal(p.every, 2);
  for (let i = 0; i < 6; i++) p.decide(4, true);
  assert.equal(p.every, 1);
});

test('never slower than about 48 a second: a 60 Hz screen is not paced', () => {
  const p = new Pace();
  run(p, 60, 10, 100);
  for (let i = 0; i < 20; i++) p.decide(25, true);
  assert.equal(p.every, 1);
});

test('a window moved to a 60 Hz screen is measured again', () => {
  const p = new Pace();
  run(p, 144, 4, 100);
  run(p, 60, 4, 100);
  assert.ok(Math.abs(p.screen - 1000 / 60) < 0.1);
});

test('frames that the graphics card holds up are not taken for a slower screen', () => {
  const p = new Pace();
  run(p, 72, 4, 100);
  p.decide(17, false);
  // Every frame comes a refresh and a half after the last.
  let t = 1e6;
  for (let i = 0; i < 200; i++) p.due((t += 20.8));
  assert.ok(Math.abs(p.screen - 1000 / 72) < 0.1);
});
