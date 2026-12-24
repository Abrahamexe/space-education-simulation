import { AdditiveBlending, BackSide, FrontSide, Mesh, ShaderMaterial, SphereGeometry, type Texture, Vector3 } from 'three';
import vert from '../shaders/planet/aurora.vert?raw';
import frag from '../shaders/planet/aurora.frag?raw';

/** Top of the lights in planet radii: some 400 km, drawn half as high again. */
const TOP = 1.09;
/** Camera distance (radii) beyond which the ovals are too small to show. */
const REACH = 14;

/** Polar lights round the geomagnetic poles. Added to the planet's rotating group. */
export class Aurora {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly tmp = new Vector3();

  /** Geomagnetic north pole: latitude and east longitude, degrees. */
  constructor(latDeg: number, lonDeg: number, private readonly strength = 1) {
    const la = (latDeg * Math.PI) / 180;
    const lo = (lonDeg * Math.PI) / 180;
    this.mesh = new Mesh(
      new SphereGeometry(TOP, 96, 64),
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: {
          uCamLocal: { value: new Vector3() },
          uSunDirLocal: { value: new Vector3(1, 0, 0) },
          uPole: { value: new Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)) },
          uTop: { value: TOP },
          uTime: { value: 0 },
          uIntensity: { value: 0 },
          uOval: { value: null as Texture | null },
          uOvalOn: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.mesh.name = 'aurora';
    this.mesh.renderOrder = 25;
  }

  /** The lights as forecast for now (OvalMap.ts); null: the usual quiet oval. */
  setOval(t: Texture | null): void {
    const u = this.mesh.material.uniforms;
    u.uOval.value = t;
    u.uOvalOn.value = t ? 1 : 0;
  }

  /** Not drawn: another age is shown on the globe. */
  off = false;

  updateView(cameraPos: Vector3, sunPos: Vector3, elapsed: number): void {
    const u = this.mesh.material.uniforms;
    const cam = this.mesh.worldToLocal((u.uCamLocal.value as Vector3).copy(cameraPos));
    const d = cam.length();
    this.mesh.visible = !this.off && d < REACH;
    if (!this.mesh.visible) return;
    (u.uSunDirLocal.value as Vector3).copy(this.mesh.worldToLocal(this.tmp.copy(sunPos))).normalize();
    u.uTime.value = elapsed;
    u.uIntensity.value = this.strength * Math.min(1, (REACH - d) / 4) * 19;
    const side = d < TOP * 1.001 ? BackSide : FrontSide;
    if (this.mesh.material.side !== side) {
      this.mesh.material.side = side;
      this.mesh.material.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
