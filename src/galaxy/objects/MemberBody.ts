import { Group, Matrix4, Quaternion, Vector3, type PerspectiveCamera, type Texture } from 'three';
import type { DepthSpec } from '../../config/deepsky';
import { lgDepth } from '../../config/localgroupDeep';
import { PhotoVolume } from './PhotoVolume';

/** A row of data/generated/localgroup.json, as far as the body needs it. */
export interface MemberPhoto {
  id: string;
  widthPc: number;
  /** Light centre in the picture (0..1, y down). */
  centre: number[];
  full: { widthPc: number };
  majorDeg: number;
  axisRatio: number;
  r90: number;
}

/** The Milky Way's face-on picture as a body: a disc of ~16 kpc with its bulge (picture widths). */
export const MILKY_WAY_DEPTH: DepthSpec = { model: 'disc', incDeg: 0, majorDeg: 0, bulge: 0.045, thick: 0.006, extent: 0.46 };

/** The shape measured on the whole photograph (lgDepth), in widths of the square cut-out drawn from afar. */
function cutoutDepth(p: MemberPhoto): DepthSpec {
  const k = p.full.widthPc / p.widthPc;
  const d = lgDepth(p.id, p);
  if (d.model === 'disc') return { ...d, bulge: d.bulge * k, extent: Math.min(0.62, d.extent * k) };
  if (d.model === 'edge') return { ...d, bulge: d.bulge * k, length: Math.min(0.5, d.length * k) };
  if (d.model === 'ellipsoid') return { ...d, radius: d.radius * k, extent: Math.min(0.5, d.extent * k) };
  return d;
}

/**
 * A Local Group galaxy seen from afar as a solid body with its true tilt, in place of a flat picture
 * that turns with the camera: the volume of its close-up (PhotoVolume, same published inclinations),
 * made from the small sky-subtracted cut-out. Depth is modelled; the photograph shows one side only.
 */
export class MemberBody {
  readonly group = new Group();
  private readonly inner = new Group();
  private readonly volume: PhotoVolume;
  private readonly map = { value: null as Texture | null };

  /** `width`: of the picture, in the scene's units. */
  constructor(
    id: string,
    depth: DepthSpec,
    private readonly width: number,
    centre: readonly number[] = [0.5, 0.5],
    lens = false,
  ) {
    const ax = centre[0] - 0.5;
    const ay = 0.5 - centre[1];
    this.volume = new PhotoVolume(
      { id, depth, category: 'galaxy', aspect: 1, distPc: 1 },
      width,
      [ax, ay],
      0.3,
      { uMap: this.map, uDepth: { value: null }, uEdge: { value: null }, uSky: { value: new Vector3() } },
      lens,
      // Seen from afar: half the texels are plenty.
      512,
    );
    // As SlicedNebula: the light centre on the galaxy's position, a disc's picture sheared onto its plane.
    const m = new Matrix4().makeTranslation(-ax * width, -ay * width, 0);
    if (depth.model === 'disc') {
      const a = (depth.majorDeg * Math.PI) / 180;
      const t = Math.tan((depth.incDeg * Math.PI) / 180);
      m.premultiply(new Matrix4().makeBasis(new Vector3(1, 0, -Math.sin(a) * t), new Vector3(0, 1, Math.cos(a) * t), new Vector3(0, 0, 1)));
    }
    this.inner.matrixAutoUpdate = false;
    this.inner.matrix.copy(m);
    this.inner.add(this.volume.mesh);
    this.group.add(this.inner);
  }

  static of(p: MemberPhoto, width: number, lens = false): MemberBody {
    return new MemberBody(`lg-${p.id}`, cutoutDepth(p), width, p.centre, lens);
  }

  get uniforms() {
    return this.volume.mesh.material.uniforms;
  }

  setMap(t: Texture): void {
    this.map.value = t;
  }

  place(centre: Vector3, facing: Quaternion, size: number): void {
    this.group.position.copy(centre);
    this.group.quaternion.copy(facing);
    this.group.scale.setScalar(size);
  }

  /** The picture and the noise are in. */
  get ready(): boolean {
    return this.volume.ready && this.map.value !== null;
  }

  /** Draw it `amount` (0..1) strong; `scale`: device px per unit at distance 1. */
  update(camera: PerspectiveCamera, amount: number, gain: number, scale: number): void {
    const px = (this.width * this.group.scale.x * scale) / Math.max(camera.position.distanceTo(this.group.position), 1e-9);
    this.volume.update(camera, this.ready ? amount : 0, gain, px);
    // Small on screen: the picture's coarser levels, or its stars would flicker.
    this.uniforms.uLod.value = Math.max(0, Math.log2(700 / Math.max(px, 1)));
  }

  dispose(): void {
    this.volume.dispose();
  }
}
