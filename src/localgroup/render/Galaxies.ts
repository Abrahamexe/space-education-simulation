import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, PlaneGeometry, Points, Quaternion, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import lgPhotos from '../../data/generated/localgroup.json';
import universe from '../../data/generated/universe.json';
import evidence from '../../data/generated/lgevidence.json';
import { DISC_IMAGE, DISC_IMAGE_WIDTH_PC } from '../../config/galaxy';
import { galactocentric, skyBasis } from '../coords';
import photoVert from '../../shaders/universe/photo.vert?raw';
import photoFrag from '../../shaders/localgroup/photo.frag?raw';
import { tx } from '../../i18n/core.ts';

const BASE = import.meta.env.BASE_URL;

/**
 * Dwarf galaxies as soft clouds of light ~1.5 kpc across: a small glow when near, a crisp
 * 2.5 px point from afar; the light of the old fixed-size dot is kept as they grow.
 */
function dwarfMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: /* glsl */ `
      uniform float uViewH;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = max(-mv.z, 1e-6);
        float px = max(2.5, 1.5 * projectionMatrix[1][1] * 0.5 * uViewH / d);
        gl_PointSize = min(px, 64.0);
        vA = 6.25 / (gl_PointSize * gl_PointSize);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vA;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r2 = dot(c, c) * 4.0;
        float a = uOpacity * vA * 1.6 * max(exp(-r2 * 3.0) - 0.0498, 0.0) / 0.9502;
        if (!(a >= 0.002)) discard;
        gl_FragColor = vec4(vec3(1.0, 0.945, 0.84) * a, 1.0);
      }`,
    uniforms: { uOpacity: { value: 0.85 }, uViewH: { value: 1000 } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}

function photoMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: photoVert,
    fragmentShader: photoFrag,
    uniforms: { uMap: { value: null }, uOpacity: { value: 1 }, uLens: { value: new Vector3() }, uLensOn: { value: 0 } },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
}

export interface LabelTarget {
  id: string;
  name: string;
  pos: Vector3;
}

/**
 * The Local Group as observed (kpc, Galactocentric): members drawn from their photographs, turned
 * to the camera (pictures, not orientations); the Milky Way as the face-on disc picture in the
 * Galactic plane; the dwarfs with measured kinematics as points.
 */
export class Galaxies {
  readonly group = new Group();
  readonly labels: LabelTarget[] = [];
  readonly dwarfPos = new Map<string, Vector3>();
  private readonly meshes: Mesh<PlaneGeometry, ShaderMaterial>[] = [];
  private readonly pending: [Mesh<PlaneGeometry, ShaderMaterial>, string][] = [];
  private readonly dwarfs: Points<BufferGeometry, ShaderMaterial>;
  /** Photos turn to face the camera: they are pictures, not the galaxies' real orientation. */
  private readonly billboards: Mesh[] = [];
  private opacity = 1;
  private size = 1;
  private readonly disc = new Group();

  constructor() {
    for (const p of lgPhotos.galaxies) {
      const g = universe.localGroup.find((x) => x.name === p.name);
      if (!g) continue;
      const W = p.widthPc / 1000;
      const b = skyBasis(g.ra, g.dec);
      const west = new Vector3(...b.west);
      const north = new Vector3(...b.north);
      const pos = new Vector3(...galactocentric(g.ra, g.dec, g.dMpc * 1000))
        .addScaledVector(west, -(p.centre[0] - 0.5) * W)
        .addScaledVector(north, (p.centre[1] - 0.5) * W);
      const mesh = new Mesh(new PlaneGeometry(W, W), photoMaterial());
      mesh.position.copy(pos);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.meshes.push(mesh);
      this.billboards.push(mesh);
      this.pending.push([mesh, `${BASE}textures/localgroup/${p.file}`]);
      if (['m31', 'm33', 'lmc', 'smc'].includes(p.id)) this.labels.push({ id: p.id, name: tx(p.name), pos: pos.clone() });
    }

    // Milky Way: image right = −y (l = 270°), image up = +x (towards the centre), seen from the north pole.
    const Wd = DISC_IMAGE_WIDTH_PC / 1000;
    const disc = new Mesh(new PlaneGeometry(Wd, Wd), photoMaterial());
    disc.matrixAutoUpdate = false;
    disc.matrix.makeBasis(new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1));
    disc.frustumCulled = false;
    this.disc.add(disc);
    this.group.add(this.disc);
    this.meshes.push(disc);
    this.pending.push([disc, `${BASE}${DISC_IMAGE.high}`]);
    this.labels.push({ id: 'mw', name: tx('Samanyolu'), pos: new Vector3() });

    const pts = new Float32Array(3 * evidence.dwarfs.length);
    evidence.dwarfs.forEach((d, i) => {
      pts.set(d.posKpc, 3 * i);
      this.dwarfPos.set(d.id, new Vector3(...d.posKpc));
    });
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pts, 3));
    this.dwarfs = new Points(geo, dwarfMaterial());
    this.dwarfs.frustumCulled = false;
    this.dwarfs.onBeforeRender = (renderer) => {
      this.dwarfs.material.uniforms.uViewH.value = renderer.getContext().drawingBufferHeight;
    };
    this.group.add(this.dwarfs);
  }

  load(): Promise<void> {
    const loader = new TextureLoader();
    return Promise.all(
      this.pending.map(([mesh, url]) =>
        loader.loadAsync(url).then((t) => {
          t.colorSpace = SRGBColorSpace;
          mesh.material.uniforms.uMap.value = t;
        }),
      ),
    ).then(() => undefined);
  }

  /** Shows or hides the member photos and dwarfs (the Milky Way disc stays as the reference). */
  setPhotosVisible(on: boolean): void {
    for (const m of this.billboards) m.visible = on;
    this.dwarfs.visible = on;
  }

  /**
   * Seen from far away the galaxies would be specks beside their halos: from 450 kpc on they are
   * drawn larger, up to three times. Returns the factor (1: true size), which the scene shows.
   */
  enlarge(distKpc: number): number {
    const k = Math.min(3, Math.max(1, distKpc / 450));
    if (k !== this.size) {
      this.size = k;
      for (const m of this.billboards) m.scale.setScalar(k);
      this.disc.scale.setScalar(k);
    }
    return k;
  }

  /** Turns the photos to the camera (call each frame). */
  face(q: Quaternion): void {
    for (const m of this.billboards) m.quaternion.copy(q);
  }

  /** X-ray lens circle in device pixels (GL origin bottom-left): photos fade inside it. */
  setLens(on: boolean, x = 0, y = 0, r = 0): void {
    for (const m of this.meshes) {
      m.material.uniforms.uLensOn.value = on ? 1 : 0;
      (m.material.uniforms.uLens.value as Vector3).set(x, y, r);
    }
    this.dwarfs.material.uniforms.uOpacity.value = (on ? 0.3 : 0.85) * this.opacity;
  }

  /** Dims the ordinary matter (the X-ray lens shows only dark matter). */
  setOpacity(k: number): void {
    if (k === this.opacity) return;
    this.opacity = k;
    for (const m of this.meshes) m.material.uniforms.uOpacity.value = k;
    this.dwarfs.material.uniforms.uOpacity.value = 0.85 * k;
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material.uniforms.uMap.value as { dispose?: () => void } | null)?.dispose?.();
      m.material.dispose();
    }
    this.dwarfs.geometry.dispose();
    this.dwarfs.material.dispose();
  }
}
