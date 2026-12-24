import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { flybyAt, flybyId, flybyJd, flybySize, LUNAR_KM, type FlybyList } from '../../src/core/flybys.ts';

const list = JSON.parse(readFileSync(new URL('../../public/data/asteroids.json', import.meta.url), 'utf8')) as FlybyList;

test('each asteroid is nearest at its date, at the distance listed', () => {
  assert.ok(list.items.length > 100);
  const o = { x: 0, y: 0, z: 0 };
  for (const f of list.items) {
    // Tables of poorly known ones may be from a newer orbit than the list's.
    const jd = flybyJd(f);
    assert.ok(flybyAt(f, jd, o), f.name);
    const d = Math.hypot(o.x, o.y, o.z);
    assert.ok(Math.abs(d - f.km) < f.km * 0.12 + 5000, `${f.name}: ${d.toFixed(0)} / ${f.km}`);
    flybyAt(f, jd + 2, o);
    assert.ok(Math.hypot(o.x, o.y, o.z) > d);
  }
  assert.equal(new Set(list.items.map(flybyId)).size, list.items.length);
});

test('Apophis 2029: a tenth of the way to the Moon, measured size', () => {
  const a = list.items.find((f) => f.id === '99942')!;
  assert.ok(a.km / LUNAR_KM < 0.11 && a.d === 340);
  assert.ok(flybySize(a).measured);
  const s = flybySize({ ...a, d: undefined, h: 22 });
  assert.ok(Math.abs(s.low - 106) < 3 && Math.abs(s.high - 237) < 4);
});
