import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { OrbiterKind } from '../core/orbiterKinds';
import { add, dish, fittings, mats, panel, seeded, strut, tiangong, tile, wing } from './schematic';

type Kit = ReturnType<typeof mats> & { scrap: MeshStandardMaterial; soot: MeshStandardMaterial };

function kit(env: Texture, mirror: number): Kit {
  const base = mats();
  const all: Kit = {
    ...base,
    scrap: new MeshStandardMaterial({ color: 0x9a9c9e, metalness: 0.8, roughness: 0.42, side: DoubleSide, normalMap: base.foil.normalMap }),
    soot: new MeshStandardMaterial({ color: 0x3a3632, metalness: 0.6, roughness: 0.5, side: DoubleSide }),
  };
  for (const m of Object.values(all)) {
    m.envMap = env;
    m.envMapIntensity = mirror;
  }
  return all;
}

/** Two wings along x, each of n panels, tipped towards the Sun side. */
function wings(g: Group, m: Kit, half: number, n: number, w: number, h: number, tilt = 0): void {
  for (const dir of [1, -1] as const) {
    const a = new Group();
    wing(a, m, Math.max(0.25, w * 0.25), n, w, h, dir);
    a.position.x = dir * half;
    a.rotation.x = tilt;
    g.add(a);
  }
}

/** A tank with its domes, the engine below, the payload's ring on top. */
function stage(g: Group, m: Kit, k: OrbiterKind, seg: number): void {
  const [d, l] = k.body;
  const r = d / 2;
  const skin = m[k.skin ?? 'white'];
  const bell = Math.min(d * 0.8, l * 0.28);
  const tank = l - bell - r * 0.5;
  const y0 = -l / 2 + bell;
  add(g, tile(new CylinderGeometry(r, r, tank * 0.62, seg), 6, 2), skin, 0, y0 + tank * 0.66, 0);
  add(g, new CylinderGeometry(r * 0.985, r * 0.985, tank * 0.1, seg), m.dark, 0, y0 + tank * 0.31, 0);
  add(g, tile(new CylinderGeometry(r, r * 0.96, tank * 0.27, seg), 6, 1), k.skin === 'white' ? m.silver : skin, 0, y0 + tank * 0.135, 0);
  for (const y of [0.36, 0.97]) add(g, new CylinderGeometry(r * 1.012, r * 1.012, l * 0.012, seg), m.silver, 0, y0 + tank * y, 0);
  // The forward dome in its ring, and the cone that carried the satellite.
  const dome = add(g, new SphereGeometry(r * 0.94, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.foil, 0, y0 + tank * 0.97, 0);
  dome.scale.y = 0.42;
  add(g, new CylinderGeometry(r * 0.42, r * 0.62, r * 0.42, seg, 1, true), m.dish, 0, y0 + tank * 0.97 + r * 0.36, 0);
  // The after dome, the thrust frame, the nozzle.
  const aft = add(g, new SphereGeometry(r * 0.9, seg, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m.gold, 0, y0, 0);
  aft.scale.y = 0.3;
  add(g, new CylinderGeometry(bell * 0.1, bell * 0.13, bell * 0.3, 14), m.silver, 0, y0 - bell * 0.2, 0);
  add(g, new CylinderGeometry(bell * 0.12, bell * 0.44, bell * 0.72, seg, 1, true), m.soot, 0, y0 - bell * 0.62, 0);
  // Feed lines, cable duct, gas bottles.
  add(g, new BoxGeometry(d * 0.05, tank * 0.9, d * 0.03), m.white, r * 1.01, y0 + tank * 0.5, 0);
  add(g, new CylinderGeometry(d * 0.02, d * 0.02, tank * 0.8, 8), m.silver, 0, y0 + tank * 0.5, r * 1.02);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    add(g, new SphereGeometry(d * 0.075, 12, 8), i % 2 ? m.gold : m.silver, Math.cos(a) * r * 0.62, y0 - r * 0.18, Math.sin(a) * r * 0.62);
  }
}

/** A torn sheet: a plane with a ragged edge, creased and bent. */
function sheet(rnd: () => number, w: number, h: number, bend: number, fine = 44): BufferGeometry {
  const g = new PlaneGeometry(1, 1, fine, fine);
  const p = g.attributes.position as BufferAttribute;
  const a = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [p.getX(i), p.getY(i)];
    const rim = Math.max(Math.abs(x), Math.abs(y)) * 2;
    const ang = Math.atan2(y, x);
    const tear = 1 - 0.26 * rim * (0.5 + 0.5 * Math.sin(ang * 5 + a[0]) * Math.cos(ang * 3 + a[1])) - (rim > 0.99 ? 0.07 * rnd() : 0);
    // Folds run every way, each smaller than the last; near the edge the sheet curls.
    let crease = 0;
    for (let j = 0; j < 5; j++) {
      const t = a[j % 4] * (j + 1.7);
      const u = (x * Math.cos(t) + y * Math.sin(t)) * (1.5 + j * 1.35) + a[(j + 1) % 4];
      crease += (Math.abs(u - Math.floor(u) - 0.5) - 0.25) * (0.34 / (1 + j * 0.9));
    }
    crease += rim * rim * rim * 0.12 * Math.sin(ang * 3 + a[2]);
    p.setXYZ(i, x * w * tear, y * h * tear, (crease + bend * x * x * 2.4 - bend * 0.2) * Math.min(w, h));
  }
  g.computeVertexNormals();
  return g;
}

/** Pieces of a satellite blown apart: torn skin, a corner of a panel, a bracket with its strut, crumpled foil. */
function shard(g: Group, m: Kit, i: number, fine: number): void {
  const rnd = seeded(97 + i * 131);
  const s = 0.3;
  if (i === 0) {
    add(g, sheet(rnd, s, s * 0.7, 0.5, fine), m.scrap);
    add(g, sheet(rnd, s * 0.4, s * 0.3, 0.8, fine), m.gold, s * 0.12, s * 0.08, s * 0.1, 0.9, 0.4, 0.2);
    strut(g, m.silver, new Vector3(-s * 0.4, -s * 0.2, s * 0.03), new Vector3(s * 0.2, s * 0.26, s * 0.1), s * 0.016);
  } else if (i === 1) {
    add(g, tile(sheet(rnd, s * 0.9, s * 0.8, 0.08, fine), 3, 3), m.cells);
    add(g, sheet(rnd, s * 0.92, s * 0.84, 0.08, fine), m.scrap, 0, 0, -s * 0.05);
    for (let k = 0; k < 3; k++) strut(g, m.silver, new Vector3(s * (0.3 - k * 0.2), s * 0.3, 0), new Vector3(s * (0.42 - k * 0.24), s * (0.5 + 0.06 * k), s * 0.12 * (k - 1)), s * 0.006);
  } else if (i === 2) {
    add(g, new BoxGeometry(s * 0.34, s * 0.2, s * 0.26), m.scrap, -s * 0.2, 0, 0, 0.2, 0.3, 0.1);
    add(g, new CylinderGeometry(s * 0.09, s * 0.09, s * 0.14, 16), m.dark, -s * 0.24, s * 0.14, 0, 0.2, 0, 0.1);
    strut(g, m.silver, new Vector3(-s * 0.1, 0, 0), new Vector3(s * 0.5, s * 0.12, s * 0.05), s * 0.03);
    strut(g, m.silver, new Vector3(s * 0.1, 0, 0), new Vector3(s * 0.36, -s * 0.2, -s * 0.06), s * 0.022);
    add(g, sheet(rnd, s * 0.36, s * 0.26, 0.9, fine), m.gold, s * 0.1, -s * 0.02, s * 0.1, 0.5, 0.8, 0);
  } else {
    add(g, sheet(rnd, s, s * 0.6, 1, fine), m.gold);
    add(g, sheet(rnd, s * 0.7, s * 0.7, 0.9, fine), m.scrap, s * 0.05, s * 0.02, s * 0.05, 1.1, 0.5, 0.3);
    add(g, sheet(rnd, s * 0.5, s * 0.4, 1.2, fine), m.gold, -s * 0.1, -s * 0.06, s * 0.12, 0.3, 1.4, 0.7);
  }
}

/** The station's truss across, its modules along the way of flight, four pairs of wings, the radiators. */
function iss(g: Group, m: Kit): void {
  add(g, new BoxGeometry(94, 2.6, 2.6), m.silver);
  add(g, new BoxGeometry(94, 1.4, 2.8), m.dark);
  for (const [z, l, r] of [[8, 8.5, 2.2], [17, 7.5, 2.2], [-8, 9, 2.1], [-20, 13, 2], [-33, 12, 1.9]]) add(g, new CylinderGeometry(r, r, l, 20), m.white, 0, -3.4, z, Math.PI / 2);
  for (const z of [12.6, -2.8, -13, -26.5]) add(g, new CylinderGeometry(1.2, 1.2, 3, 16), m.silver, 0, -3.4, z, Math.PI / 2);
  add(g, new CylinderGeometry(2.2, 2.2, 11, 20), m.white, 8.5, -3.4, 19, 0, 0, Math.PI / 2);
  add(g, new CylinderGeometry(2.2, 2.2, 7, 20), m.white, -6.5, -3.4, 19, 0, 0, Math.PI / 2);
  for (const x of [-49, -36, 36, 49])
    for (const z of [1, -1]) {
      add(g, panel(4.6, 0.08, 33), m.cells, x - 2.6, 0, z * 19.5);
      add(g, panel(4.6, 0.08, 33), m.cells, x + 2.6, 0, z * 19.5);
      add(g, new BoxGeometry(0.5, 0.5, 35), m.silver, x, 0, z * 18.5);
    }
  for (const x of [-13, 13]) for (const e of [-3.6, 0, 3.6]) add(g, new BoxGeometry(3.3, 0.12, 21), m.white, x + e, -1, -12);
  for (const z of [1, -1]) add(g, panel(12, 0.06, 3), m.cells, z * 8.4, -3.4, -33);
}

function build(k: OrbiterKind, m: Kit, full: boolean): Group {
  const g = new Group();
  const [w, l] = k.body;
  const seg = full ? 48 : 16;
  if (k.build === 'iss') iss(g, m);
  else if (k.build === 'tiangong') {
    // Built with materials of its own: they take on this kit's surroundings.
    g.add(tiangong());
    g.traverse((o) => {
      const s = (o as Mesh).material as MeshStandardMaterial | undefined;
      if (s) [s.envMap, s.envMapIntensity] = [m.white.envMap, m.white.envMapIntensity];
    });
  } else if (k.build === 'shard') shard(g, m, Number(k.key.slice(-1)), full ? 44 : 8);
  else if (k.build === 'stage') stage(g, m, k, seg);
  else if (k.build === 'torus') {
    // Breeze-M: the main tank with its engine in a ring-shaped drop tank.
    add(g, new CylinderGeometry(w * 0.29, w * 0.29, l * 0.9, seg), m.gold, 0, l * 0.05, 0);
    const t = add(g, new TorusGeometry(w * 0.37, w * 0.13, full ? 20 : 10, seg), m.gold, 0, -l * 0.05, 0, Math.PI / 2);
    t.scale.z = 1.8;
    for (const y of [0.18, -0.26]) add(g, new CylinderGeometry(w * 0.495, w * 0.495, l * 0.03, seg, 1, true), m.dish, 0, l * y, 0);
    add(g, new CylinderGeometry(w * 0.24, w * 0.31, l * 0.16, seg, 1, true), m.dish, 0, l * 0.5, 0);
    add(g, new CylinderGeometry(w * 0.03, w * 0.12, l * 0.3, 20, 1, true), m.soot, 0, -l * 0.52, 0);
    for (let i = 0; i < 4; i++) add(g, new BoxGeometry(0.3, 0.4, 0.3), m.silver, Math.cos(i * 1.57 + 0.7) * w * 0.3, l * 0.42, Math.sin(i * 1.57 + 0.7) * w * 0.3);
  } else if (k.build === 'spheres') {
    // Fregat: six welded spheres in a ring, the engine in the middle.
    const r = w * 0.19;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(g, new SphereGeometry(r, full ? 32 : 12, full ? 24 : 8), i % 3 ? m.foil : m.white, Math.cos(a) * w * 0.31, 0, Math.sin(a) * w * 0.31);
      add(g, new SphereGeometry(r * 0.36, 14, 10), m.dark, Math.cos(a + 0.52) * w * 0.4, -r * 0.5, Math.sin(a + 0.52) * w * 0.4);
    }
    add(g, new CylinderGeometry(w * 0.32, w * 0.36, r * 0.35, seg, 1, true), m.dish, 0, r * 1.02, 0);
    add(g, new CylinderGeometry(w * 0.04, w * 0.12, r * 1.4, 20, 1, true), m.soot, 0, -r * 1.1, 0);
  } else if (k.build === 'fin') {
    // Starlink, first generation: a flat body, one long wing standing up from its edge.
    add(g, new BoxGeometry(w, 0.18, l), m.silver);
    add(g, new BoxGeometry(w * 0.96, 0.03, l * 0.94), m.white, 0, -0.105, 0);
    for (const x of [-0.95, -0.32, 0.32, 0.95]) add(g, new BoxGeometry(0.56, 0.04, 0.95), m.dark, x, -0.12, 0);
    for (const x of [-1, 1]) add(g, new CylinderGeometry(0.24, 0.24, 0.12, 20), m.white, x, 0.14, 0.3);
    const a = new Group();
    for (let i = 0; i < 12; i++) {
      add(a, panel(2.76, 0.03, 0.66), m.cells, 0, 0, 0.5 + i * 0.68);
      if (full) add(a, new BoxGeometry(2.8, 0.05, 0.03), m.silver, 0, 0, 0.16 + i * 0.68);
    }
    for (const x of [1, -1]) add(a, new BoxGeometry(0.04, 0.06, 8.1), m.silver, x * 1.39, 0, 4.2);
    a.position.set(0, 0.1, l / 2);
    a.rotation.x = -0.9;
    g.add(a);
  } else if (k.build === 'twin') {
    // The second: a larger body between two wings.
    add(g, new BoxGeometry(l, 0.22, w), m.silver);
    add(g, new BoxGeometry(l * 0.96, 0.03, w * 0.96), m.white, 0, -0.125, 0);
    for (const x of [-0.65, 0.65]) for (const z of [-1.2, 0, 1.2]) add(g, new BoxGeometry(1.1, 0.04, 1), m.dark, x, -0.15, z);
    for (const z of [-1.4, 1.4]) add(g, new CylinderGeometry(0.3, 0.3, 0.16, 20), m.white, 0, 0.18, z);
    wings(g, m, l / 2, full ? 12 : 6, full ? 1.06 : 2.12, w, 0.35);
  } else if (k.build === 'cube') {
    add(g, new BoxGeometry(w, l, w), m.cells);
    for (const x of [1, -1]) for (const z of [1, -1]) add(g, new BoxGeometry(0.009, l * 1.03, 0.009), m.silver, (x * w) / 2, 0, (z * w) / 2);
    add(g, new CylinderGeometry(w * 0.36, w * 0.36, 0.02, 24), m.dark, 0, -l / 2 - 0.006, 0);
    for (const dir of [1, -1]) {
      add(g, new BoxGeometry(0.36, 0.004, 0.19), m.cells, dir * 0.25, l / 2, 0);
      add(g, new BoxGeometry(0.36, 0.003, 0.2), m.white, dir * 0.25, l / 2 - 0.004, 0);
      strut(g, m.silver, new Vector3(0, -l / 2, dir * 0.05), new Vector3(dir * 0.05, -l / 2 - 0.04, dir * 0.3), 0.0016);
    }
  } else if (k.build === 'drum') {
    add(g, tile(new CylinderGeometry(w / 2, w / 2, l * 0.72, seg), 24, 8), m.cells);
    for (const y of [-0.36, 0, 0.36]) add(g, new CylinderGeometry(w * 0.505, w * 0.505, l * 0.02, seg), m.silver, 0, l * y, 0);
    add(g, new CylinderGeometry(w * 0.46, w * 0.46, l * 0.74, seg), m.foil);
    add(g, new CylinderGeometry(0.12, 0.12, 0.9, 12), m.silver, 0, l * 0.36 + 0.45, 0);
    add(g, dish(0.7, 0.22), m.dish, 0, l * 0.36 + 0.75, 0.2, 1.1);
    add(g, new CylinderGeometry(0.1, 0.34, 0.5, 20, 1, true), m.soot, 0, -l * 0.36 - 0.25, 0);
  } else {
    const deep = k.build === 'geo' ? w * 1.05 : w;
    add(g, tile(new BoxGeometry(w, l, deep), 3, 4), k.build === 'geo' ? m.foil : m.gold);
    if (full) fittings(g, m, w, l, deep, false);
    const room = k.sizeM / 2 - w / 2;
    const n = Math.max(2, Math.min(5, Math.round(room / 2.6)));
    const len = room / (n + 0.25);
    wings(g, m, w / 2, n, len, k.build === 'geo' ? 2.6 : Math.min(len * 1.1, l * 0.75), 0.3);
    if (k.build === 'geo') {
      // The north and south sides shed heat; two large reflectors look down to the Earth.
      for (const dir of [1, -1]) add(g, new BoxGeometry(0.05, l * 0.9, deep * 1.25), m.white, dir * (w / 2 + 0.03), 0, 0);
      for (const dir of [1, -1]) {
        strut(g, m.silver, new Vector3(0, -l * 0.42, (dir * deep) / 2), new Vector3(0, -l * 0.5, dir * (deep / 2 + 0.7)), 0.05);
        add(g, dish(1.25, 0.32), m.dish, 0, -l * 0.42, dir * (deep / 2 + 1.5), Math.PI - dir * 0.5);
      }
      add(g, new BoxGeometry(w * 0.7, 0.5, deep * 0.7), m.gold, 0, -l / 2 - 0.2, 0);
    } else if (k.build === 'nav') {
      // An array of helical antennas on the side that faces the Earth.
      for (let i = 0; i < 12; i++) {
        const [r, a] = i < 4 ? [0.24, (i / 4) * Math.PI * 2] : [0.68, (i / 8) * Math.PI * 2];
        add(g, new CylinderGeometry(0.07, 0.1, 0.75, 12), m.white, Math.cos(a) * r, -l / 2 - 0.36, Math.sin(a) * r);
      }
    } else {
      add(g, new CylinderGeometry(w * 0.22, w * 0.22, l * 0.3, 24), m.dark, 0, -l / 2 - l * 0.12, 0);
      add(g, dish(w * 0.28, w * 0.1), m.dish, w * 0.25, -l / 2 - 0.12, w * 0.3, Math.PI);
    }
  }
  return g;
}

let kits: { near: Kit; many: Kit } | null = null;

const kitFor = (env: Texture) => (kits ??= { near: kit(env, 0.45), many: kit(env, 1.1) });

/** The model for a look from close up (metres, +y away from the Earth, +x across the orbit). */
export function orbiterModel(k: OrbiterKind, env: Texture): Group {
  return build(k, kitFor(env).near, true);
}

/** The same, plainer, in as few pieces as it has materials: drawn hundreds at a time. */
export function orbiterParts(k: OrbiterKind, env: Texture): { geometry: BufferGeometry; material: Material }[] {
  const g = build(k, kitFor(env).many, false);
  g.updateMatrixWorld(true);
  const by = new Map<Material, BufferGeometry[]>();
  g.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    by.set(mesh.material as Material, [...(by.get(mesh.material as Material) ?? []), geo]);
    mesh.geometry.dispose();
  });
  return [...by].map(([material, list]) => ({ material, geometry: mergeGeometries(list) }));
}
