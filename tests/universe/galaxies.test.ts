import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { extraOf, inLaniakea, PLACES } from '../../src/config/closeups.ts';
import { LANIAKEA_GALAXIES } from '../../src/config/laniakea.ts';
import { acrossLy, bodyOf, markTwins, paintOf, readList, shapeOf } from '../../src/universe/catalog/entry.ts';
import { paintGalaxy } from '../../src/universe/catalog/paint.ts';

const root = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url));
const list = readList(JSON.parse(inflateSync(root('public/data/universe/galaxies.json.z')).toString()));
const by = (name: string) => list.find((e) => e.name === name)!;
markTwins(list, PLACES.filter((p) => p.kind === 'galaxy').map((p) => ({ id: p.id, names: `${p.name} ${extraOf(p.id)?.name ?? ''}`, ra: p.ra, dec: p.dec })));
const facts = { type: '', stats: [], text: '' };

test('the list is whole and in order', () => {
  const src = root('src/universe/catalog/galaxies.ts').toString();
  assert.equal(list.length, Number(/GALAXY_COUNT = (\d+)/.exec(src)![1]));
  assert.equal(new Set(list.map((e) => e.id)).size, list.length);
  for (let i = 1; i < list.length; i++) assert.ok(list[i].distMpc >= list[i - 1].distMpc);
  for (const e of list) assert.ok(e.distMpc > 0 && e.maj > 0 && e.min > 0 && e.min <= e.maj && Math.abs(e.dec) <= 90, e.name);
});

test('known galaxies stand where they are known to', () => {
  // Independent values: NED, Cepheids and the tip of the giant branch.
  for (const [name, mpc, tol] of [['NGC 5457', 6.8, 0.1], ['NGC 4258', 7.6, 0.05], ['NGC 4472', 16.5, 0.1], ['NGC 1365', 18.6, 0.12], ['NGC 4594', 9.5, 0.2]] as const)
    assert.ok(Math.abs(by(name).distMpc / mpc - 1) < tol, `${name} ${by(name).distMpc}`);
});

test('a galaxy with a place of its own is found under it', () => {
  for (const [name, id] of [['NGC 5194', 'm51'], ['NGC 4594', 'm104'], ['NGC 4303', 'm61'], ['NGC 5128', 'cena'], ['NGC 1365', 'ngc1365']]) assert.equal(by(name).twin, id, name);
  const named = new Set(list.map((e) => e.twin).filter(Boolean));
  // The list has NGC and IC numbers only.
  const missing = LANIAKEA_GALAXIES.filter((g) => !g.id.startsWith('eso') && inLaniakea(PLACES.find((p) => p.id === g.id)!) && !named.has(g.id));
  assert.deepEqual(missing.map((g) => g.id), []);
  // One place, one galaxy (a pair in one picture has two).
  for (const id of named) assert.ok(list.filter((e) => e.twin === id).length <= 2, `${id}: ${list.filter((e) => e.twin === id).map((e) => e.name)}`);
});

test('hand-made and listed distances agree', () => {
  for (const e of list) {
    const p = e.twin && PLACES.find((x) => x.id === e.twin);
    if (p) assert.ok(Math.abs(e.distMpc / p.distMpc! - 1) < 0.25, `${e.name} ${e.distMpc} ${p.id} ${p.distMpc}`);
  }
});

test('types in words, and the tilt from the flattening', () => {
  assert.equal(shapeOf('E'), 'elliptical');
  assert.equal(shapeOf('E-S0'), 'lens');
  assert.equal(shapeOf('S0-a'), 'spiral');
  assert.equal(shapeOf('SABc'), 'spiral');
  assert.equal(shapeOf('SBbc'), 'barred');
  assert.equal(shapeOf('IB'), 'irregular');
  assert.equal(shapeOf('S?'), 'unknown');
  const e = by('NGC 5457');
  assert.ok(paintOf({ ...e, maj: 10, min: 10 })!.incDeg < 1);
  assert.ok(Math.abs(paintOf({ ...e, maj: 10, min: 5 })!.incDeg - 61) < 2);
  assert.equal(paintOf({ ...e, maj: 10, min: 1 })!.incDeg, 90);
  assert.equal(paintOf({ ...e, type: 'SBcd' })!.stage, 6);
  assert.equal(paintOf({ ...e, type: 'SABa' })!.bar, 0.5);
  assert.equal(paintOf({ ...e, type: 'SBm' })!.stage, 9);
});

test('every galaxy becomes a body of its measured size', () => {
  for (const e of list) {
    const d = bodyOf(e, facts);
    assert.ok(d.framePc > 0 && Number.isFinite(d.framePc), e.name);
    assert.ok(!!d.image !== !!d.stellar, e.name);
    if (d.image) assert.ok(Math.abs(((d.image.widthPc / 1.55) * 3.26156) / acrossLy(e) - 1) < 1e-6, e.name);
  }
});

test('a painted galaxy lies on black sky, turned as it was measured, and is the same each time', () => {
  const n = 160;
  const spiral = { look: 'spiral', stage: 4, bar: 0.5, q: 0.4, incDeg: 68, majorDeg: 30, seed: 5 } as const;
  const a = paintGalaxy(spiral, n);
  assert.deepEqual(a, paintGalaxy(spiral, n));
  for (const look of ['spiral', 'lens', 'irregular'] as const)
    for (const incDeg of [20, 68, 90]) {
      const px = paintGalaxy({ ...spiral, look, incDeg }, n);
      for (let i = 0; i < n; i++) for (const o of [i, (n - 1) * n + i, i * n, i * n + n - 1]) assert.ok(px[o * 4] + px[o * 4 + 1] + px[o * 4 + 2] < 6, `${look} ${incDeg}: edge`);
    }
  // Light-weighted axis of the picture.
  let [xx, yy, xy] = [0, 0, 0];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const w = a[(j * n + i) * 4 + 1];
      const [x, y] = [i - n / 2, n / 2 - j];
      xx += w * x * x;
      yy += w * y * y;
      xy += w * x * y;
    }
  assert.ok(Math.abs((Math.atan2(2 * xy, xx - yy) * 90) / Math.PI - 30) < 6);
});
