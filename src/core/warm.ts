import type { Object3D } from 'three';

let compile: ((o: Object3D) => Promise<void>) | null = null;

/** Set once by the app: compiles an object's shaders for the view it will join. */
export function setWarmer(fn: (o: Object3D) => Promise<void>): void {
  compile = fn;
}

/**
 * Resolves when an object made while the app runs can be drawn without a stall. Add it to the scene then:
 * a shader first met in a frame holds that frame until it is compiled (up to 200 ms).
 */
export function warm(o: Object3D): Promise<void> {
  return compile ? compile(o).catch(() => undefined) : Promise.resolve();
}
