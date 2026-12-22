import lgPhotos from '../../data/generated/localgroup.json';
import universe from '../../data/generated/universe.json';
import type { Loader } from '../../core/Loader';
import { lgDepth } from '../../config/localgroupDeep';
import { SlicedNebula } from './SlicedNebula';

/** A Local Group galaxy from its whole photograph, built in depth (null: no photo). Units: parsecs. */
export function groupMember(id: string, loader: Loader, visibleWidths = 40): SlicedNebula | null {
  const p = lgPhotos.galaxies.find((x) => x.id === id);
  const g = p && universe.localGroup.find((x) => x.name === p.name);
  if (!p || !g) return null;
  return new SlicedNebula(
    {
      kind: 'nebula',
      // Not the galaxy view's ids: no survey cut-out round them (it would hang Milky Way
      // foreground stars in intergalactic space).
      id: `lg-${p.id}`,
      name: p.name,
      short: p.name,
      category: 'galaxy',
      ra: g.ra,
      dec: g.dec,
      distPc: g.dMpc * 1e6,
      framePc: p.full.widthPc,
      facts: { type: '', stats: [], text: '' },
      image: p.id,
      folder: 'localgroup',
      aspect: p.full.aspect,
      widthPc: p.full.widthPc,
      anchor: p.full.anchor as [number, number],
      depth: lgDepth(p.id, p),
      brightness: 1,
      particles: 20_000,
      particleSize: 1 / 280,
      particleGain: 0.05,
      visibleWidths,
    },
    loader,
  );
}
