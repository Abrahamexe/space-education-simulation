import { MOUSE, TOUCH } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA } from '../config/visual';

/** A view's own orbit-controls feel, restored when the free camera is switched off. */
export interface OrbitFeel {
  dampingFactor: number;
  rotateSpeed: number;
  panSpeed: number;
}

/**
 * Free camera ("Serbest", M) for every view, with the Solar System's mouse controls
 * (CameraRig map mode): left drag orbits, right drag slides the view over the view's
 * base plane (the plane square to camera.up: ecliptic, Galactic disc, supergalactic
 * plane), the wheel dollies towards the pivot, short damping. Off, the view's own feel
 * comes back, with right drag panning in the screen plane.
 */
export function applyMapMode(c: OrbitControls, on: boolean, base: OrbitFeel): void {
  c.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
  c.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
  c.dampingFactor = on ? CAMERA.map.dampingFactor : base.dampingFactor;
  c.rotateSpeed = on ? CAMERA.map.rotateSpeed : base.rotateSpeed;
  c.panSpeed = on ? CAMERA.map.panSpeed : base.panSpeed;
  c.screenSpacePanning = !on;
}
