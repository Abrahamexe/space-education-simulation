import { AdditiveBlending, Color, DoubleSide, Group, MathUtils, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import type { PathPoint } from '../core/skyEvents';
import type { FrameContext, Updatable } from '../core/types';
import pathFrag from '../shaders/spacecraft/path.frag?raw';
import pathVert from '../shaders/spacecraft/path.vert?raw';
import { ribbonData, ribbonGeometry, writeRibbon, type RibbonData } from '../spacecraft/Ribbon';
import type { CelestialBody } from './CelestialBody';

/** Above the cloud deck, in Earth radii. */
const LIFT = 1.0095;
const PATH_PX = 1.6;
const SIGHT_PX = 1.4;
const PATH_COLOR = '#ffd9a0';
const SIGHT_COLOR = '#cfd6e4';

/** A thin line of light, drawn as a ribbon. */
export const lineMaterial = (color: string, opacity: number, dash = 0) =>
  new ShaderMaterial({
    vertexShader: pathVert,
    fragmentShader: pathFrag,
    uniforms: {
      uColor: { value: new Color(color) },
      uOpacity: { value: opacity },
      uFade: { value: new Vector2(0, 1e-6) },
      uHalf: { value: 0 },
      uEdge: { value: 0.6 },
      uDash: { value: dash },
      uTaper: { value: 0 },
      uTrail: { value: new Vector2(0, 0) },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });

/** Ground point → the globe's object space (+Y north, +X the prime meridian, east towards −Z). */
function onGlobe(latDeg: number, lonDeg: number, out = new Vector3()): Vector3 {
  const lat = MathUtils.degToRad(latDeg);
  const lon = MathUtils.degToRad(lonDeg);
  return out.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
}

/**
 * Lines that explain an event: the path of the Moon's shadow over the ground with a ring where the
 * eclipse is greatest, and lines of sight from the Earth to the bodies that stand in a row.
 */
export class EventGuides implements Updatable {
  private path: Group | null = null;
  private readonly sights: { to: CelestialBody; from: CelestialBody; mesh: Mesh; data: RibbonData; points: Float64Array }[] = [];
  private readonly a = new Vector3();
  private readonly b = new Vector3();

  constructor(
    private readonly earth: CelestialBody,
    private readonly world: Group,
  ) {}

  /** The shadow's path; it turns with the ground. */
  showPath(points: readonly PathPoint[], greatest?: { lat: number; lon: number }): void {
    this.hidePath();
    const group = new Group();
    const add = (list: Vector3[], opacity: number) => {
      const mesh = new Mesh(ribbonGeometry(ribbonData(list.flatMap((p) => [p.x, p.y, p.z]))), lineMaterial(PATH_COLOR, opacity));
      mesh.frustumCulled = false;
      mesh.renderOrder = 22;
      group.add(mesh);
    };
    if (points.length > 1) add(points.map((p) => onGlobe(p.lat, p.lon).multiplyScalar(LIFT)), 0.5);
    if (greatest) {
      const n = onGlobe(greatest.lat, greatest.lon);
      const u = new Vector3(0, 1, 0).cross(n).normalize();
      const v = n.clone().cross(u);
      const r = 0.035;
      add(Array.from({ length: 49 }, (_, i) => {
        const t = (i / 48) * Math.PI * 2;
        return n.clone().addScaledVector(u, r * Math.cos(t)).addScaledVector(v, r * Math.sin(t)).normalize().multiplyScalar(LIFT);
      }), 0.8);
    }
    this.earth.body.add(group);
    this.path = group;
  }

  /** Dashed lines from one body to others. */
  showSights(from: CelestialBody, to: readonly CelestialBody[]): void {
    this.hideSights();
    for (const t of to) {
      // Many samples: the dashes are counted in them.
      const points = new Float64Array(3 * 129);
      const data = ribbonData(points);
      const mesh = new Mesh(ribbonGeometry(data), lineMaterial(SIGHT_COLOR, 0.55, 2));
      mesh.frustumCulled = false;
      this.world.add(mesh);
      this.sights.push({ from, to: t, mesh, data, points });
    }
  }

  clear(): void {
    this.hidePath();
    this.hideSights();
  }

  private hidePath(): void {
    if (!this.path) return;
    this.path.removeFromParent();
    this.path.children.forEach(free);
    this.path = null;
  }

  private hideSights(): void {
    for (const s of this.sights.splice(0)) {
      s.mesh.removeFromParent();
      free(s.mesh);
    }
  }

  update(ctx: FrameContext): void {
    const width = (m: Mesh, px: number) => {
      (m.material as ShaderMaterial).uniforms.uHalf.value = (px * ctx.pixelRatio) / 2 / Math.max(ctx.viewportHeight, 1);
    };
    this.path?.children.forEach((m) => width(m as Mesh, PATH_PX));
    for (const s of this.sights) {
      // Drawn from the line's own start, so that the far end's size costs no precision.
      const a = s.from.getAbsolutePosition(this.a);
      const d = s.to.getAbsolutePosition(this.b).sub(a);
      s.mesh.position.copy(a);
      for (let i = 0; i <= 128; i++) {
        s.points[i * 3] = (d.x * i) / 128;
        s.points[i * 3 + 1] = (d.y * i) / 128;
        s.points[i * 3 + 2] = (d.z * i) / 128;
      }
      writeRibbon(s.data, s.points);
      width(s.mesh, SIGHT_PX);
    }
  }
}

function free(o: unknown): void {
  const m = o as Mesh;
  m.geometry.dispose();
  (m.material as ShaderMaterial).dispose();
}
