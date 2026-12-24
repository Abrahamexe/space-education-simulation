// The measured light curves of the lesson "Uzaklık merdiveni" (src/ui/lessons/ladder.ts).
//
//   cepheid    delta Cephei: Hipparcos epoch photometry, HIP 110991 (ESA 1997). [day, Hp]
//   m31v1      Hubble's Cepheid in M31, plates of 1909–1927, folded with 31.394 d: Hubble 1929, digitised by
//              Templeton et al. 2011 (arXiv 1111.0262), read back from the points of their figure 5. [phase, mag]
//   sn2011fe   V light curve of the supernova in M101: Richmond & Smith 2012 (arXiv 1203.4013), tables 2 and 4.
//              [days from the V maximum, V]
//
// Run: node scripts/build-ladder.mjs   (assets-src/science/ladder-*: the ESA page and the arXiv sources)

import { readFileSync, writeFileSync } from 'node:fs';

const read = (f) => readFileSync(`assets-src/science/ladder-${f}`, 'latin1');
const round = (v, n) => Number(v.toFixed(n));

// Flag values above 2 mark disturbed transits (Hipparcos Catalogue vol. 1, section 2.5).
const cepheid = [...read('hip110991.html').matchAll(/^\s*(\d{4}\.\d{5})\|\s*([\d.]+)\|[\d. ]+\|\s*(\d+)/gm)].filter((m) => Number(m[3]) <= 2).map((m) => [round(Number(m[1]), 3), round(Number(m[2]), 3)]);

const plot = [...read('m31v1.eps').matchAll(/^(\d+) (\d+) CircleF$/gm)].map((m) => [(m[1] - 966) / (4006 - 966), 19 - (m[2] - 999) / ((999 - 558) / 0.4)]);
const m31v1 = plot.filter(([phase]) => phase < 1).map(([p, m]) => [round(p, 3), round(m, 2)]);

const MAX = 817.0;
const tables = read('sn2011fe.tex').split('\\startdata').slice(1);
const rows = (t) => [...t.split('\\enddata')[0].matchAll(/^\s*(\d{3}\.\d+)\s*&([^&]*)&([^&]*)&/gm)].map((m) => [round(Number(m[1]) - MAX, 2), Number(m[3].match(/([\d.]+) *\\pm/)?.[1])]);
const sn2011fe = tables.flatMap(rows).filter((r) => r[1] > 5).sort((a, b) => a[0] - b[0]);

console.log(cepheid.length, m31v1.length, sn2011fe.length, Math.min(...sn2011fe.map((r) => r[1])), m31v1.slice(0, 3));
writeFileSync('src/data/generated/ladder.json', JSON.stringify({ cepheid, m31v1, sn2011fe }));
