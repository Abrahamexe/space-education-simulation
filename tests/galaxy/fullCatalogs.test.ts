import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const { counts } = JSON.parse(readFileSync('src/data/generated/catalogs.json', 'utf8')) as { counts: Record<string, number> };

// The menu shows these counts before a file is fetched; every row needs a place in space.
for (const [kind, count] of Object.entries(counts)) {
  test(`catalogue ${kind}: complete, placed, near to far`, () => {
    const { cols, rows } = JSON.parse(inflateSync(readFileSync(`public/data/catalog/${kind}.json.z`)).toString()) as { cols: string[]; rows: unknown[][] };
    assert.equal(rows.length, count);
    const [name, ra, dec, dist] = ['name', 'ra', 'dec', 'dist'].map((c) => cols.indexOf(c));
    let last = 0;
    for (const r of rows) {
      assert.ok(typeof r[name] === 'string' && r[name], 'has a name');
      assert.ok((r[ra] as number) >= 0 && (r[ra] as number) <= 360 && Math.abs(r[dec] as number) <= 90, `${r[name]}: position`);
      assert.ok((r[dist] as number) > 0 && (r[dist] as number) >= last, `${r[name]}: distance`);
      last = r[dist] as number;
    }
    assert.equal(new Set(rows.map((r) => `${r[name]} ${r[ra]} ${r[dec]}`)).size, rows.length, 'no row twice');
  });
}
