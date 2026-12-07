import { test } from 'node:test';
import assert from 'node:assert/strict';
import { direction, directionAt, heightWords, moonPhaseName, starKind, whereInSky } from '../../src/surface/skyGuide.ts';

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

test('starKind: colour from the temperature class, size from the luminosity class', () => {
  assert.equal(starKind('M2Ib', 'Betelgeuse'), 'kırmızı süperdev');
  assert.equal(starKind('B8Ia', 'Rigel'), 'mavi-beyaz süperdev');
  assert.equal(starKind('K2IIIp'), 'turuncu dev');
  assert.equal(starKind('G2V'), 'sarı cüce');
  assert.equal(starKind('A0Vvar'), 'beyaz anakol yıldızı');
  assert.equal(starKind('F5IV-V'), 'sarımsı beyaz altdev');
  assert.equal(starKind('M1: comp', 'Capella'), 'sarı dev');
  assert.equal(starKind('M1-M2Ia-Iab'), 'kırmızı süperdev');
  assert.equal(starKind('B1III'), 'mavi-beyaz dev');
  assert.equal(starKind('DA2'), 'beyaz cüce');
  assert.equal(starKind('K0'), 'turuncu yıldız');
  assert.equal(starKind(''), 'yıldız');
});
