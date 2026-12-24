import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closeUpOf, holeNameOf, inLaniakea, PLACES } from '../../src/config/closeups.ts';
import { LANDMARKS } from '../../src/config/universe.ts';
import { groupOf, scaleOfPlace } from '../../src/config/universeMenu.ts';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url));
const place = (id: string) => PLACES.find((p) => p.id === id)!;
const scale = (id: string) => scaleOfPlace(id, place(id).distMpc!);

test('a place is listed with what it is a part of', () => {
  for (const id of ['tarantula', 'sn1987a']) assert.equal(scale(id), 'local', id);
  for (const id of ['m81', 'cena', 'm51', 'm87']) assert.equal(scale(id), 'laniakea', id);
  for (const id of ['stephan', 'hoag', 'malin1', 'abell2744']) assert.equal(scale(id), 'web', id);
  for (const id of ['abell370', 'earendel', 'uhz1']) assert.equal(scale(id), 'observable', id);
});

test('neighbours just beyond the Local Group are not called its members', () => {
  assert.equal(groupOf('galaxy', 'Rest', 'lg-NGC 55', undefined, 1.93), 'near');
  assert.equal(groupOf('galaxy', 'Rest', 'lg-IC 1613', undefined, 0.76), 'edge');
  for (const id of ['m81', 'm82', 'cena', 'ngc253']) assert.equal(place(id).group, 'near', id);
});

test('Laniakea or not, as the map draws its boundary', () => {
  const { n, halfMpc } = JSON.parse(read('src/data/generated/universe.json').toString()).basin;
  const cells = read('public/data/universe/basin.bin');
  let seen = 0;
  for (const p of PLACES) {
    const inside = inLaniakea(p);
    if (inside === undefined) continue;
    seen++;
    const ra = (p.ra * Math.PI) / 180;
    const dec = (p.dec * Math.PI) / 180;
    const [i, j, k] = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)].map((x) => Math.floor(((x * p.distMpc! + halfMpc) / (2 * halfMpc)) * n));
    const out = [i, j, k].some((x) => x < 0 || x >= n);
    assert.equal(inside, !out && cells[(k * n + j) * n + i] > 127, p.id);
  }
  assert.equal(seen, 18);
  // The same for the menu: nothing outside the boundary is on Laniakea's list.
  for (const p of [...LANDMARKS, ...PLACES]) {
    if (!p.distMpc || scaleOfPlace(p.id, p.distMpc) !== 'laniakea') continue;
    const [ra, dec] = [(p.ra * Math.PI) / 180, (p.dec * Math.PI) / 180];
    const [i, j, k] = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)].map((x) => Math.floor(((x * p.distMpc! + halfMpc) / (2 * halfMpc)) * n));
    assert.ok(cells[(k * n + j) * n + i] > 127, p.id);
  }
});

test('a Local Group galaxy is drawn by the map: only its black hole is a close-up', () => {
  const m31 = closeUpOf('lg-Andromeda (M31)')!;
  assert.ok(m31.hole && !m31.image);
  assert.ok(holeNameOf('lg-Andromeda (M31)'));
  assert.equal(closeUpOf('lg-Üçgen (M33)'), undefined);
});

test('a cluster and its close-up stand at the same place', () => {
  const pairs: [string, string][] = [['perseus', 'perseuscl'], ['virgo', 'm87']];
  for (const [mark, close] of pairs) {
    const a = LANDMARKS.find((l) => l.id === mark)!;
    const b = place(close);
    assert.ok(Math.hypot(a.ra - b.ra, a.dec - b.dec) < 0.5, close);
    assert.ok(Math.abs(a.distMpc! / b.distMpc! - 1) < 0.01, close);
  }
});
