import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Vector2,
  type BufferGeometry,
  type Material,
} from 'three';
import type { SchematicKind } from '../config/spacecraft';

/**
 * Simple models (metres) for spacecraft without a free 3D model, built from
 * their published layouts: Gaia's 10 m sunshield skirt, Euclid's telescope
 * behind its solar panel, Europa Clipper's 30 m solar wings and 3 m dish,
 * JUICE's two long wings and magnetometer boom, Lucy's two round 7.3 m
 * arrays, DART's roll-out arrays, Hera's twin wings, BepiColombo's cruise
 * stack, Orion with its European Service Module.
 */
const mats = () => ({
  gold: new MeshStandardMaterial({ color: 0xc89a3c, metalness: 1, roughness: 0.38 }),
  silver: new MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.3 }),
  white: new MeshStandardMaterial({ color: 0xe6e6e2, metalness: 0, roughness: 0.55 }),
  dish: new MeshStandardMaterial({ color: 0xe6e6e2, metalness: 0, roughness: 0.5, side: DoubleSide }),
  cells: new MeshStandardMaterial({ color: 0x18264a, metalness: 0.4, roughness: 0.3, side: DoubleSide }),
  dark: new MeshStandardMaterial({ color: 0x1c1c1c, metalness: 0.2, roughness: 0.7 }),
});

function add(g: Group, geo: BufferGeometry, m: Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Mesh {
  const mesh = new Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  g.add(mesh);
  return mesh;
}

/** A dish opening towards +y. */
function dish(radius: number, depth: number): LatheGeometry {
  const pts: Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const r = (i / 12) * radius;
    pts.push(new Vector2(r, depth * (r / radius) ** 2));
  }
  return new LatheGeometry(pts, 32);
}

/** Solar wing along +x from x0: n panels of w × h (m). */
function wing(g: Group, m: ReturnType<typeof mats>, x0: number, n: number, w: number, h: number, dir: 1 | -1, y = 0, z = 0): void {
  add(g, new BoxGeometry(x0, 0.08, 0.08), m.silver, (dir * x0) / 2, y, z);
  for (let i = 0; i < n; i++) add(g, new BoxGeometry(w * 0.97, 0.04, h), m.cells, dir * (x0 + w * (i + 0.5)), y, z);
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
