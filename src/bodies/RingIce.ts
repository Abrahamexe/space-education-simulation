import { type BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, type Texture } from 'three';
import vert from '../shaders/planet/ringice.vert?raw';
import frag from '../shaders/planet/ringice.frag?raw';
import { sunUniforms } from '../core/lighting';
import { fbm3 } from '../utils/noise';
import { Random } from '../utils/random';

const COUNT = 16000;
/** Width of the box of ice round the camera, and thickness of the sheet (planet radii). */
const CELL = 0.05;
const THICK = 0.0016;

/**
 * Saturn's rings from close by: single lumps of ice. Real ones are centimetres to metres across and
 * would never show at this scale, so they are drawn far larger; the sheet gives way to them.
 */
export class RingIce {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(
    ring: Record<string, { value: unknown }>,
    private readonly inner: number,
    private readonly outer: number,
  ) {
    // Lumpy and faceted: the triangles do not share corners, so they shade flat.
    const base = new IcosahedronGeometry(1, 1);
    const pos = base.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const r = 0.95 + 0.75 * fbm3(x * 1.7, y * 1.7, z * 1.7, 3, 11);
      pos.setXYZ(i, x * r, y * r, z * r);
    }
    base.computeVertexNormals();
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('normal', base.getAttribute('normal'));
    const rng = new Random(0x51ce);
    const seed = new Float32Array(COUNT * 4);
    const spin = new Float32Array(COUNT * 4);
    for (let i = 0; i < seed.length; i++) {
      seed[i] = rng.next();
      spin[i] = rng.next();
    }
    geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    geo.setAttribute('aSpin', new InstancedBufferAttribute(spin, 4));
    geo.instanceCount = COUNT;
    this.mesh = new Mesh(
      geo,
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: {
          ...sunUniforms,
          uCamLocal: ring.uCamLocal,
          uSunDirObj: ring.uSunDirObj,
          uFlattening: ring.uFlattening,
          uRingMap: ring.uRingMap as { value: Texture | null },
          uInner: ring.uInner,
          uOuter: ring.uOuter,
          uCell: { value: CELL },
          uThick: { value: THICK },
          uTime: { value: 0 },
          uShow: { value: 0 },
        },
        transparent: true,
        premultipliedAlpha: true,
      }),
    );
    this.mesh.name = 'ring-ice';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 31;
    this.mesh.visible = false;
  }

  /** cam: camera in the ring's space. Returns how much the lumps show (0..1). */
  update(cam: Vector3, elapsed: number): number {
    const r = Math.hypot(cam.x, cam.z);
    const off = Math.max(Math.abs(cam.y), this.inner - r, r - this.outer);
    const k = Math.min(1, Math.max(0, (CELL * 0.42 - off) / (CELL * 0.2)));
    this.mesh.visible = k > 0;
    this.mesh.material.uniforms.uShow.value = k;
    this.mesh.material.uniforms.uTime.value = elapsed;
    return k;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
