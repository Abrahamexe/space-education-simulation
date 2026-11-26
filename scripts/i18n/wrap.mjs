// Wraps every Turkish literal that has an English entry in en.json:
//   'metin'  -> tx('metin')        `a ${x} b` -> tx`a ${x} b`
// and adds `import { tx } from '<…>/i18n/core.ts'` where needed.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { scan, sourceFiles } from './extract.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n/en.json'), 'utf8'));

function declaresTx(sf) {
  let found = false;
  const visit = (n) => {
    if (found) return;
    if ((ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isFunctionDeclaration(n) || ts.isBindingElement(n)) && n.name && ts.isIdentifier(n.name) && n.name.text === 'tx') found = true;
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

let files = 0; let wrapped = 0;
for (const f of sourceFiles()) {
  const { sf, text, found } = scan(f, new Set(Object.keys(en)));
  const todo = found.filter((c) => c.key in en);
  if (!todo.length) continue;
  if (declaresTx(sf)) { console.log(`SKIP ${f}: declares its own tx`); continue; }
  // All edits as [start, end, replacement], applied back to front so positions stay valid.
  // Insertions only, so literals nested inside a wrapped template stay intact.
  const edits = todo.flatMap((c) => {
    const s = c.node.getStart(); const e = c.node.getEnd();
    return ts.isStringLiteral(c.node) ? [[s, s, 'tx('], [e, e, ')']] : [[s, s, 'tx']];
  });
  const hasImport = /import\s*\{[^}]*\btx\b[^}]*\}\s*from\s*'[^']*\/core(\.ts)?'/.test(text);
  if (!hasImport) {
    let rel = path.relative(path.dirname(f), path.join(ROOT, 'src/i18n/core.ts')).replaceAll('\\', '/');
    if (!rel.startsWith('.')) rel = './' + rel;
    // After the last top-level import (or at the top).
    const imports = sf.statements.filter((st) => ts.isImportDeclaration(st));
    const at = imports.length ? imports[imports.length - 1].getEnd() : 0;
    const line = `import { tx } from '${rel}';`;
    edits.push([at, at, at ? '\n' + line : line + '\n']);
  }
  let out = text;
  for (const [s, e, rep] of edits.sort((a, b) => b[0] - a[0] || b[1] - a[1])) out = out.slice(0, s) + rep + out.slice(e);
  fs.writeFileSync(f, out);
  files++; wrapped += todo.length;
}
console.log(`wrapped ${wrapped} literals in ${files} files`);
