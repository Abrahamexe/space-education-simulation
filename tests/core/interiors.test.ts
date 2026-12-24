import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { BANDS } from '../../src/config/bands.ts';
import { INTERIORS } from '../../src/config/interiors.ts';

test('layers go inwards from the body’s own mean radius, and each names its source', () => {
  const text = readFileSync(new URL('../../src/data/planets.json', import.meta.url), 'utf8') + readFileSync(new URL('../../src/data/moons.json', import.meta.url), 'utf8');
  for (const d of INTERIORS) {
    assert.ok(text.includes(`"${d.id}"`), d.id);
    assert.ok(d.layers.length <= 6 && d.source.length > 5);
    for (let i = 1; i < d.layers.length; i++) assert.ok(d.layers[i].r < d.layers[i - 1].r && d.layers[i].r > 0, `${d.id} ${i}`);
  }
  const earth = INTERIORS.find((d) => d.id === 'earth')!.layers.map((l) => l.r);
  assert.deepEqual(earth, [6371, 6346.6, 5701, 3480, 1221.5]);
});

test('three pictures for each nebula', () => {
  for (const b of BANDS) for (const k of 'vix') assert.ok(existsSync(new URL(`../../public/textures/bands/${b.id}_${k}.jpg`, import.meta.url)), b.id + k);
});
