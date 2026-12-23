import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEEP_SKY } from '../../src/config/deepsky.ts';
import { EXTRAGALACTIC } from '../../src/config/extragalactic.ts';
import { planetFactor } from '../../src/galaxy/planetSize.ts';
import { sizedDef, trueSize } from '../../src/galaxy/objects/trueSize.ts';

test('the true size keeps the picture on its measured place in the sky', () => {
  for (const d of [...DEEP_SKY.filter((x) => x.kind === 'nebula'), ...EXTRAGALACTIC]) {
    const k = trueSize(d);
    assert.equal(sizedDef(d, false), d);
    const r = sizedDef(d, true);
    if (k === undefined) {
      assert.equal(r, d, d.id);
      continue;
    }
    const pic = (x: typeof d) => ('kind' in x ? { w: x.widthPc, on: x.onSky! } : { w: x.image!.widthPc, on: x.image!.onSky! });
    const [a, b] = [pic(d), pic(r)];
    assert.ok(Math.abs(b.w / a.w - k) < 1e-9 && b.on[1] === 1, d.id);
    // The survey's size and offset are the same number of parsecs either way.
    assert.ok(Math.abs(b.w * b.on[1] - a.w * a.on[1]) < 1e-6 * a.w, d.id);
    for (const i of [2, 3]) assert.ok(Math.abs(b.w * (b.on[i] ?? 0) - a.w * (a.on[i] ?? 0)) < 1e-6 * a.w, d.id);
  }
});

test('at true size no planet is enlarged', () => assert.equal(planetFactor(0.001, 11, 1e6, 9, 900, true), 1));
