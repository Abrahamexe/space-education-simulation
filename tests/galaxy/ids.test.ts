import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEEP_SKY } from '../../src/config/deepsky.ts';
import { EXTRAGALACTIC } from '../../src/config/extragalactic.ts';
import { ARM_LABELS } from '../../src/config/galaxy.ts';

// The galaxy view finds a destination by id: a menu row, a label and a card share it. Two
// destinations with one id open the wrong card (the Perseus cluster once opened the Perseus Arm).
test('galaxy destination ids are unique across catalogues and arm labels', () => {
  const ids = [
    ...DEEP_SKY.map((d) => d.id),
    ...EXTRAGALACTIC.map((d) => d.id),
    ...EXTRAGALACTIC.filter((d) => d.hole && d.image).map((d) => `${d.id}-hole`),
    ...ARM_LABELS.map((a) => a.id),
  ];
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  assert.deepEqual(dup, []);
});

test('runaway flights start somewhere else', () => {
  for (const d of DEEP_SKY) {
    if (!d.flight) continue;
    assert.ok(d.flight.distPc > 0 && Number.isFinite(d.flight.ra) && Number.isFinite(d.flight.dec), d.id);
    assert.ok(Math.abs(d.flight.ra - d.ra) + Math.abs(d.flight.dec - d.dec) > 1, `${d.id} flies from itself`);
  }
});
