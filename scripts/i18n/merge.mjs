// Folds scripts/i18n/out/en/*.tsv ("hash<TAB>english") into src/i18n/en.json,
// checking that every {n} placeholder survives translation.
import fs from 'node:fs';
import path from 'node:path';
import { allKeys, hashOf } from './worklist.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const EN_FILE = path.join(ROOT, 'src/i18n/en.json');
const DIR = path.join(import.meta.dirname, 'out', 'en');
const unesc = (s) => s.replace(/\\(n|t|\\)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : '\\'));
const holes = (s) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort().join();

const en = JSON.parse(fs.readFileSync(EN_FILE, 'utf8'));
const { keys } = allKeys();
// Already-wrapped literals are no longer found by the scan; their keys live in en.json.
for (const k of Object.keys(en)) if (!keys.has(hashOf(k))) keys.set(hashOf(k), k);
let added = 0; const problems = [];
for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((x) => x.endsWith('.tsv')).sort() : []) {
  for (const line of fs.readFileSync(path.join(DIR, f), 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const tab = line.indexOf('\t');
    const h = line.slice(0, tab); const english = unesc(line.slice(tab + 1));
    // "=turkish<TAB>english" names the key directly (text the extractor cannot detect).
    const key = h.startsWith('=') ? unesc(h.slice(1)) : keys.get(h);
    if (key === undefined) { if (!Object.values(en).includes(english)) problems.push(`${f}: unknown hash ${h}`); continue; }
    if (holes(key) !== holes(english)) { problems.push(`${f}: ${h} placeholders ${holes(key)} != ${holes(english)}`); continue; }
    if (en[key] !== english) { en[key] = english; added++; }
  }
}
const sorted = Object.fromEntries(Object.entries(en).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
fs.writeFileSync(EN_FILE, JSON.stringify(sorted, null, 1) + '\n');
console.log(`${added} entries added/changed; en.json has ${Object.keys(sorted).length}`);
if (problems.length) { console.log(problems.join('\n')); process.exitCode = 1; }
