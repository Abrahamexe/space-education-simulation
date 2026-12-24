// Dwarf galaxies found since McConnachie 2012, and today's distances and shapes of the others:
// the Local Volume Database (Pace 2025, OJAp 8; github.com/apace7/local_volume_database, CC0).
// Adds to src/data/generated/{universe,dwarfs,science}.json. Members with a photograph keep their
// place (their pictures are scaled to it). Left out: objects not yet confirmed to be real.
// Run after build-universe, build-dwarfs and build-science: node scripts/build-lvdb.mjs

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SRC = 'assets-src/localgroup/lvdb';
const GEN = 'src/data/generated';
const RELEASE = 'v1.1.3';
const FILES = ['dwarf_mw', 'dwarf_m31', 'dwarf_local_field'];
mkdirSync(SRC, { recursive: true });
for (const f of FILES) {
  if (existsSync(`${SRC}/${f}.csv`)) continue;
  const r = await fetch(`https://raw.githubusercontent.com/apace7/local_volume_database/${RELEASE}/data/${f}.csv`);
  if (!r.ok) throw new Error(`${r.status} ${f}`);
  writeFileSync(`${SRC}/${f}.csv`, await r.text());
}

/** A CSV line's cells (quoted ones may hold commas). */
const cells = (l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2]).trim());
const rows = FILES.flatMap((f) => {
  const [head, ...rest] = readFileSync(`${SRC}/${f}.csv`, 'utf8').split(/\r?\n/).filter(Boolean);
  const h = cells(head);
  return rest.map((l) => Object.fromEntries(cells(l).map((c, i) => [h[i], c])));
});
const num = (s) => (s?.trim() && Number.isFinite(Number(s)) ? Number(s) : null);
const read = (f) => JSON.parse(readFileSync(`${GEN}/${f}.json`, 'utf8'));
const universe = read('universe');
const dwarfs = read('dwarfs');
const photos = new Set(read('localgroup').galaxies.map((g) => g.name));
const science = read('science');

/** The same galaxy under its name here. */
const ALIAS = { LMC: 'Büyük Macellan Bulutu', SMC: 'Küçük Macellan Bulutu', Sagittarius: 'Sagittarius dSph' };
const RAD = Math.PI / 180;
const apart = (a, b) =>
  Math.acos(Math.min(1, Math.sin(a.dec * RAD) * Math.sin(b.dec * RAD) + Math.cos(a.dec * RAD) * Math.cos(b.dec * RAD) * Math.cos((a.ra - b.ra) * RAD))) / RAD;
const sig = (x, n = 4) => Number(x.toPrecision(n));
/** "Vivas2022ApJ...926...78V" → name and address. */
const paper = (ref) => {
  const m = /^(.+?)(\d{4}\S{15})$/.exec(ref ?? '');
  return m ? { label: `${m[1].replace(/([a-z])([A-Z])/g, '$1-$2')}+ ${m[2].slice(0, 4)}`, url: `https://ui.adsabs.harvard.edu/abs/${encodeURIComponent(m[2])}` } : null;
};

let added = 0;
let moved = 0;
const skipped = [];
for (const r of rows) {
  const at = { ra: num(r.ra), dec: num(r.dec) };
  const kpc = num(r.distance);
  const mv = num(r.M_V);
  const rh = num(r.rhalf_physical);
  if (r.confirmed_real !== '1' || !kpc || mv === null) {
    skipped.push(r.name);
    continue;
  }
  let g = universe.localGroup.find((x) => x.name === (ALIAS[r.name] ?? r.name)) ?? universe.localGroup.find((x) => apart(x, at) < 0.12);
  if (g && photos.has(g.name)) continue;
  if (!g) {
    // Without a size there is nothing to draw it by.
    if (!rh) {
      skipped.push(r.name);
      continue;
    }
    const type = num(r.mass_HI) !== null ? 'dIrr' : 'dSph';
    g = { name: r.name, group: ['mw', 'lmc'].includes(r.host) ? 'MW' : ['m_031', 'm_033'].includes(r.host) ? 'M31' : 'Rest', type, ...at, vmag: mv };
    universe.localGroup.push(g);
    added++;
  } else moved++;
  if (r.host === 'lmc') g.host = 'LMC';
  if (r.host === 'm_033') g.host = 'M33';
  // Faint and small: a star cluster is not ruled out.
  if (r.confirmed_galaxy === '0') g.maybe = true;
  g.dMpc = +(kpc / 1000).toFixed(5);
  g.vmag = mv;
  const was = dwarfs.find((d) => d.name === g.name);
  if (rh) {
    const shape = {
      name: g.name,
      type: g.type,
      mv,
      rhPc: Math.round(rh * 10) / 10,
      ell: num(r.ellipticity) ?? was?.ell ?? null,
      pa: num(r.position_angle) ?? was?.pa ?? null,
      feh: num(r.metallicity) ?? was?.feh ?? null,
      ...(was?.id ? { id: was.id } : {}),
    };
    if (was) Object.assign(was, shape);
    else dwarfs.push(shape);
  }
  const p = paper(r.ref_distance);
  if (p) {
    const key = `lv-${r.ref_distance}`;
    science.refs[key] = p;
    const o = (science.objects[`lg-${g.name}`] ??= {});
    // Some rows give the error of the distance modulus only.
    const err = (e, dm) => (num(e) || (num(dm) ?? 0) * 0.4605 * kpc);
    const lo = err(r.distance_em, r.distance_modulus_em);
    const hi = err(r.distance_ep, r.distance_modulus_ep);
    o.dist = [sig(kpc * 1000), lo ? sig(lo * 1000, 2) : 0, hi ? sig(hi * 1000, 2) : 0, key, 'mean'];
    const v = num(r.vlos_systemic);
    const pv = paper(r.ref_vlos);
    if (v !== null && pv) {
      science.refs[`lv-${r.ref_vlos}`] = pv;
      o.rv = [v, num(r.vlos_systemic_em) ?? 0, `lv-${r.ref_vlos}`];
    }
  }
}

writeFileSync(`${GEN}/universe.json`, JSON.stringify(universe));
writeFileSync(`${GEN}/dwarfs.json`, `[\n${dwarfs.map((o) => `  ${JSON.stringify(o)}`).join(',\n')}\n]\n`);
writeFileSync(`${GEN}/science.json`, `${JSON.stringify(science, null, 0).replace(/("(?:lg-[^"]*)":\{"dist")/g, '\n$1')}\n`);
console.log('added', added, 'updated', moved, 'Local Group now', universe.localGroup.length, '· left out', skipped.join(', '));
