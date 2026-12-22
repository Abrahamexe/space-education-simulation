import { MathUtils, Matrix3, type PerspectiveCamera, type Texture, Vector3 } from 'three';
import type { BlackHoleView } from '../core/effects/BlackHoleEffect';
import { SCENE_TO_GALACTIC } from '../physics/frames';
import type { BlackHoleInfo } from './objects/common';

const tmp = new Vector3();
const camRot = new Matrix3();
const invRot = new Matrix3();

/**
 * The black hole worth ray-tracing this frame (largest Einstein ring on screen), described in its own
 * frame for the effect; null if none. Positions and camera in parsecs.
 */
export function blackHoleView(holes: readonly BlackHoleInfo[], camera: PerspectiveCamera, viewportCssHeight: number, sky: Texture | null, elapsed: number): BlackHoleView | null {
  const tanHalf = Math.tan(MathUtils.degToRad(camera.fov) / 2);
  const pxPerRad = viewportCssHeight / (2 * tanHalf);
  let best: BlackHoleInfo | null = null;
  let bestPx = 0.6;
  for (const h of holes) {
    const D = camera.position.distanceTo(h.position);
    if (!(D > 0)) continue;
    // Einstein radius for a background at infinity: sqrt(2 Rs / D).
    const px = Math.sqrt((2 * h.rsPc) / D) * pxPerRad;
    if (px < bestPx) continue;
    // Well behind the camera: skip.
    tmp.copy(h.position).applyMatrix4(camera.matrixWorldInverse);
    if (tmp.z > 0 && D > h.rsPc * 60) continue;
    best = h;
    bestPx = px;
  }
  if (!best) return null;

  invRot.copy(best.rot).transpose();
  const camPos = camera.position.clone().sub(best.position).applyMatrix3(invRot).divideScalar(best.rsPc);
  camera.updateMatrixWorld();
  const e = camera.matrixWorld.elements;
  const right = new Vector3(e[0], e[1], e[2]).normalize().applyMatrix3(invRot);
  const up = new Vector3(e[4], e[5], e[6]).normalize().applyMatrix3(invRot);
  const back = new Vector3(e[8], e[9], e[10]).normalize().applyMatrix3(invRot);
  camRot.set(right.x, up.x, back.x, right.y, up.y, back.y, right.z, up.z, back.z);
  const skyMat = SCENE_TO_GALACTIC.clone().multiply(best.rot);
  return {
    camPos,
    camRot: camRot,
    tanHalfFov: tanHalf,
    disc: best.disc,
    sky,
    skyGain: best.skyGain ?? 1.4,
    skyMat,
    time: elapsed,
  };
}
