import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLatest } from '../../src/localgroup/latest.ts';

test('only the newest request gets an answer; older ones resolve null', async () => {
  const sent: number[] = [];
  const l = createLatest<number, string>((id) => sent.push(id));
  const a = l.request(1);
  const b = l.request(2);
  const c = l.request(3);
  l.resolve(sent[0], 'old');
  l.resolve(sent[2], 'new');
  assert.equal(await a, null);
  assert.equal(await b, null);
  assert.equal(await c, 'new');
});

test('a late answer for a superseded id is ignored', async () => {
  const sent: number[] = [];
  const l = createLatest<number, string>((id) => sent.push(id));
  const a = l.request(1);
  l.resolve(sent[0], 'first');
  assert.equal(await a, 'first');
  const b = l.request(2);
  l.resolve(sent[0], 'stale');
  l.resolve(sent[1], 'second');
  assert.equal(await b, 'second');
});
