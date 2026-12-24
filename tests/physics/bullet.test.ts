import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

/** The figures the lesson quotes (src/ui/lessons/bullet.ts) against the baked calculation. */
test('the Bullet Cluster lesson quotes its own calculation', () => {
  const z = gunzipSync(readFileSync('public/data/universe/bullet.bin.gz'));
  const d = JSON.parse(z.subarray(4, 4 + z.readUInt32LE(0)).toString()) as { track: number[][]; halos: { m: number; rs: number }[] };
  const src = readFileSync('src/ui/lessons/bullet.ts', 'utf8');
  const near = (t: number) => d.track.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a));
  const speed = (i: number) => (Math.abs(d.track[i + 1][2] - d.track[i + 1][1] - d.track[i - 1][2] + d.track[i - 1][1]) / (d.track[i + 1][0] - d.track[i - 1][0])) * 977.8;
  const today = near(Number(/TODAY = ([\d.]+)/.exec(src)![1]));
  assert.ok(Math.abs(Math.abs(today[2] - today[1]) - 0.72) < 0.02, 'as far apart as they are seen');
  assert.ok(Math.abs(speed(d.track.indexOf(near(0))) - Number(/PASS = (\d+)/.exec(src)![1])) < 30, 'speed of the passage');
  const main = /MAIN = \{ m: ([\d.]+), rs: ([\d.]+)/.exec(src)!;
  assert.deepEqual([d.halos[0].m, d.halos[0].rs], [Number(main[1]), Number(main[2])]);
});
