/**
 * A view as the text after "#" of a link: which view, what it looks at, from where and when.
 * Pure. A link comes from anywhere, so everything read from one is checked. Tested in node.
 */

export type ShareView = 'solar' | 'galaxy' | 'universe' | 'surface';
type Triple = [number, number, number];

export interface ShareState {
  view: ShareView;
  /** What is looked at: a body, a galaxy object, a place of the map; in the sky a body or shower. */
  id?: string;
  /** Universe: the step of the scale path. */
  scale?: string;
  /** Camera from what it looks at: in body radii (solar), pc (galaxy), Mpc (universe). */
  offset?: Triple;
  up?: Triple;
  /** The point looked at, where that is no object (pc, Mpc). */
  at?: Triple;
  /** Instant, ms UTC; absent: now. */
  time?: number;
  /** Simulated days a second; absent: real time. */
  rate?: number;
  paused?: boolean;
  /** True sizes and distances. */
  real?: boolean;
  /** A sky event under way. */
  event?: string;
  site?: { lat: number; lon: number; heightM: number; name: string };
  /** Sky: azimuth, altitude, field of view (deg). */
  look?: Triple;
}

const VIEWS: readonly ShareView[] = ['solar', 'galaxy', 'universe', 'surface'];
/** Six digits: finer than a pixel of any view. */
const short = (n: number) => String(Number(n.toPrecision(6)));
const pack = (t: Triple) => t.map(short).join('_');

export function encodeShare(s: ShareState): string {
  const p = new URLSearchParams();
  p.set('v', s.view);
  if (s.id) p.set('id', s.id);
  if (s.scale) p.set('sc', s.scale);
  if (s.offset) p.set('c', pack(s.offset));
  if (s.up) p.set('up', pack(s.up));
  if (s.at) p.set('at', pack(s.at));
  if (s.time !== undefined) p.set('t', new Date(s.time).toISOString().slice(0, 19));
  if (s.rate !== undefined) p.set('r', short(s.rate));
  if (s.paused) p.set('p', '1');
  if (s.real) p.set('real', '1');
  if (s.event) p.set('e', s.event);
  // A tenth of a degree is some ten kilometres: the sky is the same, the address is not given away.
  if (s.site) p.set('s', [s.site.lat.toFixed(1), s.site.lon.toFixed(1), Math.round(s.site.heightM), s.site.name].join('_'));
  if (s.look) p.set('l', pack(s.look));
  return p.toString();
}

function triple(v: string | null, limit = 1e13): Triple | undefined {
  if (!v) return undefined;
  const n = v.split('_').map(Number);
  return n.length === 3 && n.every((x) => Number.isFinite(x) && Math.abs(x) <= limit) ? (n as Triple) : undefined;
}

const word = (v: string | null) => (v && /^[\p{L}\p{N}_ .,°’/:+'*()−-]{1,80}$/u.test(v) ? v : undefined);

/** Null when the text is no view of ours. */
export function decodeShare(hash: string): ShareState | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const view = p.get('v') as ShareView;
  if (!VIEWS.includes(view)) return null;
  const s: ShareState = { view };
  const set = <K extends keyof ShareState>(k: K, v: ShareState[K] | undefined) => {
    if (v !== undefined) s[k] = v;
  };
  set('id', word(p.get('id')));
  set('scale', word(p.get('sc')));
  const offset = triple(p.get('c'));
  if (offset && Math.hypot(...offset) > 0) s.offset = offset;
  const up = triple(p.get('up'), 2);
  if (up && Math.hypot(...up) > 0.1) s.up = up;
  set('at', triple(p.get('at')));
  const t = p.get('t') ? Date.parse(`${p.get('t')}Z`) : Number.NaN;
  // The orbits' theories hold for some thousand years round today.
  if (Number.isFinite(t) && Math.abs(t) < 6.3e13) s.time = t;
  const r = p.get('r') ? Number(p.get('r')) : Number.NaN;
  if (Number.isFinite(r) && r !== 0 && Math.abs(r) <= 366) s.rate = r;
  if (p.get('p') === '1') s.paused = true;
  if (p.get('real') === '1') s.real = true;
  set('event', word(p.get('e')));
  const site = (p.get('s') ?? '').split('_');
  const [lat, lon, heightM] = site.slice(0, 3).map(Number);
  const name = word(site[3] ?? null);
  if (name && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && heightM >= -500 && heightM < 9000) s.site = { lat, lon, heightM, name };
  const look = triple(p.get('l'), 360);
  if (look && look[2] > 0) s.look = look;
  return s;
}
