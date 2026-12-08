/**
 * The newest real pictures a telescope or rover has sent home.
 *
 * Hubble, Webb: MAST (STScI archive) preview JPEGs of calibrated images. Only
 * public data: a programme's images are usually private for a while after they
 * are taken, so "newest" means newest released, typically a few days old. The
 * MAST API sends no CORS headers, so the query goes through the dev / preview
 * server's proxy (vite.config.ts: /mast/invoke); the JPEGs load directly.
 *
 * Curiosity, Perseverance: NASA/JPL raw-image feeds (open CORS). Unprocessed
 * frames as they come down through the Deep Space Network, hours after they
 * were taken.
 */

import type { Telescope } from './LiveObservation';
import { tx } from '../i18n/core.ts';

export type Rover = 'curiosity' | 'perseverance';

export interface LiveImage {
  /** Image to show (a preview size where the source offers one). */
  src: string;
  /** Page or file to open for the full picture. */
  href: string;
  /** What is in the picture: target or camera. */
  title: string;
  /** Instrument, filter or camera. */
  detail: string;
  taken: Date;
  /** Released to the public (telescopes) or received on Earth (rovers). */
  arrived: Date | null;
  /** Mars day (rovers). */
  sol?: number;
  program?: string;
}

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const MJD_UNIX = 40587;
const fromMjd = (mjd: number) => new Date((mjd - MJD_UNIX) * 86_400_000);
const toMjd = (ms: number) => ms / 86_400_000 + MJD_UNIX;

// ---- Telescopes (MAST) ----------------------------------------------------------------

const COLLECTION: Record<Telescope, string> = { hubble: 'HST', webb: 'JWST' };
const COLUMNS = 'obs_id,instrument_name,filters,target_name,t_min,t_obs_release,jpegURL,proposal_id,obs_title';

const mastFile = (uri: string) => `https://mast.stsci.edu/api/v0.1/Download/file?uri=${encodeURIComponent(uri)}`;

async function mast(request: Json, timeoutMs: number): Promise<Json[] | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}mast/invoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ request: JSON.stringify(request) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!r.ok) continue;
      const j = (await r.json()) as Json;
      if (Array.isArray(j.data)) return j.data as Json[];
    } catch {
      /* try again, then give up */
    }
  }
  return null;
}

const baseFilters = (t: Telescope) => [
  { paramName: 'obs_collection', values: [COLLECTION[t]] },
  { paramName: 'dataproduct_type', values: ['image'] },
  { paramName: 'calib_level', values: [3] },
  { paramName: 'dataRights', values: ['PUBLIC'] },
  { paramName: 'intentType', values: ['science'] },
];

function toImage(r: Json): LiveImage {
  const filters = String(r.filters ?? '').replace(/;/g, ' + ');
  return {
    src: mastFile(String(r.jpegURL)),
    href: mastFile(String(r.jpegURL)),
    title: String(r.target_name ?? '').replace(/-/g, ' ').trim() || String(r.obs_id),
    detail: [r.instrument_name, filters && filters !== 'detection' ? filters : null].filter(Boolean).join(' · '),
    taken: fromMjd(Number(r.t_min)),
    arrived: Number.isFinite(Number(r.t_obs_release)) ? fromMjd(Number(r.t_obs_release)) : null,
    program: r.proposal_id ? `#${r.proposal_id}${r.obs_title ? ` · ${r.obs_title}` : ''}` : undefined,
  };
}

/** One picture per target and programme (a visit yields one per filter), newest first. */
function pick(rows: Json[], key: (r: Json) => number, limit: number): LiveImage[] {
  const seen = new Set<string>();
  const out: LiveImage[] = [];
  for (const r of rows.filter((r) => r.jpegURL && r.filters !== 'detection').sort((a, b) => key(b) - key(a))) {
    const id = `${r.proposal_id}|${r.target_name}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(toImage(r));
    if (out.length >= limit) break;
  }
  return out;
}

/** The telescope's most recently released images (last week), one per target. */
export async function fetchRecentImages(t: Telescope, limit = 16): Promise<LiveImage[] | null> {
  const now = toMjd(Date.now());
  const rows = await mast(
    {
      service: 'Mast.Caom.Filtered',
      format: 'json',
      params: { columns: COLUMNS, filters: [...baseFilters(t), { paramName: 't_obs_release', values: [{ min: now - 7, max: now }] }] },
      pagesize: 2000,
      page: 1,
    },
    30_000,
  );
  return rows && pick(rows, (r) => Number(r.t_obs_release), limit);
}

/** The telescope's own earlier public images of a sky position, newest first. */
export async function fetchTargetImages(t: Telescope, raDeg: number, decDeg: number, limit = 8): Promise<LiveImage[] | null> {
  const rows = await mast(
    {
      service: 'Mast.Caom.Filtered.Position',
      format: 'json',
      params: { columns: COLUMNS, filters: baseFilters(t), position: `${raDeg.toFixed(5)}, ${decDeg.toFixed(5)}, 0.03` },
      pagesize: 2000,
      page: 1,
    },
    45_000,
  );
  return rows && pick(rows, (r) => Number(r.t_min), limit);
}

// ---- Mars rovers (NASA/JPL raw images) -------------------------------------------------

/** Camera codes in the feeds → names. */
const CAMERAS: Record<string, string> = {
  NAV_LEFT_B: tx('Navcam (sol)'),
  NAV_RIGHT_B: tx('Navcam (sağ)'),
  NAV_LEFT_A: tx('Navcam (sol)'),
  NAV_RIGHT_A: tx('Navcam (sağ)'),
  FHAZ_LEFT_B: tx('Ön Hazcam (sol)'),
  FHAZ_RIGHT_B: tx('Ön Hazcam (sağ)'),
  RHAZ_LEFT_B: tx('Arka Hazcam (sol)'),
  RHAZ_RIGHT_B: tx('Arka Hazcam (sağ)'),
  MAST_LEFT: tx('Mastcam (sol)'),
  MAST_RIGHT: tx('Mastcam (sağ)'),
  MAHLI: tx('MAHLI (kol ucu mercek)'),
  MARDI: tx('MARDI (iniş kamerası)'),
  CHEMCAM_RMI: 'ChemCam RMI',
  NAVCAM_LEFT: tx('Navcam (sol)'),
  NAVCAM_RIGHT: tx('Navcam (sağ)'),
  FRONT_HAZCAM_LEFT_A: tx('Ön Hazcam (sol)'),
  FRONT_HAZCAM_RIGHT_A: tx('Ön Hazcam (sağ)'),
  REAR_HAZCAM_LEFT: tx('Arka Hazcam (sol)'),
  REAR_HAZCAM_RIGHT: tx('Arka Hazcam (sağ)'),
  MCZ_LEFT: tx('Mastcam-Z (sol)'),
  MCZ_RIGHT: tx('Mastcam-Z (sağ)'),
  SUPERCAM_RMI: 'SuperCam RMI',
  SHERLOC_WATSON: 'SHERLOC WATSON',
  SHERLOC_ACI: 'SHERLOC ACI',
  PIXL_MCC: 'PIXL MCC',
  SKYCAM: 'MEDA SkyCam',
  CACHECAM: 'CacheCam',
};

const cameraName = (code: string): string => CAMERAS[code] ?? code.replace(/_/g, ' ');

async function getJson(url: string): Promise<Json | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (r.ok) return (await r.json()) as Json;
    } catch {
      /* try again, then give up */
    }
  }
  return null;
}

/** UTC stamps without a zone mark (Perseverance) are still UTC. */
const utc = (s: unknown): Date => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(String(s)) ? String(s) : `${s}Z`);

async function curiosity(limit: number): Promise<LiveImage[] | null> {
  const j = await getJson('https://mars.nasa.gov/api/v1/raw_image_items/?order=sol%20desc,date_taken%20desc&per_page=200&page=0&condition_1=msl:mission');
  if (!j || !Array.isArray(j.items)) return null;
  // The feed mixes full frames with 64 px thumbnails, 256 px quick looks and
  // 1×1 px placeholders: full frames first, quick looks only to fill up.
  const area = (r: Json) => {
    const m = /\((\d+),(\d+),(\d+),(\d+)\)/.exec(String(r.subframe_rect ?? ''));
    return m ? (+m[3] - +m[1] + 1) * (+m[4] - +m[2] + 1) : Infinity;
  };
  const rows = (j.items as Json[]).filter((r) => !r.is_thumbnail && r.extended?.sample_type !== 'thumbnail' && area(r) >= 128 * 128 && r.https_url);
  const good = rows.filter((r) => r.extended?.sample_type !== 'downsampled');
  const list = (good.length >= 6 ? good : [...good, ...rows.filter((r) => r.extended?.sample_type === 'downsampled')]).slice(0, limit);
  return list.map((r) => ({
    src: String(r.https_url),
    href: String(r.https_url),
    title: cameraName(String(r.instrument)),
    detail: '',
    taken: utc(r.date_taken),
    arrived: r.date_received ? utc(r.date_received) : null,
    sol: Number(r.sol),
  }));
}

async function perseverance(limit: number): Promise<LiveImage[] | null> {
  const j = await getJson('https://mars.nasa.gov/rss/api/?feed=raw_images&category=mars2020&feedtype=json&num=100&page=0&order=sol+desc&extended=sample_type::full,');
  if (!j || !Array.isArray(j.images)) return null;
  return (j.images as Json[])
    .filter((r) => r.image_files?.medium || r.image_files?.large)
    .sort((a, b) => +utc(b.date_taken_utc) - +utc(a.date_taken_utc))
    .slice(0, limit)
    .map((r) => ({
      src: String(r.image_files.large ?? r.image_files.medium),
      href: String(r.link ?? r.image_files.full_res ?? r.image_files.large),
      title: cameraName(String(r.camera?.instrument ?? '')),
      detail: '',
      taken: utc(r.date_taken_utc),
      arrived: r.date_received ? utc(r.date_received) : null,
      sol: Number(r.sol),
    }));
}

/** The rover's newest raw frames, newest first. Null when the feed is unavailable. */
export function fetchRoverImages(rover: Rover, limit = 24): Promise<LiveImage[] | null> {
  return rover === 'curiosity' ? curiosity(limit) : perseverance(limit);
}
