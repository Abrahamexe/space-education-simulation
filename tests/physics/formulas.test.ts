import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as F from '../../src/physics/formulas.ts';

const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a / b - 1) < tol, `${what}: ${a}, expected ${b}`);

test('black holes: the Sun’s horizon is 2.95 km, M87* casts a shadow of ~40 microarcseconds', () => {
  near(F.schwarzschildKm(1), 2.953, 1e-3, 'rs');
  near(F.shadowUas(6.5e9, 16.8e6), 39.7, 0.02, 'M87* (EHT: 42 ± 3)');
  near(F.shadowUas(4.3e6, 8178), 54, 0.02, 'Sgr A* (EHT: 51.8 ± 2.3)');
});
test('stars and planets', () => {
  near(F.luminositySun(1, 5772), 1, 1e-9, 'Sun');
  near(F.wienNm(5772), 502, 1e-3, 'Wien');
  near(F.keplerAu(1, 1), 1, 1e-9, 'Earth');
  near(F.keplerMassSun(19.8, 50.13), 3.09, 0.01, 'Sirius A + B');
  near(F.equilibriumK(5772, 1, 1), 255, 0.01, 'Earth');
  near(F.keplerDays(384_400, 398_600 + 4903), 27.3, 0.01, 'Moon');
  const gm = 398_600;
  near(F.gravityMs2(gm, 6371), 9.82, 0.01, 'g');
  near(F.escapeKms(gm, 6371), 11.19, 0.01, 'escape');
  near(F.densityKgM3(gm, 6371), 5514, 0.01, 'density');
});
test('distances and look-back time', () => {
  near(F.parallaxPc(768.07), 1.302, 1e-3, 'Proxima');
  near(F.distanceModulus(783_000), 24.47, 1e-3, 'M31');
  near(F.lookbackGyr(1, 70, 0.3), 7.73, 0.01, 'z = 1');
  near(F.comovingIn(1, 70, 0.3), 3303.8, 1e-3, 'z = 1, comoving');
  near(F.comovingIn(1, 70, 1), (2 * 299_792.458 / 70) * (1 - Math.SQRT1_2), 1e-5, 'matter only: exact');
  near(F.lookbackGyr(1090, 70, 0.3), 13.46, 0.01, 'almost the age');
});
test('sky coordinates', () => {
  const [l, b] = F.galactic(266.405, -28.936);
  assert.ok((l < 0.01 || l > 359.99) && Math.abs(b) < 0.01, `${l} ${b}`);
  near(F.galactic(10.6847, 41.2687)[0], 121.17, 1e-3, 'M31');
  assert.deepEqual(F.sexagesimal(-(29 + 59 / 60 + 59.96 / 3600), 1), { sign: '−', a: 30, b: 0, c: '0.0' });
});
test('between two points', () => {
  const m = F.between([1, 0, 0], [0, 1, 0]);
  near(m.distance, Math.SQRT2, 1e-9, 'd');
  near(m.angleDeg, 90, 1e-9, 'angle');
  near(F.between([2, 0, 0], [0, 2, 0], [2, 2, 0]).angleDeg, 90, 1e-9, 'from elsewhere');
});
