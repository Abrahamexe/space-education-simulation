// Lists tx()-wrapped keys (and tx`…` templates) in src/ that have no English entry in en.json,
// as "=turkish<TAB>" lines ready to fill in scripts/i18n/out/en/*.tsv. (worklist.mjs lists only
// literals not yet wrapped and JSON text; text written with tx() from the start shows up here.)
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { keyOf, sourceFiles } from './extract.mjs';
import { escTsv } from './worklist.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n/en.json'), 'utf8'));
const seen = new Set();
for (const f of sourceFiles()) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true);
  const visit = (node) => {
    let lit = null;
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'tx' && node.arguments[0]) lit = node.arguments[0];
    if (ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && node.tag.text === 'tx') lit = node.template;
    if (lit && (ts.isStringLiteral(lit) || ts.isNoSubstitutionTemplateLiteral(lit) || ts.isTemplateExpression(lit))) {
      const key = keyOf(lit);
      if (!(key in en) && !seen.has(key)) {
        seen.add(key);
        console.log(`=${escTsv(key)}\t`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}
