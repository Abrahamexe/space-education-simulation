import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEEP_SKY } from '../../src/config/deepsky.ts';
import { EXTRAGALACTIC } from '../../src/config/extragalactic.ts';
import { ARM_LABELS } from '../../src/config/galaxy.ts';
import { LANDMARKS } from '../../src/config/universe.ts';
import { extraOf, mapIdOf, ON_MAP, PLACES } from '../../src/config/closeups.ts';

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

test('a thing on the universe map is listed there only, whatever its id', () => {
  const plain = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^\p{L}\p{N}]/gu, '');
  const lg: { name: string }[] = JSON.parse(readFileSync(new URL('../../src/data/generated/universe.json', import.meta.url), 'utf8')).localGroup;
  const places = new Map([...LANDMARKS.map((l) => [l.id, l.name] as const), ...lg.map((g) => [`lg-${g.name}`, g.name] as const)]);
  for (const [map, id] of Object.entries(ON_MAP)) {
    assert.ok(places.has(map), `no place ${map}`);
    assert.ok(extraOf(map), `no entry ${id}`);
  }
  const names = new Set([...places.values()].map(plain));
  for (const p of PLACES) {
    assert.ok(!places.has(p.id), `${p.id} is on the map twice`);
    assert.ok(!names.has(plain(p.name)), `${p.name} is on the map twice`);
  }
  // Nothing beyond the Milky Way is left without a place.
  for (const d of EXTRAGALACTIC) assert.ok(mapIdOf(d.id), d.id);
  for (const d of DEEP_SKY) assert.equal(mapIdOf(d.id) !== undefined, d.distPc >= 30_000, d.id);
});
