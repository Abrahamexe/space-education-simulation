import type { StopId } from './LocalGroupScene';

/** Titles of the Local Group evidence stops, for menus outside the (lazily loaded) scene. */
export const LG_STOP_TITLES: { id: StopId; title: string }[] = [
  { id: 'timing', title: 'Zamanlama argümanı' },
  { id: 'dwarfs', title: 'Cüce küresel galaksiler' },
  { id: 'leo1', title: 'Kaçış hızı ve Leo I' },
  { id: 'sgr', title: 'Sagittarius akıntısı' },
  { id: 'lmcwake', title: 'LMC izi ve dinamik sürtünme' },
  { id: 'm31future', title: 'M31’in geleceği: belirsizlik' },
];
