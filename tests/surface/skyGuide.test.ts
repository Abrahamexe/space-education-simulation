import { test } from 'node:test';
import assert from 'node:assert/strict';
import { direction, directionAt, heightWords, moonPhaseName, whereInSky } from '../../src/surface/skyGuide.ts';

test('directions: eight points, wrap at 360°', () => {
  assert.equal(direction(0), 'kuzey');
  assert.equal(direction(359), 'kuzey');
  assert.equal(direction(134), 'güneydoğu');
  assert.equal(directionAt(270), 'batıda');
  assert.equal(direction(-90), 'batı');
});

test('heights and a full phrase', () => {
  assert.equal(heightWords(5), 'ufka yakın');
  assert.equal(heightWords(85), 'tam tepede');
  assert.equal(whereInSky(140, 18.4), 'güneydoğuda, alçakta (18°)');
});

test('moon phases', () => {
  assert.equal(moonPhaseName(0.01, true), 'yeni ay');
  assert.equal(moonPhaseName(0.2, true), 'büyüyen hilal');
  assert.equal(moonPhaseName(0.5, false), 'son dördün');
  assert.equal(moonPhaseName(0.99, true), 'dolunay');
});
