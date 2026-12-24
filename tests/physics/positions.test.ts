import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three';
import { RotationAxis, Body, AstroTime } from 'astronomy-engine';
import { rolldown } from 'rolldown';
import type { OrbitModel } from '../../src/physics/orbits.ts';

// The app's modules import each other without file endings, which only a bundler resolves.
const path = (f: string) => fileURLToPath(new URL(`../../${f}`, import.meta.url)).replaceAll('\\', '/');
const entry = 'virtual:orbits';
const bundle = await rolldown({
  input: entry,
  plugins: [{ name: 'entry', resolveId: (id: string) => (id === entry ? id : null), load: (id: string) => (id === entry ? `export * from '${path('src/physics/orbits.ts')}'; export * from '${path('src/physics/theory.ts')}';` : null) }],
});
const { output } = await bundle.generate({ format: 'esm' });
const { TableOrbit, positionFromEccentricAnomaly, solveKepler, FittedMoonOrbit, TheoryOrbit, planetPosition, smallBodyOrbit } = (await import(
  `data:text/javascript;base64,${Buffer.from(output[0].code).toString('base64')}`
)) as typeof import('../../src/physics/orbits.ts') & typeof import('../../src/physics/theory.ts');

const json = (f: string) => JSON.parse(readFileSync(new URL(`../../src/data/${f}`, import.meta.url), 'utf8'));
const planets = json('planets.json').planets;
const at = (m: OrbitModel, d: number) => {
  const el = m.elements(d);
  return positionFromEccentricAnomaly(el, solveKepler(el.M, el.e), new Vector3());
};
const degrees = (a: Vector3, b: Vector3) => (a.angleTo(b) * 180) / Math.PI;
const AU = 149_597_870.7;

// JPL Horizons, heliocentric ecliptic J2000 (km), 2026-Dec-24 00:00 TDB.
test('Jupiter stands where JPL Horizons puts it', () => {
  const jup = new TheoryOrbit(new TableOrbit(planets.find((p: { id: string }) => p.id === 'jupiter').orbit), (d, o) => planetPosition('jupiter', d, o), 5);
  const jpl = new Vector3(-5.909574571480299e8, 5.359365575227144e8, 1.099563883214524e7);
  const p = at(jup, 9853.5).multiplyScalar(AU);
  assert.ok(degrees(p, jpl) < 0.02, `${degrees(p, jpl)}°`);
  assert.ok(Math.abs(p.length() / jpl.length() - 1) < 2e-4);
});

test('a planet stands on its drawn ellipse and in the place of the theory, whatever the date', () => {
  for (const { id, orbit } of planets) {
    const m = new TheoryOrbit(new TableOrbit(orbit), (d, o) => planetPosition(id, d, o), 5);
    for (const d of [-30_000, 0, 9853.5, 20_000]) {
      const a = at(m, d);
      const b = planetPosition(id, d, new Vector3());
      assert.ok(a.distanceTo(b) / b.length() < 1e-7, `${id} ${d}`);
    }
  }
});

test('the moons are fitted to JPL within a few degrees, the large ones within a tenth', () => {
  const { moons } = json('generated/orbits.json');
  for (const [id, f] of Object.entries<{ errDeg: number }>(moons)) assert.ok(f.errDeg < 3, `${id} ${f.errDeg}`);
  for (const id of ['io', 'europa', 'ganymede', 'callisto', 'titan', 'triton', 'rhea', 'titania', 'charon']) assert.ok(moons[id].errDeg <= 0.1, id);
  assert.ok(FittedMoonOrbit.of('io') && !FittedMoonOrbit.of('dactyl'));
});

test('a small body passes from one set of elements to the next without a jump', () => {
  const m = smallBodyOrbit('churyumov')!;
  const t = json('generated/orbits.json').small.churyumov[5][0];
  assert.ok(at(m, t - 1e-6).distanceTo(at(m, t + 1e-6)) < 1e-6);
});

test("the Earth's turn: the IAU meridian agrees with astronomy-engine", () => {
  const r = planets.find((p: { id: string }) => p.id === 'earth').rotation;
  const utc = 9853.5;
  const axis = RotationAxis(Body.Earth, new AstroTime(utc));
  const w = r.w0Deg + r.wDotDegPerDay * (utc + 69.184 / 86400);
  const off = ((w - axis.spin + 540) % 360) - 180;
  // Both measure from the equator's node, whose own right ascension moves with precession.
  assert.ok(Math.abs(off) < 0.5, `${off}°`);
});
