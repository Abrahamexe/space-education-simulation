import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANDMARKS, comovingMpc } from '../../src/config/universe.ts';
import { PLACES } from '../../src/config/closeups.ts';
import { groupOf, PLACE_GROUPS, scaleOfPlace } from '../../src/config/universeMenu.ts';

const data = JSON.parse(readFileSync(new URL('../../src/data/generated/universe.json', import.meta.url), 'utf8'));
const local = data.localGroup.filter((g: { vmag?: number; name: string }) => (g.vmag ?? 0) < -13.5 && g.name !== 'The Galaxy');

test('every place on the map is under a heading of the menu', () => {
  for (const l of [...LANDMARKS, ...PLACES]) assert.ok(PLACE_GROUPS.includes(groupOf(l.kind, undefined, l.id, l.group)), l.id);
  for (const g of local) assert.ok(PLACE_GROUPS.includes(groupOf('galaxy', g.group, `lg-${g.name}`)), g.name);
});

test('the Local Group’s spirals head their own list', () => {
  const big = local.filter((g: { name: string; group: string }) => groupOf('galaxy', g.group, `lg-${g.name}`) === 'big').map((g: { name: string }) => g.name);
  assert.deepEqual(big.sort(), ['Andromeda (M31)', 'Üçgen (M33)']);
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
