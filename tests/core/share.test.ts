import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeShare, encodeShare, type ShareState } from '../../src/core/share.ts';

test('a view survives the way through a link', () => {
  const states: ShareState[] = [
    { view: 'solar', id: 'saturn', offset: [3.5, 1.25, -2], time: Date.UTC(2027, 7, 2, 10, 7), rate: 0.25, real: true, paused: true },
    { view: 'solar', id: 'earth', event: 'solar-total-2027-08-02' },
    { view: 'galaxy', id: 'm42', offset: [1, 2, 3], up: [0, 1, 0] },
    { view: 'universe', scale: 'laniakea', offset: [100, 2, 3], at: [0, 0, 1] },
    { view: 'surface', site: { lat: 36.8, lon: 30.3, heightM: 2500, name: 'TÜBİTAK Ulusal Gözlemevi (Saklıkent)' }, look: [180, 30, 60] },
  ];
  for (const s of states) assert.deepEqual(decodeShare(`#${encodeShare(s)}`), s);
});

test('the place is rounded to a tenth of a degree', () => {
  const s = decodeShare(encodeShare({ view: 'surface', site: { lat: 41.01234, lon: 28.97654, heightM: 40, name: 'Ev' } }))!;
  assert.equal(s.site!.lat, 41);
  assert.equal(s.site!.lon, 29);
});

test('what is no view, or no number, is left out', () => {
  assert.equal(decodeShare('#top'), null);
  assert.equal(decodeShare(''), null);
  const s = decodeShare('#v=solar&id=<img onerror=1>&c=1_NaN_3&t=never&r=1e9&s=95_0_0_X&e="><script>&l=0_0_-5&up=0_0_0')!;
  assert.deepEqual(s, { view: 'solar' });
});
