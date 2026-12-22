import { Group, MathUtils, Matrix4, Vector3, Vector4, type ShaderMaterial } from 'three';
import type { GasDef } from '../../config/deepsky';
import { equatorialToScene } from '../../physics/frames';
import { DEG, skyFrame, temperatureColor, type BlackHoleInfo, type DeepContext, type DeepObject, type DeepTarget } from './common';
import { GasBody } from './GasBody';
import { makeGlow } from './StarGlow';

/**
 * A nebula known by its measured place and size but without a picture good enough to build on: a body of
 * gas of its kind, ray-marched, round the stars that light it. Its size and place are the catalogue's; the
 * fine structure is drawn (its card says so).
 */
export class GasCloud implements DeepObject {
  readonly group = new Group();
  readonly targets: DeepTarget[] = [];
  readonly blackHoles: BlackHoleInfo[] = [];
  readonly position: Vector3;
  private readonly body: GasBody;
  private readonly glows: ReturnType<typeof makeGlow>[] = [];

  constructor(readonly def: GasDef) {
    const dir = equatorialToScene(def.ra, def.dec);
    this.position = dir.clone().multiplyScalar(def.distPc);
    const frame: Matrix4 = skyFrame(dir, this.position);
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(frame);
    this.group.name = `deepsky-${def.id}`;

    // Sky frame: x west, y north, z towards the Sun.
    const pa = (def.axisDeg ?? 0) * DEG;
    const tilt = (def.tiltDeg ?? 0) * DEG;
    const axis = new Vector3(-Math.sin(pa) * Math.cos(tilt), Math.cos(pa) * Math.cos(tilt), Math.sin(tilt));
    const h = (k: number) => {
      const v = Math.sin(def.seed * 12.9898 + k * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    const reach = def.model === 'planetary' ? 1.12 : 1.4;
    this.body = new GasBody({ model: def.model, half: [reach, reach, reach], unit: def.radiusPc, gain: def.gain ?? 1, axis, form: new Vector4(...def.form), seed: new Vector3(h(1), h(2), h(3)) });
    // A remnant's long side lies along its position angle.
    if (def.model === 'remnant') {
      const x = axis.clone();
      const z = new Vector3(0, 0, 1).addScaledVector(x, -x.z).normalize();
      this.body.place(new Vector3(), x, new Vector3().crossVectors(z, x), z);
    }
    this.body.mesh.name = `${def.id}-gas`;
    this.group.add(this.body.mesh);

    for (const s of def.stars ?? []) {
      const c = temperatureColor(s.tempK);
      const g = makeGlow([c.r, c.g, c.b], def.radiusPc * s.size, 2.6, 6, 0.4);
      g.position.set(...s.at).multiplyScalar(def.radiusPc);
      this.glows.push(g);
      this.group.add(g);
    }

    const north = new Vector3().setFromMatrixColumn(frame, 1).normalize();
    this.targets.push({
      id: def.id,
      name: def.name,
      fact: def.facts.text,
      facts: def.facts,
      kind: 'nebula',
      category: def.category,
      position: this.position,
      range: [0, 8000],
      framePc: def.framePc,
      priority: 8,
      viewDir: dir.clone().negate().addScaledVector(north, 0.25).normalize(),
      minPc: def.radiusPc * 0.05,
      maxDistPc: 6000,
      occludePc: def.radiusPc * 0.4,
      distPc: def.distPc,
    });
  }

  scaled(): ShaderMaterial[] {
    return this.glows.map((g) => g.material);
  }

  update(ctx: DeepContext): void {
    const dist = ctx.camera.position.distanceTo(this.position);
    const far = this.def.radiusPc * 260;
    this.group.visible = dist < far;
    if (this.group.visible) this.body.update(ctx.camera, 1 - MathUtils.smoothstep(dist, far * 0.35, far));
  }
}
