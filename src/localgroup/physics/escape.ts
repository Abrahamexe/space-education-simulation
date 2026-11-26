import { vEsc, type MilkyWay } from './potential.ts';

const LO = 1e10;
const HI = 1e13;

/**
 * Smallest Milky Way halo M200 (concentration kept) whose escape speed at r reaches v, so an object
 * there moving at v stays bound. null when even a 1e13 Msun halo cannot hold it.
 */
export function minHaloMassBound(rKpc: number, vKms: number, mw: MilkyWay): number | null {
  const esc = (m200: number) => vEsc({ ...mw, halo: { ...mw.halo, m200 } }, rKpc);
  if (!(rKpc > 0) || !(vKms >= 0) || esc(HI) < vKms) return null;
  if (esc(LO) >= vKms) return LO;
  let lo = Math.log(LO);
  let hi = Math.log(HI);
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    if (esc(Math.exp(mid)) >= vKms) hi = mid;
    else lo = mid;
  }
  return Math.exp(hi);
}
