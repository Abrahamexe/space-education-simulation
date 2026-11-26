// Writes the strings still missing an English entry, grouped by file, as
// scripts/i18n/out/work/<nn>.txt chunks of "hash<TAB>turkish" lines (newlines as \n).
// Translations go into scripts/i18n/out/en/*.tsv as "hash<TAB>english"; merge.mjs folds them into en.json.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { scan, sourceFiles, jsonStrings } from './extract.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(import.meta.dirname, 'out', 'work');
export const hashOf = (key) => crypto.createHash('sha1').update(key).digest('hex').slice(0, 8);
export const escTsv = (s) => s.replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\r?\n/g, '\\n');

/** Every translatable key found now: hash -> key. */
export function allKeys() {
  const keys = new Map(); const byFile = new Map();
  const add = (file, key) => {
    const h = hashOf(key);
    if (keys.has(h)) return;
    keys.set(h, key);
    if (!byFile.has(file)) byFile.set(file, []);
    byFile.get(file).push(h);
  };
  for (const f of sourceFiles()) for (const c of scan(f).found) add(path.relative(ROOT, f).replaceAll('\\', '/'), c.key);
  for (const [file, key] of jsonStrings()) add(file, key);
  return { keys, byFile };
}

if (path.resolve(process.argv[1] ?? '') === path.resolve(import.meta.filename)) {
  const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n/en.json'), 'utf8'));
  const { keys, byFile } = allKeys();
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const limit = Number(process.argv[2] ?? 14000);
  let chunk = ''; let n = 0; let todo = 0;
  const flush = () => { if (chunk) fs.writeFileSync(path.join(OUT, `${String(n++).padStart(2, '0')}.txt`), chunk); chunk = ''; };
  for (const [file, hs] of byFile) {
    const lines = hs.filter((h) => !(keys.get(h) in en)).map((h) => `${h}\t${escTsv(keys.get(h))}`);
    if (!lines.length) continue;
    todo += lines.length;
    const block = `# ${file}\n${lines.join('\n')}\n`;
    if (chunk.length + block.length > limit) flush();
    chunk += block;
  }
  flush();
  console.log(`${todo} strings to translate in ${n} chunks -> scripts/i18n/out/work/`);
}
