import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const json = JSON.parse(readFileSync(new URL('../../src/data/generated/lgevidence.json', import.meta.url), 'utf8'));

test('dwarf table has the evidence dwarfs with kinematics', () => {
  for (const id of ['draco', 'segue1', 'fornax', 'leo1']) {
    const d = json.dwarfs.find((x: { id: string }) => x.id === id);
    assert.ok(d, `missing ${id}`);
    assert.ok(d.sigma > 0 && d.rhPc > 0, id);
    assert.ok(d.posKpc.every(Number.isFinite), id);
    assert.ok(typeof d.ref === 'string' && d.ref.length > 0);
  }
});

test('Leo I sits ~260 kpc from the Galactic centre', () => {
  const d = json.dwarfs.find((x: { id: string }) => x.id === 'leo1');
  const r = Math.hypot(...d.posKpc);
  assert.ok(r > 240 && r < 280, `r ${r}`);
});

test('Sgr members: xyz triplets, more than 1000 stars, finite', () => {
  const b = readFileSync(new URL('../../public/data/localgroup/sgr.bin', import.meta.url));
  const f = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  assert.equal(f.length % 3, 0);
  assert.ok(f.length / 3 > 1000);
  assert.ok(f.every(Number.isFinite));
});

test('Magellanic Stream: x y z NHI quads with a distance note', () => {
  const b = readFileSync(new URL('../../public/data/localgroup/ms.bin', import.meta.url));
  const f = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  assert.equal(f.length % 4, 0);
  assert.ok(f.length / 4 > 500);
  assert.ok(typeof json.msDistanceNote === 'string' && json.msDistanceNote.length > 20);
});
