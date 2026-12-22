import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Matrix4, Points, Quaternion, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3, type PerspectiveCamera, type Texture } from 'three';
import lgPhotos from '../../data/generated/localgroup.json';
import universe from '../../data/generated/universe.json';
import evidence from '../../data/generated/lgevidence.json';
import { DISC_IMAGE, DISC_IMAGE_WIDTH_PC } from '../../config/galaxy';
import { galactocentric, skyBasis } from '../coords';
import { DwarfStars } from '../../galaxy/objects/DwarfStars';
import { MemberBody, MILKY_WAY_DEPTH } from '../../galaxy/objects/MemberBody';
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
      attribute float aBody; // has a body of stars up close (DwarfStars): the glow gives way
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = max(-mv.z, 1e-6);
        float px = max(2.5, 1.5 * projectionMatrix[1][1] * 0.5 * uViewH / d);
        gl_PointSize = min(px, 64.0);
        vA = 6.25 / (gl_PointSize * gl_PointSize) * (1.0 - aBody * smoothstep(4.0, 20.0, px));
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

export interface LabelTarget {
  id: string;
  name: string;
  pos: Vector3;
}

/**
 * The Local Group as observed (kpc, Galactocentric): members as bodies built from their photographs
 * with their published tilt (MemberBody; the depth is modelled), the Milky Way likewise from the face-on
 * disc picture in the Galactic plane; the dwarfs with measured kinematics
 * as points, up close as their stars (DwarfStars).
 */
export class Galaxies {
  readonly group = new Group();
  readonly labels: LabelTarget[] = [];
  readonly dwarfPos = new Map<string, Vector3>();
  private readonly bodies: MemberBody[] = [];
  private readonly pending: [MemberBody, string][] = [];
  private readonly textures: Texture[] = [];
  private readonly dwarfs: Points<BufferGeometry, ShaderMaterial>;
  private readonly dwarfStars: DwarfStars;
  private readonly home: MemberBody;
  private membersOn = true;
  private opacity = 1;
  private size = 1;

  constructor() {
    for (const p of lgPhotos.galaxies) {
      const g = universe.localGroup.find((x) => x.name === p.name);
      if (!g) continue;
      const W = p.widthPc / 1000;
      const b = skyBasis(g.ra, g.dec);
      const west = new Vector3(...b.west);
      const north = new Vector3(...b.north);
      const pos = new Vector3(...galactocentric(g.ra, g.dec, g.dMpc * 1000));
      const body = MemberBody.of(p, W, true);
      // As on the sky: west to the right, north up, the near side towards us.
      const facing = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(west, north, new Vector3().crossVectors(west, north)));
      body.place(pos, facing, 1);
      this.group.add(body.group);
      this.bodies.push(body);
      this.pending.push([body, `${BASE}textures/localgroup/${p.file}`]);
      if (['m31', 'm33', 'lmc', 'smc'].includes(p.id)) this.labels.push({ id: p.id, name: tx(p.name), pos: pos.clone() });
    }

    // Milky Way: image right = −y (l = 270°), image up = +x (towards the centre), seen from the north pole.
    const Wd = DISC_IMAGE_WIDTH_PC / 1000;
    this.home = new MemberBody('lg-mw', MILKY_WAY_DEPTH, Wd, undefined, true);
    this.home.place(new Vector3(), new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1))), 1);
    this.group.add(this.home.group);
    this.bodies.push(this.home);
    this.pending.push([this.home, `${BASE}${DISC_IMAGE.high}`]);
    this.labels.push({ id: 'mw', name: tx('Samanyolu'), pos: new Vector3() });

    const pts = new Float32Array(3 * evidence.dwarfs.length);
    evidence.dwarfs.forEach((d, i) => {
      pts.set(d.posKpc, 3 * i);
      this.dwarfPos.set(d.id, new Vector3(...d.posKpc));
    });
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pts, 3));
    const bodied = new Set<string>();
    this.dwarfStars = new DwarfStars(1e-3, (d) => {
      const e = evidence.dwarfs.find((x) => x.id === d.id);
      const g = universe.localGroup.find((x) => x.name === d.name);
      if (!e || !g) return null;
      bodied.add(e.id);
      const b = skyBasis(g.ra, g.dec);
      const west = new Vector3(...b.west);
      const north = new Vector3(...b.north);
      return { position: new Vector3(...e.posKpc), facing: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(west, north, new Vector3().crossVectors(west, north))) };
    });
    this.group.add(this.dwarfStars.group);
    geo.setAttribute('aBody', new BufferAttribute(Float32Array.from(evidence.dwarfs, (d) => (bodied.has(d.id) || lgPhotos.galaxies.some((p) => p.name === d.name) ? 1 : 0)), 1));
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
      this.pending.map(([body, url]) =>
        loader.loadAsync(url).then((t) => {
          t.colorSpace = SRGBColorSpace;
          this.textures.push(t);
          body.setMap(t);
        }),
      ),
    ).then(() => undefined);
  }

  /** Shows or hides the member photos and dwarfs (the Milky Way disc stays as the reference). */
  setPhotosVisible(on: boolean): void {
    this.membersOn = on;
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
      for (const b of this.bodies) b.group.scale.setScalar(k);
    }
    return k;
  }

  /** Follows the camera (call each frame). `viewportH`: device px. */
  update(camera: PerspectiveCamera, viewportH: number): void {
    const scale = viewportH / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const b of this.bodies) b.update(camera, b === this.home || this.membersOn ? this.opacity : 0, 1.1, scale);
    this.dwarfStars.update(camera, scale, this.membersOn ? this.opacity : 0);
    this.dwarfStars.scaled(scale);
  }

  /** X-ray lens circle in device pixels (GL origin bottom-left): photos fade inside it. */
  setLens(on: boolean, x = 0, y = 0, r = 0): void {
    for (const b of this.bodies) {
      b.uniforms.uLensOn.value = on ? 1 : 0;
      (b.uniforms.uLens.value as Vector3).set(x, y, r);
    }
    this.dwarfs.material.uniforms.uOpacity.value = (on ? 0.3 : 0.85) * this.opacity;
  }

  /** Dims the ordinary matter (the X-ray lens shows only dark matter). */
  setOpacity(k: number): void {
    if (k === this.opacity) return;
    this.opacity = k;
    this.dwarfs.material.uniforms.uOpacity.value = 0.85 * k;
  }

  dispose(): void {
    for (const b of this.bodies) b.dispose();
    this.dwarfStars.dispose();
    for (const t of this.textures) t.dispose();
    this.dwarfs.geometry.dispose();
    this.dwarfs.material.dispose();
  }
}
