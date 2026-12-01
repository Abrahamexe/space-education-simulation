import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { GAL } from './GalaxyModel';
import { armLine, armWidth, REID_ARMS, type ReidArm } from './reidArms';
import armsVert from '../shaders/galaxy/arms.vert?raw';
import armsFrag from '../shaders/galaxy/arms.frag?raw';

/**
 * Reid et al. 2019's measured spiral arms (reidArms.ts) as glowing ribbons on the Galaxy's mid-plane,
 * drawn only where masers constrain them. A point at Galactocentric (R, β) sits at
 * centre + R (cos β · toSun + sin β · rotationDirection), β = 0 being the Sun's azimuth.
 */

const PC_PER_KPC = 1000;
/** Ribbon half-width, in arm widths (σ): the visible band is about ±2σ, with a floor so far views see it. */
const HALF_SIGMAS = 1.7;
const MIN_HALF_PC = 180;

function ribbon(a: ReidArm): Mesh<BufferGeometry, ShaderMaterial> {
  const line = armLine(a, 1);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const pts = line.map(([r, b]) => {
    const t = (b * Math.PI) / 180;
    return new Vector3().copy(GAL.centre).addScaledVector(GAL.xs, Math.cos(t) * r * PC_PER_KPC).addScaledVector(GAL.ys, Math.sin(t) * r * PC_PER_KPC);
  });
  const tan = new Vector3();
  const side = new Vector3();
  for (let i = 0; i < pts.length; i++) {
    tan.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    side.crossVectors(GAL.n, tan).normalize();
    const hw = Math.max(MIN_HALF_PC, armWidth(a, line[i][0]) * PC_PER_KPC * HALF_SIGMAS);
    const u = i / (pts.length - 1);
    for (const s of [-1, 1]) {
      pos.push(pts[i].x + side.x * hw * s, pts[i].y + side.y * hw * s, pts[i].z + side.z * hw * s);
      uv.push(u, s < 0 ? 0 : 1);
    }
    if (i > 0) {
      const k = i * 2;
      idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  const m = new Mesh(
    g,
    new ShaderMaterial({
      vertexShader: armsVert,
      fragmentShader: armsFrag,
      uniforms: { uColor: { value: new Vector3(...a.color) }, uIntensity: { value: 0.5 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.name = `arm-${a.id}`;
  return m;
}

export class ArmsOverlay {
  readonly group = new Group();

  constructor() {
    for (const a of REID_ARMS) this.group.add(ribbon(a));
    this.group.visible = false;
  }

  set visible(v: boolean) {
    this.group.visible = v;
  }
}
