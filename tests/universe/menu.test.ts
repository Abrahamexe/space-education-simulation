import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANDMARKS, comovingMpc } from '../../src/config/universe.ts';
import { groupOf, MAIN_PLACES, scaleOfPlace } from '../../src/config/universeMenu.ts';

const data = JSON.parse(readFileSync(new URL('../../src/data/generated/universe.json', import.meta.url), 'utf8'));
const local = data.localGroup.filter((g: { vmag?: number; name: string }) => (g.vmag ?? 0) < -13.5 && g.name !== 'The Galaxy');
const ids = new Set([...LANDMARKS.map((l) => l.id), ...local.map((g: { name: string }) => `lg-${g.name}`)]);

test('every line of the universe menu is a place on the map', () => {
  for (const [scale, list] of Object.entries(MAIN_PLACES)) for (const id of list) assert.ok(ids.has(id), `${scale}: ${id}`);
});

test('every place on the map is reachable from the menu', () => {
  const main = new Set(Object.values(MAIN_PLACES).flat());
  for (const l of LANDMARKS) assert.ok(main.has(l.id) || groupOf(l.kind), l.id);
  for (const g of local) assert.ok(main.has(`lg-${g.name}`) || groupOf('galaxy', g.group), g.name);
});

test('places sit in the scale they belong to', () => {
  const at = (id: string) => {
    const l = LANDMARKS.find((x) => x.id === id)!;
    return scaleOfPlace(id, l.distMpc ?? comovingMpc(l.z ?? 0));
  };
  assert.equal(at('virgo'), 'laniakea');
  assert.equal(at('sloanwall'), 'web');
  assert.equal(at('kbc'), 'web');
  assert.equal(at('gnz11'), 'observable');
});
