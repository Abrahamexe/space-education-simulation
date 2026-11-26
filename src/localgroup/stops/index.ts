import type { StopId } from '../LocalGroupScene';
import type { Stop } from './types';
import { timingStop } from './timing';
import { dwarfsStop } from './dwarfs';
import { leo1Stop } from './leo1';
import { sgrStop } from './sgr';
import { lmcWakeStop } from './lmcwake';
import { m31FutureStop } from './m31future';

/** Evidence stops in order: easiest first, the uncertainty lesson last. */
export const STOPS: Stop[] = [timingStop, dwarfsStop, leo1Stop, sgrStop, lmcWakeStop, m31FutureStop];

export const stopById = (id: StopId): Stop | undefined => STOPS.find((s) => s.id === id);
