import type { StopId } from './LocalGroupScene';
import { tx } from '../i18n/core.ts';

/** Titles of the Local Group evidence stops, for menus outside the (lazily loaded) scene. */
export const LG_STOP_TITLES: { id: StopId; title: string }[] = [
  { id: 'timing', title: tx('Zamanlama argümanı') },
  { id: 'dwarfs', title: tx('Cüce küresel galaksiler') },
  { id: 'leo1', title: tx('Kaçış hızı ve Leo I') },
  { id: 'sgr', title: tx('Sagittarius akıntısı') },
  { id: 'lmcwake', title: tx('LMC izi ve dinamik sürtünme') },
  { id: 'm31future', title: tx('M31’in geleceği: belirsizlik') },
];
