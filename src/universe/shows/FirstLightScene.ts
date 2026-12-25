import { AdditiveBlending, BufferAttribute, Color, MathUtils, Mesh, PerspectiveCamera, PlaneGeometry, Points, Scene, ShaderMaterial, Vector3, type WebGLRenderer } from 'three';
import { temperatureColor } from '../../galaxy/objects/common';
import { sizeAt, T0 } from '../../physics/earlyUniverse';
import dawnFrag from '../../shaders/firstlight/dawn.frag?raw';
import dawnVert from '../../shaders/firstlight/dawn.vert?raw';
import fogFrag from '../../shaders/firstlight/fog.frag?raw';
import { CosmicWebSim, growth, SIM_BOX } from '../CosmicWebSim';

const FOG_VERT = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const smooth = MathUtils.smoothstep;

/**
 * From the glowing fog to today's web in one piece of space, 650 million light-years wide today and always drawn that
 * size: the first light round about, the matter field of the time-lapse (CosmicWebSim), and in it the first stars.
 */
export class FirstLightScene {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(52, 1, 0.5, 2000);
  readonly web: CosmicWebSim;
  private readonly fog: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly dawn: Points<CosmicWebSim['galaxies']['geometry'], ShaderMaterial>[];
  private time = 0;
  private ranked = false;

  constructor(small: boolean) {
    this.web = new CosmicWebSim(7, { detail: small ? 300_000 : 600_000 });
    this.web.group.visible = true;
    this.fog = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      vertexShader: FOG_VERT, fragmentShader: fogFrag, depthTest: false, depthWrite: false,
      uniforms: { uRight: { value: new Vector3() }, uTop: { value: new Vector3() }, uFront: { value: new Vector3() }, uLens: { value: { x: 1, y: 1 } }, uShift: { value: { x: 0, y: 0 } }, uTint: { value: new Color() }, uLight: { value: 1 }, uFar: { value: 1 }, uClear: { value: 0 }, uTime: { value: 0 } },
    }));
    this.fog.frustumCulled = false;
    this.fog.renderOrder = -10;
    // The galaxies' places arrive in this geometry once the field is worked out.
    this.dawn = [0, 1].map((KIND) => {
      const p = new Points(this.web.galaxies.geometry, new ShaderMaterial({
        vertexShader: dawnVert, fragmentShader: dawnFrag, defines: { KIND }, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
        uniforms: { uD: { value: 0 }, uA: { value: 0 }, uScale: { value: 1 }, uBox: { value: SIM_BOX }, uTime: { value: 0 } },
      }));
      p.frustumCulled = false;
      p.renderOrder = 4 - KIND;
      return p;
    });
    this.scene.add(this.fog, this.web.group, ...this.dawn);
  }

  /** The state at an age (Gyr); returns the size (today: 1). */
  set(gyr: number, dt: number, renderer: WebGLRenderer): number {
    this.time += dt;
    const { camera, web, time } = this;
    const a = sizeAt(gyr);
    const T = T0 / a;
    const lt = Math.log10(gyr);
    const h = renderer.domElement.height;
    const lens = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    const scale = h / 2 / lens;

    // ---- The first light -------------------------------------------------------------------------
    const f = this.fog.material.uniforms;
    // As it reddens the eye loses it: nothing of it is seen below some 800 K.
    const light = T >= 3000 ? 1 + 0.8 * smooth(T, 3000, 7000) : smooth(T, 650, 3000) ** 1.5;
    this.fog.visible = light > 0.002;
    if (this.fog.visible) {
      camera.matrixWorld.extractBasis(f.uRight.value as Vector3, f.uTop.value as Vector3, f.uFront.value as Vector3);
      (f.uFront.value as Vector3).negate();
      f.uLens.value = { x: lens * camera.aspect, y: lens };
      f.uShift.value = this.shift;
      temperatureColor(T, f.uTint.value as Color);
      f.uLight.value = light;
      const clear = smooth(lt, Math.log10(2.8e-4), Math.log10(5e-4));
      f.uClear.value = clear;
      f.uFar.value = 1.5 * 10 ** (1.0 * smooth(lt, Math.log10(2.6e-4), Math.log10(3e-3)));
      f.uTime.value = time;
    }

    // ---- Matter ----------------------------------------------------------------------------------
    web.setTime(gyr);
    web.setScale(scale);
    // Blue throughout, its small early differences drawn larger: they are what the web grows from.
    const m = web.darkMatter.material.uniforms;
    m.uEarly.value = 0;
    m.uKeen.value = MathUtils.lerp(7, 1, smooth(lt, Math.log10(0.02), Math.log10(1.2)));
    // Not lit by anything: drawn once the light no longer drowns it.
    const seen = smooth(lt, Math.log10(1.2e-3), Math.log10(0.012));
    const gas = smooth(lt, Math.log10(0.05), Math.log10(0.6));
    const late = smooth(gyr, 1, 9);
    web.setLight(seen * MathUtils.lerp(0.022, 0.0072, late), 0.028 * gas * (1 - 0.5 * late), 0.5);

    if (web.ready && !this.ranked) this.rank();
    for (const p of this.dawn) {
      p.visible = web.ready && a > 0.025 && a < (p === this.dawn[0] ? 0.95 : 0.18);
      const u = p.material.uniforms;
      u.uD.value = growth(a);
      u.uA.value = a;
      u.uScale.value = scale;
      u.uTime.value = time;
    }
    return a;
  }

  /** The order in which the places light up, 0 to 1: the densest first. */
  private rank(): void {
    const g = this.web.galaxies.geometry;
    const form = g.getAttribute('aForm').array;
    const order = Array.from(form, (_, i) => i).sort((i, j) => form[i] - form[j]);
    const out = new Float32Array(form.length);
    order.forEach((i, k) => (out[i] = k / form.length));
    g.setAttribute('aRank', new BufferAttribute(out, 1));
    this.ranked = true;
  }

  private readonly shift = { x: 0, y: 0 };

  /** The camera; `lift`: the picture's middle moved up, of its half height. */
  look(eye: Vector3, lift: number): void {
    const { camera } = this;
    const [w, h] = [window.innerWidth, window.innerHeight];
    camera.aspect = w / h;
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(w, h, 0, (lift * h) / 2, w, h);
    this.shift.y = -lift;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  dispose(): void {
    this.web.dispose();
    this.fog.geometry.dispose();
    for (const m of [this.fog, ...this.dawn]) m.material.dispose();
  }
}
