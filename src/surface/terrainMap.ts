/** Layout of the maps made by scripts/build-worlds.mjs: compass direction across, logarithm of the distance (m) down. */
const D0 = 0.8;
const D1 = 160_000;
export const TERRAIN = { W: 4096, H: 2048, D0, D1, LOG: Math.log(D1 / D0), STEP: 1 / 32768 } as const;
