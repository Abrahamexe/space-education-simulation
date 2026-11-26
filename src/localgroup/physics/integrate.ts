/** Accelerations in kpc/Gyr^2 at (x, y, z), written into out[0..2]. */
export type Accel = (x: number, y: number, z: number, out: Float64Array) => void;

const a = new Float64Array(3);

/**
 * Kick-drift-kick leapfrog on state [x, y, z, vx, vy, vz] (kpc, kpc/Gyr), in place.
 * A negative dt integrates backwards. onStep(i) runs after each full step.
 */
export function leapfrog(state: Float64Array, accel: Accel, dtGyr: number, steps: number, onStep?: (i: number) => void): void {
  const h = dtGyr / 2;
  accel(state[0], state[1], state[2], a);
  for (let i = 0; i < steps; i++) {
    state[3] += h * a[0];
    state[4] += h * a[1];
    state[5] += h * a[2];
    state[0] += dtGyr * state[3];
    state[1] += dtGyr * state[4];
    state[2] += dtGyr * state[5];
    accel(state[0], state[1], state[2], a);
    state[3] += h * a[0];
    state[4] += h * a[1];
    state[5] += h * a[2];
    onStep?.(i);
  }
}
