import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANDMARKS, comovingMpc } from '../../src/config/universe.ts';

const voids = LANDMARKS.filter((l) => l.kind === 'void');

test('the famous voids are on the map with a radius and a card', () => {
  for (const id of ['localvoid', 'bootes', 'giantvoid', 'eridanus', 'kbc']) {
    const v = voids.find((x) => x.id === id);
    assert.ok(v, `missing ${id}`);
    assert.ok((v.radiusMpc ?? 0) > 0, id);
    assert.ok(v.text.length > 80 && v.type.length > 5, id);
    assert.ok(v.range[0] < v.range[1], id);
  }
});

test('Boötes: ~330 million light years across, ~700 million light years away', () => {
  const b = voids.find((x) => x.id === 'bootes')!;
  const diameterMly = (2 * b.radiusMpc! * 3.2616);
  assert.ok(diameterMly > 280 && diameterMly < 380, String(diameterMly));
  const dMly = comovingMpc(b.z!) * 3.2616;
  assert.ok(dMly > 600 && dMly < 800, String(dMly));
});

test('contested voids say so', () => {
  for (const id of ['eridanus', 'kbc']) assert.match(voids.find((x) => x.id === id)!.type, /tartışmalı/);
});
