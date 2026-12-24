/**
 * Elevations and photographs round the landing sites of src/surface/worlds.ts: windows cut out of the
 * published mosaics, kept in assets-src/worlds as <site>_<layer>.f32 with a .json beside each.
 *
 * Moon: LROC NAC terrain models and orthophotos (NASA/GSFC/Arizona State University), LOLA 1024 px/deg
 * and the 118 m global model (NASA/GSFC, USGS). Mars: HiRISE models and orthophotos of Jezero and Gale
 * (NASA/JPL/University of Arizona, USGS), HRSC–MOLA blend at 200 m (ESA/DLR/FU Berlin, NASA/GSFC, USGS).
 *
 *   node scripts/fetch-worlds.mjs [site …]
 */
import fs from 'node:fs';
import { openRaw, openTiff } from './lib/remote-tiff.mjs';

const OUT = 'assets-src/worlds';
fs.mkdirSync(OUT, { recursive: true });
const NAC = 'https://pds.mcp.nasa.gov/data/store/img/lunar_reconnaissance_orbiter/pds4/lroc/lro-l-lroc-5-rdr/LROLRC_2001/DATA/SDP/NAC_DTM/';
const USGS = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/';
const MAP = 'https://planetarymaps.usgs.gov/mosaic/';
const LOLA = 'https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/';
const RAD = Math.PI / 180;
const MOON = 1737400, MARS = 3396190;

export const SITES = {
  apollo11: { world: 'moon', lat: 0.67416, lon: 23.47314 },
  apollo15: { world: 'moon', lat: 26.13239, lon: 3.6333 },
  apollo17: { world: 'moon', lat: 20.1911, lon: 30.7723 },
  jezero: { world: 'mars', lat: 18.4447, lon: 77.4508 },
  gale: { world: 'mars', lat: -4.5895, lon: 137.4417 },
};

/** Equirectangular metres: x = R·cos(lat1)·(lon − lon0), y = R·lat; top left corner at (tx, ty). */
const eqc = (R, lon0, lat1, tx, ty, res) => ({ kind: 'eqc', R, lon0, k: Math.cos(lat1 * RAD), tx, ty, res });
const at = (g, lat, lon) => {
  if (g.kind === 'deg') return [(lon - g.lon0) * g.ppd, (g.lat0 - lat) * g.ppd];
  let d = lon - g.lon0;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return [(g.R * d * RAD * g.k - g.tx) / g.res, (g.ty - g.R * lat * RAD) / g.res];
};
const nacGrid = (lat1, tx, ty, res) => eqc(MOON, 180, lat1, tx, ty, res);
/** `head`: records of label before the picture (^IMAGE of the label, less one). */
const img = (a, m, w, h, float, head = 1) => () => openRaw(`${NAC}${a}/NAC_DTM_${a}_${m}.IMG`, { w, h, offset: head * w * (float ? 4 : 2), bits: float ? 32 : 16, float, nodata: float ? undefined : -32768 });
const lola = (tile, lat0, lon0) => ({ open: () => openRaw(`${LOLA}ldem_1024_${tile}.img`, { w: 30720, h: 15360, offset: 0, bits: 16, scale: 0.5 }), grid: { kind: 'deg', lat0, lon0, ppd: 1024 } });
const GLOBAL_MOON = { open: () => openTiff(MAP + 'Lunar_LRO_LOLA_Global_LDEM_118m_Mar2014.tif'), grid: eqc(MOON, 0, 0, -5458203.076608, 2729101.538304, 118.4505876), half: 1100, fix: 0.5 };
const GLOBAL_MARS = { open: () => openTiff(MAP + 'Mars/HRSC_MOLA_Blend/Mars_HRSC_MOLA_BlendDEM_Global_200mp_v2.tif'), grid: { kind: 'deg', lat0: 90, lon0: -180, ppd: 1 / 0.003374120830641 }, half: 800 };
const [A11, A15, A17] = [[-4748754, 37496], [-4810338, 804664], [-4276880, 645990]];

/** name → where it comes from; `half`: half the window's side (px of the source), `step`: averaged or skipped down. */
const LAYERS = {
  apollo11: {
    far: GLOBAL_MOON,
    mid: { ...lola('00n_15n_000_030', 15, 0), half: 900 },
    near: { open: () => openTiff(NAC + 'APOLLO11/NAC_DTM_APOLLO11.TIF'), grid: nacGrid(1, ...A11, 2), half: 3000 },
    photo: { open: img('APOLLO11', 'M150361817_2M', 2111, 13978, false, 2), grid: nacGrid(1, ...A11, 2), half: 3000 },
    photoNear: { open: img('APOLLO11', 'M150361817_50CM', 8440, 55908), grid: nacGrid(1, ...A11, 0.5), half: 1800 },
  },
  apollo15: {
    far: GLOBAL_MOON,
    mid: { ...lola('15n_30n_000_030', 30, 0), half: 1100 },
    near: { open: () => openTiff(NAC + 'APOLLO15/NAC_DTM_APOLLO15.TIF'), grid: nacGrid(26, ...A15, 2), half: 4000 },
    photo: { open: img('APOLLO15', 'M111571816_2M', 2555, 14311, true), grid: nacGrid(26, ...A15, 2), half: 4000 },
    photoNear: { open: img('APOLLO15', 'M111571816_50CM', 10218, 57245, true), grid: nacGrid(26, ...A15, 0.5), half: 1800 },
  },
  apollo17: {
    far: GLOBAL_MOON,
    mid: { ...lola('15n_30n_030_060', 30, 30), half: 1100 },
    near: { open: () => openTiff(NAC + 'APOLLO17/NAC_DTM_APOLLO17.TIF'), grid: nacGrid(20, ...A17, 5), half: 3000 },
    photo: { open: img('APOLLO17', 'MOSAIC_5M', 9985, 11600), grid: nacGrid(20, ...A17, 5), half: 2400 },
    photoNear: { open: img('APOLLO17', 'MOSAIC_120CM', 41599, 48330), grid: nacGrid(20, ...A17, 1.2), half: 1800 },
  },
  jezero: {
    far: GLOBAL_MARS,
    mid: { open: () => openTiff(USGS + 'mars2020_trn/HiRISE/JEZ_hirise_soc_006_DTM_MOLAtopography_DeltaGeoid_1m_Eqc_latTs0_lon0_blend40.tif'), grid: eqc(MARS, 0, 0, 4577366, 1106618, 1), half: 8000, step: 8, skip: true },
    near: { open: () => openTiff(USGS + 'mars2020_trn/HiRISE/JEZ_hirise_soc_006_DTM_MOLAtopography_DeltaGeoid_1m_Eqc_latTs0_lon0_blend40.tif'), grid: eqc(MARS, 0, 0, 4577366, 1106618, 1), half: 1500 },
    photo: { open: () => openTiff(USGS + 'mars2020_trn/HiRISE/JEZ_hirise_soc_006_orthoMosaic_25cm_Eqc_latTs0_lon0_first.tif'), grid: eqc(MARS, 0, 0, 4577366, 1106618, 0.25), half: 16000, step: 16, skip: true },
    photoNear: { open: () => openTiff(USGS + 'mars2020_trn/HiRISE/JEZ_hirise_soc_006_orthoMosaic_25cm_Eqc_latTs0_lon0_first.tif'), grid: eqc(MARS, 0, 0, 4577366, 1106618, 0.25), half: 1600 },
  },
  gale: {
    far: GLOBAL_MARS,
    mid: { open: () => openTiff(USGS + 'Mars/MSL/MSL_Gale_DEM_Mosaic_1m_v3.tif'), grid: eqc(MARS, 0, 0, 8127993.992786024, -244781.575189438, 1), half: 12000, step: 10, skip: true },
    near: { open: () => openTiff(USGS + 'Mars/MSL/MSL_Gale_DEM_Mosaic_1m_v3.tif'), grid: eqc(MARS, 0, 0, 8127993.992786024, -244781.575189438, 1), half: 1500 },
    photoNear: { open: () => openTiff(USGS + 'Mars/MSL/MSL_Gale_Orthophoto_Mosaic_25cm_v3.tif'), grid: eqc(MARS, 0, 0, 8126248, -241164, 0.25), half: 1600 },
  },
};

if (process.argv[1]?.endsWith('fetch-worlds.mjs')) {
  const only = process.argv.slice(2);
  await Promise.all(Object.entries(LAYERS).filter(([s]) => !only.length || only.includes(s)).map(async ([site, layers]) => {
    await Promise.all(Object.entries(layers).map(async ([name, l]) => {
      const file = `${OUT}/${site}_${name}`;
      if (fs.existsSync(`${file}.json`)) return;
      const t0 = Date.now();
      try {
        const src = await l.open();
        const [cx, cy] = at(l.grid, SITES[site].lat, SITES[site].lon).map(Math.round);
        const step = l.step ?? 1;
        const x = Math.max(0, cx - l.half), y = Math.max(0, cy - l.half);
        const W = Math.min(src.w, cx + l.half) - x, H = Math.min(src.h, cy + l.half) - y;
        const r = await src.read(x, y, W, H, step, l.skip);
        const d = r.data;
        let [lo, hi, ok] = [Infinity, -Infinity, 0];
        for (const v of d) if (v === v) { if (v < lo) lo = v; if (v > hi) hi = v; ok++; }
        fs.writeFileSync(`${file}.f32`, Buffer.from(d.buffer, d.byteOffset, d.byteLength));
        fs.writeFileSync(`${file}.json`, JSON.stringify({ w: r.w, h: r.h, x, y, step, grid: l.grid, fix: l.fix ?? 1 }));
        console.log(site, name, r.w, r.h, `${lo.toFixed(1)}…${hi.toFixed(1)}`, `${((100 * ok) / d.length).toFixed(0)}% full`, `${((Date.now() - t0) / 1000).toFixed(0)} s`);
      } catch (e) {
        console.log(site, name, 'FAILED', e.message);
      }
    }));
  }));
}
