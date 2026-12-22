import type { DepthSpec } from '../../config/deepsky';

/** How a picture's object is filled out into a body (photovolume.frag). Lengths in picture widths. */
export interface Body {
  /** 0 gas, 1 disc, 2 disc seen edge-on, 3 spheroid. */
  model: 0 | 1 | 2 | 3;
  half: [number, number, number];
  body: [number, number];
  fat: number;
  thread: number;
  dust: number;
}

/** Null: a field of many far-apart galaxies, which has no body of its own. */
export function bodyOf(d: DepthSpec, galaxy: boolean, zRange: number, aspect: number): Body | null {
  const h = 1 / aspect;
  switch (d.model) {
    case 'disc': {
      // Heights are measured along the line of sight in the sheared frame: longer by 1 / cos i.
      const c = Math.cos((d.incDeg * Math.PI) / 180);
      const e = d.extent * 1.2;
      return { model: 1, half: [e, e, (0.05 + d.bulge * 2.4) / c], body: [d.bulge, d.extent], fat: 0, thread: 1, dust: 1 };
    }
    case 'edge': {
      const e = d.length * 1.25;
      return { model: 2, half: [e, e, e], body: [d.bulge, d.length], fat: 0, thread: 1, dust: 1 };
    }
    case 'ellipsoid': {
      const z = Math.max(d.depth, 0.12);
      return { model: 3, half: [d.extent, d.extent, d.extent * z], body: [z, d.extent], fat: 0, thread: d.lumpy ? 1 : 0, dust: 0 };
    }
    case 'flat': {
      const pair = galaxy;
      return { model: 0, half: [0.62, 0.62 * h + 0.08, 0.3], body: [0, 0], fat: pair ? 0.05 : 0.2, thread: pair ? 0.45 : 1, dust: pair ? 0.3 : 0.8 };
    }
    // Clouds: thick wherever they are bright. A bowl, a wall or a pillar is only the lit face of one.
    case 'bowl':
      return { model: 0, half: [0.66, 0.66 * Math.max(h, 0.7), Math.max(0.5, zRange + 0.3)], body: [0, 0], fat: 0.2, thread: 1, dust: 1 };
    case 'sheet':
    case 'pillars':
      return { model: 0, half: [0.66, 0.66 * Math.max(h, 0.7), 0.52], body: [0, 0], fat: 0.17, thread: 1, dust: 1 };
    // Shells and lobes: their own walls, only a little fuller than measured.
    default:
      return { model: 0, half: [0.66, 0.66 * Math.max(h, 0.8), zRange * 1.35 + 0.05], body: [0, 0], fat: 0.04, thread: 1, dust: 0.45 };
  }
}
