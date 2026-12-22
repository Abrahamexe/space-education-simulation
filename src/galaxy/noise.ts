import { Data3DTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';

const N = 64;
const M = 128;

/** Tiling 3-D noise (scripts/build-galaxy-noise.mjs) for the gas of the Galaxy: smooth fields and ridged threads. */
export interface GalaxyNoise {
  smooth: Data3DTexture;
  threads: Data3DTexture;
}

let loading: Promise<GalaxyNoise> | null = null;

export function galaxyNoise(): Promise<GalaxyNoise> {
  return (loading ??= (async () => {
    const r = await fetch(`${import.meta.env.BASE_URL}data/galaxy/noise.bin.z`);
    if (!r.ok) throw new Error(`${r.status} noise.bin.z`);
    const d = unzlibSync(new Uint8Array(await r.arrayBuffer()));
    const make = (data: Uint8Array, n: number, red: boolean) => {
      const t = new Data3DTexture(data as Uint8Array<ArrayBuffer>, n, n, n);
      t.format = red ? RedFormat : RGBAFormat;
      t.type = UnsignedByteType;
      t.minFilter = LinearMipmapLinearFilter;
      t.magFilter = LinearFilter;
      t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
      t.generateMipmaps = true;
      t.unpackAlignment = 1;
      t.needsUpdate = true;
      return t;
    };
    return { smooth: make(d.slice(0, N ** 3 * 4), N, false), threads: make(d.slice(N ** 3 * 4), M, true) };
  })().catch((e) => {
    loading = null;
    throw e;
  }));
}
