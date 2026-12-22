import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, Line, ShaderMaterial, Vector3 } from 'three';

const POINTS = 1200;
/** Room for twice that: a new point is only appended; when full, the last ones move to the front. */
const ROOM = POINTS * 2;

const INDEX = new BufferAttribute(
  Float32Array.from({ length: ROOM }, (_, i) => i),
  1,
);

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aIndex;
uniform vec2 uRange; // first point drawn, how many
varying float vFade;
void main() {
  vFade = pow(clamp((aIndex - uRange.x + 1.0) / uRange.y, 0.0, 1.0), 1.6) * 0.55;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
varying float vFade;
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(uColor * vFade, 1.0);
}`;

const trailMaterial = (color: readonly [number, number, number]) =>
  new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uColor: { value: new Color(...color) }, uRange: { value: [0, 1] } }, transparent: true, depthWrite: false, blending: AdditiveBlending });

interface Trail {
  line: Line<BufferGeometry, ShaderMaterial>;
  /** The newest point, and how many are drawn up to it. */
  head: number;
  count: number;
  last: Vector3;
}

/**
 * Where each body has been (absolute scene coordinates, under `world`):
 * a line per body that fades towards its tail.
 * Replaces the Kepler ellipses, which no longer hold once anything is
 * added to the system.
 */
export class Trails {
  readonly group = new Group();
  private readonly trails = new Map<string, Trail>();

  constructor(world: Group) {
    this.group.name = 'playground-trails';
    world.add(this.group);
    // Never drawn: its shader is made with the scene's at start, not in the frame that opens the sandbox.
    const seed = new Line(new BufferGeometry(), trailMaterial([1, 1, 1]));
    seed.visible = false;
    this.group.add(seed);
  }

  /** Record a position; a point is only added once the body has moved `minStep`. */
  push(id: string, p: Vector3, color: readonly [number, number, number], minStep: number): void {
    let t = this.trails.get(id);
    if (!t) {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(ROOM * 3), 3).setUsage(DynamicDrawUsage));
      g.setAttribute('aIndex', INDEX);
      g.setDrawRange(0, 0);
      const line = new Line(g, trailMaterial(color));
      line.frustumCulled = false;
      this.group.add(line);
      t = { line, head: -1, count: 0, last: p.clone() };
      this.trails.set(id, t);
      this.write(t, p);
      return;
    }
    if (t.last.distanceTo(p) < minStep) {
      // Keep the newest vertex glued to the body between recorded points.
      this.write(t, p, true);
      return;
    }
    t.last.copy(p);
    this.write(t, p);
  }

  private write(t: Trail, p: Vector3, replaceHead = false): void {
    const { geometry, material } = t.line;
    const pos = geometry.getAttribute('position') as BufferAttribute;
    const a = pos.array as Float32Array;
    let from = t.head;
    if (!replaceHead || t.count === 0) {
      if (++t.head === ROOM) {
        a.copyWithin(0, (ROOM - POINTS + 1) * 3);
        t.head = POINTS - 1;
        from = 0;
      } else from = t.head;
      t.count = Math.min(t.count + 1, POINTS);
    }
    a[t.head * 3] = p.x;
    a[t.head * 3 + 1] = p.y;
    a[t.head * 3 + 2] = p.z;
    // Only what changed goes to the card.
    pos.addUpdateRange(from * 3, (t.head - from + 1) * 3);
    pos.needsUpdate = true;
    const first = t.head - t.count + 1;
    geometry.setDrawRange(first, t.count);
    (material.uniforms.uRange.value as number[])[0] = first;
    (material.uniforms.uRange.value as number[])[1] = t.count;
  }

  remove(id: string): void {
    const t = this.trails.get(id);
    if (!t) return;
    t.line.geometry.dispose();
    t.line.material.dispose();
    t.line.removeFromParent();
    this.trails.delete(id);
  }

  clear(): void {
    for (const id of [...this.trails.keys()]) this.remove(id);
  }

  set visible(v: boolean) {
    this.group.visible = v;
  }
}
