// Lists user-facing Turkish string literals in src/ that are not yet wrapped in tx().
// Output: scripts/i18n/out/candidates.tsv  (id, conf, file:line, key)
//   conf A = contains Turkish letters, B = looks like prose without them (needs a look).
// The key is the literal's text with ${…} spans replaced by {0}, {1}, … — the
// same key t() and the t`…` tag compute at run time.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(import.meta.dirname, 'out');

export const TR_CHARS = /[çğıöşüÇĞİÖŞÜâÂîÎ]/;
const TR_WORDS = /\b(ve|bir|bu|ile|için|olan|gibi|daha|veya|ama|çok|her|kadar|sonra|önce|yok|var|ne|saat|dakika|hedef|kara|delik|yeni|eski|kapat|ara|geri|ileri|hata|tamam|sn|dk|yıl|gün|ay|kez|kat|Ara|Kapat|Geri|Yeni|Hedef|Kara|Galaksi\w*|Bulutsu\w*|Yerel|Grup|Evren\w*|Samanyolu|Uydu\w*|Gezegen\w*|Kuasar\w*|Pulsar\w*|Zaman|Kanıt\w*|Film|Laboratuvar|Katman\w*|Etiket\w*|Bilgi|Ayar\w*|Sinematik|Bilimsel|Gerçek|Ölçek)\b/;

const walk = (d, out = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (p.endsWith('.ts') && !p.endsWith('.d.ts')) out.push(p);
  }
  return out;
};

/** Key for a literal node, as t() / the t tag will see it at run time. */
export function keyOf(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  let k = node.head.text;
  node.templateSpans.forEach((s, i) => { k += `{${i}}` + s.literal.text; });
  return k;
}

const isWrapped = (node) => {
  const p = node.parent;
  if (ts.isTaggedTemplateExpression(p) && ts.isIdentifier(p.tag) && p.tag.text === 'tx') return true;
  if (ts.isCallExpression(p) && ts.isIdentifier(p.expression) && p.expression.text === 'tx') return true;
  return false;
};

/** Literal positions that are code, not text. */
function isCodePosition(node) {
  const p = node.parent;
  if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p)) return true;
  if (ts.isPropertyAssignment(p) && p.name === node) return true;
  if (ts.isElementAccessExpression(p) && p.argumentExpression === node) return true;
  if (ts.isEnumMember(p)) return true;
  if (ts.isCallExpression(p)) {
    const callee = p.expression.getText();
    if (/(querySelector|querySelectorAll|closest|matches|getElementById|addEventListener|removeEventListener|setAttribute|getAttribute|removeAttribute|hasAttribute|toggleAttribute|classList\.\w+|createElement|setProperty|getPropertyValue|postMessage|fetch|import|require|getItem|setItem|removeItem|Symbol|toLocale\w+|Intl\.\w+|RegExp)$/.test(callee)
      && p.arguments[0] === node) return true;
  }
  return false;
}

export function scan(file, known = null) {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) {
      if (!isWrapped(node) && !isCodePosition(node)) {
        const key = keyOf(node);
        const prose = key.replace(/\{\d+\}/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&\w+;/g, ' ');
        let conf = '';
        if (TR_CHARS.test(prose)) conf = 'A';
        else if (/[A-Za-z]{2,}/.test(prose) && TR_WORDS.test(prose) && !/[=;{}]|=>/.test(prose)) conf = 'B';
        if (!conf && known?.has(key)) conf = 'K';
        if (conf && !NOT_TEXT.has(key)) found.push({ node, key, conf, line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
      }
      if (ts.isTemplateExpression(node)) node.templateSpans.forEach((s) => visit(s.expression));
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return { sf, text, found };
}

/** Literals that are values of a union type, not display text. */
export const NOT_TEXT = new Set(['gözlem', 'simülasyon', 'hedef']);

export const sourceFiles = () => walk(SRC).filter((f) => !/\/i18n\/(core|index)\.ts$/.test(f.replaceAll('\\', '/')));

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  fs.mkdirSync(OUT, { recursive: true });
  const rows = [];
  for (const f of sourceFiles()) {
    for (const c of scan(f).found) rows.push([c.conf, `${path.relative(ROOT, f).replaceAll('\\', '/')}:${c.line}`, c.key]);
  }
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\r?\n/g, '\\n');
  fs.writeFileSync(path.join(OUT, 'candidates.tsv'), rows.map((r, i) => [i, ...r.slice(0, 2), esc(r[2])].join('\t')).join('\n') + '\n');
  const a = rows.filter((r) => r[0] === 'A').length;
  console.log(`${rows.length} candidates (${a} A, ${rows.length - a} B) -> scripts/i18n/out/candidates.tsv`);
}

/** JSON data with display text: [file, which strings]. All strings of content files; elsewhere names and Turkish text. */
export const JSON_SOURCES = [
  ['src/i18n/content.tr.json', 'all'],
  ['src/data/planets.json', 'names'],
  ['src/data/dwarf-planets.json', 'names'],
  ['src/data/comets.json', 'names'],
  ['src/data/sun.json', 'names'],
  ['src/data/moons.json', 'names'],
  ['src/data/generated/lgevidence.json', 'turkish'],
  ['src/data/generated/localgroup.json', 'names'],
  ['src/data/generated/universe.json', 'turkish'],
];

export function jsonStrings() {
  const out = [];
  for (const [rel, mode] of JSON_SOURCES) {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    const seen = new Set();
    const visit = (v, field) => {
      if (typeof v === 'string') {
        const take = mode === 'all' ? field !== '_note' && /[A-Za-zÇĞİÖŞÜçğıöşü]{2,}/.test(v)
          : TR_CHARS.test(v) || (mode === 'names' && field === 'name');
        if (take && !seen.has(v)) { seen.add(v); out.push([rel, v]); }
      } else if (Array.isArray(v)) v.forEach((x) => visit(x, field));
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!k.startsWith('_') || k === '_note') visit(x, k);
    };
    visit(data, '');
  }
  return out;
}
