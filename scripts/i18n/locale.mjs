// Replaces hard-coded 'tr-TR' / 'tr' locale arguments with the active `locale`
// from src/i18n/core.ts, adding it to the file's tx import (or a new import).
import fs from 'node:fs';
import path from 'node:path';
import { sourceFiles } from './extract.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
let n = 0;
for (const f of sourceFiles()) {
  let s = fs.readFileSync(f, 'utf8');
  const before = s;
  s = s.replace(/(toLocale\w*\(|localeCompare\([^,()]+,\s*|Intl\.\w+\()'tr(-TR)?'/g, '$1locale');
  s = s.replace(/const LOCALE = 'tr-TR';/, 'const LOCALE = locale;');
  if (s === before) continue;
  const imp = /import \{ ([^}]*) \} from '([^']*i18n\/core(?:\.ts)?)';/;
  const m = s.match(imp);
  if (m) {
    if (!/\blocale\b/.test(m[1])) s = s.replace(imp, `import { ${m[1]}, locale } from '${m[2]}';`);
  } else {
    let rel = path.relative(path.dirname(f), path.join(ROOT, 'src/i18n/core.ts')).replaceAll('\\', '/');
    if (!rel.startsWith('.')) rel = './' + rel;
    const lines = s.split('\n');
    let last = -1;
    lines.forEach((l, i) => { if (/^import .* from '.*';\s*$/.test(l)) last = i; });
    lines.splice(last + 1, 0, `import { locale } from '${rel}';`);
    s = lines.join('\n');
  }
  fs.writeFileSync(f, s);
  n++;
}
console.log(`locale wired in ${n} files`);
