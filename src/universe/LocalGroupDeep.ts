import { MathUtils, PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import lgPhotos from '../data/generated/localgroup.json';
import universe from '../data/generated/universe.json';
import { SlicedNebula } from '../galaxy/objects/SlicedNebula';
import { lgDepth } from '../config/localgroupDeep';
import { equatorialToScene } from '../physics/frames';
import type { Loader } from '../core/Loader';

/** Parsecs per Mpc (the universe map's unit). */
const PC = 1e6;

interface Item {
  name: string;
  neb: SlicedNebula;
  /** Light centre on the map (Mpc, scene frame). */
  pos: Vector3;
  /** Width of the whole picture (Mpc). */
  widthMpc: number;
  /** 0..1: how far the flat photo has given way to the 3-D version. */
  k: number;
}

/**
 * The Local Group's members up close on the universe map, built like the galaxies of the galaxy
 * view (SlicedNebula): the whole photograph draped over a relief from the galaxy's structure (a
 * tilted disc, a spheroid, ...), soft particles carrying the shape from the side, 1K → 4K → tiles
 * as you come closer. They live in their own scene in parsecs (the shaders' units) and are drawn
 * after the map with a camera that is the map's own scaled by 10⁶; from afar the map keeps its flat
 * photos, which hand over as you approach.
 */
export class LocalGroupDeep {
  readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera();
  private readonly items: Item[] = [];
  private readonly byName = new Map<string, Item>();
  private elapsed = 0;
  private anyVisible = false;

  constructor(loader: Loader) {
    this.scene.matrixWorldAutoUpdate = true;
    for (const p of lgPhotos.galaxies) {
      const g = universe.localGroup.find((x) => x.name === p.name);
      if (!g) continue;
      const distPc = g.dMpc * PC;
      const neb = new SlicedNebula(
        {
          kind: 'nebula',
          // Not the galaxy view's ids: no survey cut-out round them (it would hang Milky Way
          // foreground stars in intergalactic space).
          id: `lg-${p.id}`,
          name: p.name,
          short: p.name,
          category: 'galaxy',
          ra: g.ra,
          dec: g.dec,
          distPc,
          framePc: p.full.widthPc,
          facts: { type: '', stats: [], text: '' },
          image: p.id,
          folder: 'localgroup',
          aspect: p.full.aspect,
          widthPc: p.full.widthPc,
          anchor: p.full.anchor as [number, number],
          depth: lgDepth(p.id, p),
          brightness: 1,
          particles: 20_000,
          particleSize: 1 / 280,
          particleGain: 0.05,
          visibleWidths: 40,
        },
        loader,
      );
      neb.fade = 0;
      this.scene.add(neb.group);
      const it: Item = { name: p.name, neb, pos: equatorialToScene(g.ra, g.dec).multiplyScalar(g.dMpc), widthMpc: p.full.widthPc / PC, k: 0 };
      this.items.push(it);
      this.byName.set(p.name, it);
    }
  }

  /** 0..1: how much of the member called `name` is drawn in 3-D (its flat photo gives way by as much). */
  amount(name: string): number {
    return this.byName.get(name)?.k ?? 0;
  }

  /** Start loading a member's pictures ahead of a flight that ends `distMpc` from it. */
  preload(name: string, distMpc: number): void {
    const it = this.byName.get(name);
    if (!it) return;
    const from = it.pos.clone().multiplyScalar(PC);
    from.addScaledVector(from.clone().normalize(), -distMpc * PC);
    void it.neb.preload(from);
  }

  /** Follow the map's camera (Mpc) and hand the photos over by distance. */
  update(cam: PerspectiveCamera, dt: number, viewportH: number, off: boolean): void {
    this.elapsed += dt;
    const c = this.camera;
    if (c.fov !== cam.fov || c.aspect !== cam.aspect || c.near !== cam.near * PC || c.far !== cam.far * PC) {
      c.fov = cam.fov;
      c.aspect = cam.aspect;
      c.near = cam.near * PC;
      c.far = cam.far * PC;
      c.updateProjectionMatrix();
    }
    c.position.copy(cam.position).multiplyScalar(PC);
    c.quaternion.copy(cam.quaternion);
    c.updateMatrixWorld(true);

    const scale = viewportH / (2 * Math.tan(MathUtils.degToRad(c.fov) / 2));
    const ease = Math.min(1, dt * 3 || 1);
    this.anyVisible = false;
    for (const it of this.items) {
      const dist = cam.position.distanceTo(it.pos);
      // Hand over from ~25 picture widths in; the relief must be built first (no empty frame).
      const want = off ? 0 : 1 - MathUtils.smoothstep(dist, it.widthMpc * 10, it.widthMpc * 25);
      it.k += ((it.neb.ready ? want : 0) - it.k) * ease;
      if (it.k < 0.002 && want === 0) it.k = 0;
      it.neb.fade = it.k;
      // Loading follows the distance even before it shows.
      if (off && it.k === 0) {
        it.neb.group.visible = false;
        continue;
      }
      it.neb.update({ camera: c, dt, elapsed: this.elapsed, focusId: null });
      for (const m of it.neb.scaled()) m.uniforms.uScale.value = scale;
      if (it.neb.group.visible) this.anyVisible = true;
    }
  }

  /** Drawn over the map (its depth cleared: the two use different units). */
  render(renderer: WebGLRenderer): void {
    if (!this.anyVisible) return;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
  }
}
