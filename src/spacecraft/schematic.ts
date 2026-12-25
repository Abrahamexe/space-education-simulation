import {
  BoxGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Group,
  ExtrudeGeometry,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import type { CraftBuild, SchematicKind } from '../config/spacecraft';

/**
 * Simple models (metres) for spacecraft without a free 3D model, built from
 * their published layouts: Gaia's 10 m sunshield skirt, Euclid's telescope
 * behind its solar panel, Europa Clipper's 30 m solar wings and 3 m dish,
 * JUICE's two long wings and magnetometer boom, Lucy's two round 7.3 m
 * arrays, DART's roll-out arrays, Hera's twin wings, BepiColombo's cruise
 * stack, Orion with its European Service Module.
 */

/** Crumpled foil: flat facets, each tilted its own way (tileable). */
function foilNormals(): DataTexture {
  const N = 256;
  const rnd = seeded(7);
  const seeds = Array.from({ length: 150 }, () => [rnd() * N, rnd() * N, (rnd() - 0.5) * 0.55, (rnd() - 0.5) * 0.55]);
  const px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let best = Infinity;
      let s = seeds[0];
      for (const c of seeds) {
        const dx = Math.abs(x - c[0]);
        const dy = Math.abs(y - c[1]);
        const d = Math.min(dx, N - dx) ** 2 + Math.min(dy, N - dy) ** 2;
        if (d < best) {
          best = d;
          s = c;
        }
      }
      px.set([128 + s[2] * 127, 128 + s[3] * 127, 230, 255], (y * N + x) * 4);
    }
  return tiled(new DataTexture(px, N, N));
}

/** One solar cell with its silver bus lines. */
function cellPicture(): DataTexture {
  const N = 64;
  const px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const edge = x < 2 || y < 2;
      const bus = Math.abs(x - 22) < 1 || Math.abs(x - 43) < 1;
      px.set(edge ? [150, 156, 168, 255] : bus ? [74, 84, 112, 255] : [20, 30 + (y >> 4), 66 + (y >> 3), 255], (y * N + x) * 4);
    }
  const t = tiled(new DataTexture(px, N, N));
  t.colorSpace = SRGBColorSpace;
  return t;
}

function tiled(t: DataTexture): DataTexture {
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** The same small numbers every time, so a craft always looks alike. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

let foil: DataTexture | undefined;
let cell: DataTexture | undefined;

export const mats = () => {
  foil ??= foilNormals();
  cell ??= cellPicture();
  return {
    gold: new MeshStandardMaterial({ color: 0xa87626, metalness: 0.85, roughness: 0.46, normalMap: foil }),
    silver: new MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.3 }),
    foil: new MeshStandardMaterial({ color: 0xa9adb2, metalness: 0.85, roughness: 0.46, normalMap: foil }),
    white: new MeshStandardMaterial({ color: 0xb4b4b0, metalness: 0, roughness: 0.55 }),
    dish: new MeshStandardMaterial({ color: 0xb4b4b0, metalness: 0, roughness: 0.5, side: DoubleSide }),
    cells: new MeshStandardMaterial({ map: cell, metalness: 0.35, roughness: 0.28, side: DoubleSide }),
    dark: new MeshStandardMaterial({ color: 0x1c1c1c, metalness: 0.2, roughness: 0.7 }),
    red: new MeshStandardMaterial({ color: 0x8c1616, metalness: 0.5, roughness: 0.25 }),
  };
};

/** Repeats a texture over the geometry's faces. */
export function tile<T extends BufferGeometry>(geo: T, u: number, v: number): T {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  return geo;
}

/** A panel lying in the xz plane, its cells about 0.3 m wide. */
export function panel(w: number, t: number, h: number): BoxGeometry {
  const n = (x: number) => Math.min(30, Math.max(2, Math.round(x / 0.3)));
  return tile(new BoxGeometry(w, t, h), n(w), n(h));
}

export function add(g: Group, geo: BufferGeometry, m: Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Mesh {
  const mesh = new Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  g.add(mesh);
  return mesh;
}

/** A rod from a to b. */
export function strut(g: Group, m: Material, a: Vector3, b: Vector3, r: number): void {
  const d = b.clone().sub(a);
  const rod = add(g, new CylinderGeometry(r, r, d.length(), 8), m);
  rod.position.copy(a).addScaledVector(d, 0.5);
  rod.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
}

/** A dish opening towards +y. */
export function dish(radius: number, depth: number): LatheGeometry {
  const pts: Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const r = (i / 12) * radius;
    pts.push(new Vector2(r, depth * (r / radius) ** 2));
  }
  return new LatheGeometry(pts, 32);
}

/** Solar wing along +x from x0: n panels of w × h (m). */
export function wing(g: Group, m: ReturnType<typeof mats>, x0: number, n: number, w: number, h: number, dir: 1 | -1, y = 0, z = 0): void {
  add(g, new BoxGeometry(x0, 0.08, 0.08), m.silver, (dir * x0) / 2, y, z);
  for (let i = 0; i < n; i++) {
    add(g, panel(w * 0.97, 0.04, h), m.cells, dir * (x0 + w * (i + 0.5)), y, z);
    // The frame's long edges.
    for (const e of [1, -1]) add(g, new BoxGeometry(w * 0.97, 0.06, 0.03), m.silver, dir * (x0 + w * (i + 0.5)), y, z + (e * h) / 2);
  }
}

/** Boxes, star trackers, radiators, whip antennas and the engine every bus carries (their places are only typical). */
export function fittings(g: Group, m: ReturnType<typeof mats>, w: number, h: number, d: number, drum: boolean): void {
  const k = Math.min(w, h, d);
  const rnd = seeded(Math.round(w * 971 + h * 313 + d * 77));
  const kinds = [m.silver, m.dark, m.white, m.foil];
  if (!drum) {
    for (const side of [1, -1]) {
      add(g, new BoxGeometry(w * 0.5, h * 0.34, k * 0.03), m.white, w * 0.12 * side, h * 0.16, (side * d) / 2);
      for (let i = 0; i < 5; i++) {
        const s = k * (0.1 + rnd() * 0.14);
        add(g, new BoxGeometry(s * 1.4, s, s * 0.7), kinds[Math.floor(rnd() * 4)], (rnd() - 0.5) * w * 0.75, -h * (0.02 + rnd() * 0.18), side * (d / 2 + s * 0.3));
      }
    }
    // Corner posts.
    for (const x of [1, -1]) for (const z of [1, -1]) add(g, new BoxGeometry(k * 0.035, h * 1.01, k * 0.035), m.silver, (x * w) / 2, 0, (z * d) / 2);
  } else
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + rnd() * 0.3;
      const s = k * (0.08 + rnd() * 0.1);
      const b = add(g, new BoxGeometry(s, s * 1.2, s * 1.5), kinds[Math.floor(rnd() * 4)], Math.cos(a) * (w / 2 + s * 0.3), (rnd() - 0.3) * h * 0.5, Math.sin(a) * (w / 2 + s * 0.3));
      b.rotation.y = -a;
    }
  // Two star trackers and two whip antennas on the top.
  for (const s of [1, -1]) {
    add(g, new CylinderGeometry(k * 0.06, k * 0.045, k * 0.2, 14), m.dark, s * w * 0.32, h / 2 + k * 0.08, -d * 0.3, -0.5, 0, s * 0.4);
    add(g, new CylinderGeometry(k * 0.008, k * 0.012, k * 0.4, 6), m.silver, s * w * 0.4, h / 2 + k * 0.18, d * 0.36, 0.25, 0, -s * 0.3);
  }
  // The engine and four small thrusters.
  add(g, new CylinderGeometry(k * 0.05, k * 0.15, k * 0.26, 20, 1, true), m.dish, 0, -h / 2 - k * 0.12, 0);
  for (const x of [1, -1]) for (const z of [1, -1]) add(g, new CylinderGeometry(k * 0.015, k * 0.035, k * 0.08, 10), m.silver, x * w * 0.34, -h / 2 - k * 0.04, z * d * 0.34);
}

/** Tiangong: the Tianhe core with its hub, Wentian and Mengtian across it, a cargo and a crew ship. */
export function tiangong(): Group {
  const m = mats();
  const g = new Group();
  const tube = (p: Group, r: number, l: number, y: number) => add(p, new CylinderGeometry(r, r, l, 28), m.white, 0, y, 0);
  add(g, new SphereGeometry(1.5, 24, 16), m.white);
  tube(g, 1.4, 5, 4);
  tube(g, 2.1, 9, 11);
  for (const y of [1.6, 6.6, 15.4]) add(g, new CylinderGeometry(1.7, 1.7, 0.25, 28), m.silver, 0, y, 0);
  add(g, new CylinderGeometry(1.5, 1.7, 9, 24), m.white, 0, 20.5, 0);
  add(g, new CylinderGeometry(1.35, 1.35, 7, 24), m.white, 0, -5.2, 0);
  for (const dir of [1, -1] as const) {
    for (const [at, n, w] of [[8.6, 1, 12], [22, 1, 5.5], [-6.5, 1, 6]]) {
      const a = new Group();
      wing(a, m, 1.6, n, w, 2.6, dir);
      a.position.y = at;
      g.add(a);
    }
    // A laboratory lies across the hub, its long wings at the far end.
    const lab = new Group();
    tube(lab, 2.1, 11, 8);
    tube(lab, 1.4, 5, 15.8);
    add(lab, new CylinderGeometry(0.9, 1.6, 1.6, 24), m.silver, 0, 1.9, 0);
    for (const e of [1, -1] as const) {
      const a = new Group();
      wing(a, m, 1.8, 6, 4.1, 4.4, e);
      a.position.y = 17;
      a.rotation.y = Math.PI / 2;
      lab.add(a);
    }
    lab.rotation.z = (-dir * Math.PI) / 2;
    g.add(lab);
  }
  return g;
}

/** The car in space: an open body on four wheels, a dummy in a spacesuit at the wheel. */
function roadster(): Group {
  const m = mats();
  const g = new Group();
  const side = (pts: [number, number][], width: number, mat: Material) => {
    const sh = new Shape(pts.map(([x, y]) => new Vector2(x, y)));
    const geo = new ExtrudeGeometry(sh, { depth: width - 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 4 });
    geo.translate(0, 0, -(width - 0.16) / 2);
    add(g, geo, mat);
  };
  side([[-1.85, 0.3], [1.85, 0.3], [1.88, 0.5], [1.5, 0.68], [0.75, 0.8], [0.5, 0.62], [-0.55, 0.62], [-0.7, 0.86], [-1.6, 0.84], [-1.88, 0.62]], 1.74, m.red);
  side([[-0.5, 0.5], [0.5, 0.5], [0.5, 0.66], [-0.5, 0.66]], 1.36, m.dark);
  for (const z of [1, -1]) {
    for (const x of [1.18, -1.17]) {
      add(g, new CylinderGeometry(0.32, 0.32, 0.22, 30), m.dark, x, 0.3, z * 0.8, Math.PI / 2);
      add(g, new CylinderGeometry(0.21, 0.21, 0.24, 14), m.silver, x, 0.3, z * 0.8, Math.PI / 2);
    }
    add(g, new BoxGeometry(0.12, 0.5, 0.42), m.dark, -0.42, 0.85, z * 0.36, 0, 0, 0.2);
    add(g, new SphereGeometry(0.1, 14, 10), m.white, 1.55, 0.66, z * 0.58);
  }
  const glass = new MeshStandardMaterial({ color: 0x8fa4b4, metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.35, side: DoubleSide });
  add(g, new BoxGeometry(0.02, 0.46, 1.3), glass, 0.52, 0.98, 0, 0, 0, 0.9);
  add(g, new SphereGeometry(0.15, 20, 14), m.white, -0.22, 1.2, 0.36);
  add(g, new SphereGeometry(0.125, 18, 12), m.dark, -0.17, 1.2, 0.36);
  add(g, new CylinderGeometry(0.17, 0.2, 0.42, 16), m.white, -0.26, 0.88, 0.36);
  for (const z of [0.18, 0.54]) add(g, new CylinderGeometry(0.055, 0.055, 0.5, 10), m.white, 0.02, 0.92, z, 0, 0, 1.2);
  return g;
}

/** A plain model from its published dimensions. */
export function buildFrom(b: CraftBuild): Group {
  if (b.shape === 'tiangong') return tiangong();
  if (b.shape === 'roadster') return roadster();
  const m = mats();
  const g = new Group();
  const [w, h, d] = b.body;
  const drum = b.shape === 'drum';
  const skin = b.col === 'silver' ? m.foil : (m[(b.col ?? 'gold') as keyof typeof m] ?? m.gold);
  const f = Math.max(1, Math.round(Math.max(w, h, d) / 1.4));
  add(g, drum ? tile(new CylinderGeometry(w / 2, w / 2, h, 40), f * 3, Math.max(1, Math.round(h / 1.2))) : tile(new BoxGeometry(w, h, d), f, f), skin);
  // A band of the other finish, so the body does not read as a bare block.
  add(g, drum ? new CylinderGeometry(w * 0.505, w * 0.505, h * 0.14, 40) : new BoxGeometry(w * 1.01, h * 0.12, d * 1.01), b.col === 'gold' ? m.silver : m.dark, 0, -h * 0.32, 0);
  // A flat spinning drum carries its cells on the side that faces the Sun.
  if (drum && !b.tube && !b.cone && !b.legs) add(g, tile(new CylinderGeometry(w * 0.48, w * 0.48, 0.03, 40), 6, 6), m.cells, 0, h / 2 + 0.02, 0);
  fittings(g, m, w, h, d, drum);
  let top = h / 2;
  if (b.wings) {
    const [n, pw, ph] = b.wings;
    for (const dir of b.sides === 1 ? ([1] as const) : ([1, -1] as const)) {
      const arm = new Group();
      wing(arm, m, Math.max(0.25, pw * 0.2), n, pw, ph, dir);
      arm.position.x = (dir * w) / 2;
      g.add(arm);
    }
  }
  if (b.tube) {
    const [r, l] = b.tube;
    add(g, r < 0.2 ? new CylinderGeometry(r, r, l, 16) : tile(new CylinderGeometry(r, r, l, 40), 3, Math.max(1, Math.round(l))), r < 0.2 ? m.silver : m.foil, 0, top + l / 2, 0);
    for (const e of [0.02, 0.34, 0.68, 0.98]) add(g, new CylinderGeometry(r * 1.03, r * 1.03, 0.05, 40), m.dark, 0, top + l * e, 0);
    // NuSTAR's mirrors at the far end of its thin mast.
    if (r < 0.2) add(g, new CylinderGeometry(0.55, 0.55, 0.7, 30), m.white, 0, top + l + 0.3, 0);
    add(g, new CylinderGeometry(r * 0.88, r * 0.88, 0.04, 24), m.dark, 0, top + l + 0.02, 0);
    top += l;
  }
  if (b.cone) {
    const [r0, r1, l] = b.cone;
    add(g, new CylinderGeometry(r1, r0, l, 28, 1, true), m.dish, 0, top + l / 2, 0);
  }
  if (b.dish) {
    add(g, new CylinderGeometry(0.06, 0.06, 0.3, 8), m.silver, 0, top + 0.1, 0);
    add(g, dish(b.dish, b.dish * 0.3), m.dish, 0, top + 0.2, 0);
    // The feed over the dish, on three struts.
    const f0 = b.dish * 0.75;
    add(g, new CylinderGeometry(b.dish * 0.06, b.dish * 0.1, b.dish * 0.1, 14), m.silver, 0, top + 0.2 + f0, 0);
    for (let i = 0; i < 3; i++) {
      const strut = new Group();
      strut.rotation.y = (i * Math.PI * 2) / 3;
      strut.position.y = top + 0.2;
      add(strut, new CylinderGeometry(b.dish * 0.012, b.dish * 0.012, b.dish * 0.98, 6), m.silver, b.dish * 0.43, b.dish * 0.52, 0, 0, 0, 1.06);
      g.add(strut);
    }
  }
  if (b.boom) add(g, new CylinderGeometry(0.03, 0.03, b.boom, 6), m.silver, 0, 0, d / 2 + b.boom / 2, Math.PI / 2);
  if (b.shield) add(g, tile(new BoxGeometry(b.shield[0], b.shield[1], 0.06), 10, 14), b.body[0] > 2.6 ? m.cells : m.dark, 0, b.shield[1] / 2 - h / 2, d / 2 + 0.25);
  if (b.legs)
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      // From the corners outwards to a foot pad, with a brace from the bottom edge.
      const at = (r: number, y: number) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      const pad = at(w * 0.92, -h * 0.5 - w * 0.32);
      strut(g, m.silver, at(w * 0.6, h * 0.05), pad, w * 0.02);
      strut(g, m.silver, at(w * 0.45, -h * 0.48), pad, w * 0.012);
      add(g, new CylinderGeometry(w * 0.07, w * 0.09, w * 0.03, 18), m.silver, pad.x, pad.y, pad.z);
    }
  if (b.petals) for (let i = 0; i < 3; i++) {
    const arm = new Group();
    arm.rotation.y = (i * Math.PI * 2) / 3;
    add(arm, new CylinderGeometry(w * 0.5, w * 0.5, 0.05, 3), m.cells, w * 0.8, -h * 0.4, 0);
    g.add(arm);
  }
  return g;
}

export function buildSchematic(kind: SchematicKind): Group {
  const m = mats();
  const g = new Group();
  if (kind === 'gaia') {
    // Sunshield skirt (Ø 10.5 m, cells underneath face the Sun at −y), service module, payload drum.
    add(g, new CylinderGeometry(5.25, 5.25, 0.05, 12), m.cells, 0, 0, 0);
    add(g, new CylinderGeometry(5.2, 5.2, 0.02, 12), m.silver, 0, 0.04, 0);
    add(g, new CylinderGeometry(1.75, 2.1, 1.0, 6), m.gold, 0, 0.55, 0);
    add(g, new CylinderGeometry(1.8, 1.8, 2.0, 24), m.silver, 0, 2.05, 0);
    add(g, new CylinderGeometry(0.5, 0.5, 0.1, 16), m.dark, 0, 1.0, 2.0, Math.PI / 2);
  } else if (kind === 'euclid') {
    // Telescope barrel (+y) with its sunshield / solar panel on the +z side.
    add(g, new CylinderGeometry(1.5, 1.5, 1.2, 6), m.gold, 0, 0.6, 0);
    add(g, new CylinderGeometry(0.85, 0.85, 3.0, 24), m.silver, 0, 2.7, -0.2);
    add(g, new BoxGeometry(3.4, 4.4, 0.08), m.cells, 0, 2.3, 1.15);
    add(g, new BoxGeometry(3.3, 4.3, 0.04), m.white, 0, 2.3, 1.08);
  } else if (kind === 'clipper') {
    // Body, 3 m dish on top (+y), two 5-panel wings (14.5 m each).
    add(g, new CylinderGeometry(0.75, 0.75, 3.0, 16), m.white, 0, 0, 0);
    add(g, new BoxGeometry(1.6, 1.0, 1.6), m.gold, 0, -1.0, 0);
    add(g, dish(1.5, 0.5), m.dish, 0, 1.5, 0);
    add(g, new CylinderGeometry(0.05, 0.05, 0.6, 6), m.silver, 0, 2.0, 0);
    wing(g, m, 1.0, 5, 2.85, 4.1, 1);
    wing(g, m, 1.0, 5, 2.85, 4.1, -1);
    add(g, new CylinderGeometry(0.03, 0.03, 8.5, 6), m.silver, 0, -1.3, 4.3, Math.PI / 2);
  } else if (kind === 'lucy') {
    // Box body, 2 m dish (+y), two round UltraFlex arrays (Ø 7.3 m) on short booms: 14.3 m tip to tip.
    add(g, new BoxGeometry(1.6, 2.2, 1.6), m.gold, 0, 0, 0);
    add(g, dish(1.0, 0.3), m.dish, 0, 1.1, 0);
    for (const dir of [1, -1] as const) {
      add(g, new BoxGeometry(0.75, 0.08, 0.08), m.silver, dir * 1.18, 0, 0);
      add(g, new CylinderGeometry(3.65, 3.65, 0.04, 10), m.cells, dir * 5.2, 0, 0);
      add(g, new CylinderGeometry(3.6, 3.6, 0.02, 10), m.white, dir * 5.2, -0.04, 0);
    }
    add(g, new CylinderGeometry(0.35, 0.35, 0.5, 12), m.dark, 0, 0.3, 1.0, Math.PI / 2);
  } else if (kind === 'dart') {
    // Small box body, flat antenna on top (+y), two ROSA roll-out arrays 8.5 × 2.4 m: 19 m span.
    add(g, new BoxGeometry(1.2, 1.3, 1.3), m.gold, 0, 0, 0);
    add(g, new CylinderGeometry(0.4, 0.4, 0.05, 16), m.white, 0, 0.68, 0);
    for (const dir of [1, -1] as const) {
      add(g, new BoxGeometry(0.6, 0.08, 0.08), m.silver, dir * 0.9, 0, 0);
      add(g, new BoxGeometry(8.5, 0.03, 2.4), m.cells, dir * 5.45, 0, 0);
      add(g, new CylinderGeometry(0.06, 0.06, 2.4, 8), m.silver, dir * 9.7, 0, 0, Math.PI / 2);
    }
    add(g, new CylinderGeometry(0.12, 0.12, 0.4, 12), m.dark, 0, 0, 0.85, Math.PI / 2);
  } else if (kind === 'hera') {
    // Box body, 1.1 m dish (+y), two wings of two panels (11.3 m span); two CubeSats on the side.
    add(g, new BoxGeometry(1.6, 1.7, 1.6), m.gold, 0, 0, 0);
    add(g, dish(0.56, 0.18), m.dish, 0, 0.85, 0);
    wing(g, m, 0.9, 2, 2.2, 1.9, 1);
    wing(g, m, 0.9, 2, 2.2, 1.9, -1);
    add(g, new BoxGeometry(0.22, 0.34, 0.1), m.silver, 0.4, 0.3, 0.85);
    add(g, new BoxGeometry(0.22, 0.34, 0.1), m.silver, -0.4, 0.3, 0.85);
  } else if (kind === 'bepi') {
    // Cruise stack along +y: transfer module (two 14 m wings), MPO (one three-panel wing, radiator),
    // sunshade cone round Mio, Mio's octagonal drum; 1 m high-gain dish on MPO.
    add(g, new BoxGeometry(3.6, 2.0, 3.6), m.silver, 0, -2.6, 0);
    add(g, new CylinderGeometry(0.35, 0.6, 0.6, 12), m.dark, 0, -3.9, 0);
    wing(g, m, 1.9, 5, 2.4, 2.2, 1, -2.6, 0);
    wing(g, m, 1.9, 5, 2.4, 2.2, -1, -2.6, 0);
    add(g, new BoxGeometry(3.4, 3.0, 2.4), m.white, 0, -0.1, 0);
    add(g, new BoxGeometry(0.05, 2.8, 3.6), m.silver, 1.75, -0.1, 0);
    wing(g, m, 1.8, 3, 2.5, 1.6, -1, -0.1, 0);
    add(g, dish(0.5, 0.15), m.dish, 0, 0.4, 1.3, Math.PI / 2);
    add(g, new CylinderGeometry(0.9, 1.9, 1.8, 8, 1, true), m.silver, 0, 2.3, 0);
    add(g, new CylinderGeometry(0.9, 0.9, 0.9, 8), m.dark, 0, 1.9, 0);
  } else if (kind === 'orion') {
    // Crew module (Ø 5 m cone, nose +y) on the European Service Module (Ø 4.1 m drum), four solar
    // wings in an X (19 m span), main engine nozzle at −y.
    add(g, new CylinderGeometry(1.3, 2.5, 3.3, 32), m.white, 0, 2.15, 0);
    add(g, new CylinderGeometry(2.5, 2.5, 0.12, 32), m.dark, 0, 0.44, 0);
    add(g, new CylinderGeometry(2.05, 2.05, 4.0, 24), m.silver, 0, -1.6, 0);
    add(g, new CylinderGeometry(0.35, 0.9, 1.1, 16, 1, true), m.dark, 0, -4.15, 0);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const arm = new Group();
      arm.rotation.y = a;
      arm.position.y = -1.2;
      wing(arm, m, 2.2, 3, 2.3, 2.0, 1);
      g.add(arm);
    }
  } else {
    // JUICE: box body, 2.5 m dish (+y), two five-panel wings, 10.6 m magnetometer boom.
    add(g, new BoxGeometry(2.5, 3.8, 2.5), m.gold, 0, 0, 0);
    add(g, dish(1.25, 0.35), m.dish, 0, 1.9, 0);
    wing(g, m, 1.3, 5, 2.4, 2.6, 1, -0.5, 0);
    wing(g, m, 1.3, 5, 2.4, 2.6, -1, -0.5, 0);
    add(g, new CylinderGeometry(0.03, 0.03, 10.6, 6), m.silver, 0, 0, 6.5, Math.PI / 2);
  }
  return g;
}
