import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bodiesAt, discStar, step, sunPath } from '../../src/physics/fallingStars.ts';
import { draw, follow, gaussFrom } from '../../src/physics/localGroupFutures.ts';

test('Andromeda stands and moves as measured', () => {
  const d = draw(() => 0);
  const rel = (l: number[][]) => l[1].map((x, i) => x - l[0][i]);
  const p = rel(d.pos);
  const v = rel(d.vel);
  const r = Math.hypot(...p);
  assert.ok(Math.abs(r - 765) < 15, `${r} kpc`);
  const along = p.reduce((a, x, i) => a + x * v[i], 0) / r;
  assert.ok(Math.abs(along + 110) < 5, `${along} km/s`);
});

test('about half of the futures end in one galaxy, as in Sawala et al. 2025', () => {
  const all = Array.from({ length: 160 }, (_, i) => follow(draw(gaussFrom(i + 1))));
  const met = all.filter((f) => f.merged !== null).map((f) => f.merged!).sort((a, b) => a - b);
  assert.ok(met.length > 160 * 0.38 && met.length < 160 * 0.62, `${met.length}`);
  const median = met[met.length >> 1];
  assert.ok(median > 6.8 && median < 8.6, `${median} Gyr`);
});

test('left alone a disc keeps its stars, and a step back undoes a step', () => {
  const f = follow(draw(() => 0));
  const s = discStar(bodiesAt(f, 0), 0, 8, 1);
  const from = [...s.x];
  for (let i = 0; i < 500; i++) step(bodiesAt(f, (i + 0.5) * 0.002), s.x, s.v);
  const c = bodiesAt(f, 1)[0].c;
  const r = Math.hypot(...s.x.map((x, i) => x - c[i]));
  assert.ok(r > 6.5 && r < 9.5, `${r} kpc`);
  for (let i = 499; i >= 0; i--) step(bodiesAt(f, (i + 0.5) * 0.002), s.x, s.v, -2);
  assert.ok(Math.hypot(...s.x.map((x, i) => x - from[i])) < 1e-3);
});

test('a merger keeps the Sun: it is not slung out of the galaxy', () => {
  // The return and the head-on future of the menu.
  for (const seed of [24, 651]) {
    const f = follow(draw(gaussFrom(seed)));
    const s = sunPath(f).slice(-3);
    const c = bodiesAt(f, 10)[0].c;
    const r = Math.hypot(...[...s].map((x, i) => x - c[i]));
    assert.ok(r < 120, `${seed}: ${r} kpc`);
  }
});
