#!/usr/bin/env node
// Canopy: the climate of the endless river (js/grow/climate.js): where it is cold and where never, that nothing jumps, and that the land below the snow is the land it was.
//   node tools/test-climate.mjs [--write]        a few seconds. write: save today's Country.mood at 200 places below the snow (tools/test-climate.json), to compare with from then on: only before a change that is meant to leave them alone
import fs from 'node:fs';
import { YEAR, CLIMB, THAW, FIRS, RIDGE, band, cold, iced, firs, snowline } from '../js/grow/climate.js';
import { Country, L, LEG, STAGE } from '../js/grow/country.js';
const FILE = new URL('./test-climate.json', import.meta.url), SEEDS = [7, 11, 3], Z = Array.from({ length: 200 }, (_, i) => -(i + 0.37) * 79.2) /* 200 of them reach the snow line */, moods = () => Object.fromEntries(SEEDS.map(s => { const C = new Country(s); return [s, Z.map(z => C.mood(z))]; }));
if (process.argv.includes('--write')) { fs.writeFileSync(FILE, JSON.stringify({ z: Z, seeds: moods() })); console.log('written: ' + FILE.pathname); process.exit(0); }
let bad = 0; const ok = (what, good, more = '') => { if (!good) bad++; console.log(`${good ? '  ok ' : 'FAIL '} ${what}${more !== '' ? '  ' + more : ''}`); }, FAR = 3 * YEAR;

{ let warm = 0, run = 0; for (let s = -100; s <= CLIMB[0]; s += 7) warm = Math.max(warm, cold(s)); for (let s = 0; s < FAR; s += 7) run = Math.max(run, cold(s, true), firs(s, true), iced(s, true) ? 1 : 0); ok('no cold below the snow line, and none at all in the run before the storm', warm === 0 && run === 0 && snowline(20000, true) > 5000, `${warm}, ${run}`);
  const camps = [1, 2, 3, 4, 5, 6].map(n => (n * LEG * STAGE + 0.5) * L), c = camps.map(s => cold(s)); ok('the first camp is jungle, the second and third are full winter, and so a year on', c[0] === 0 && c[1] === 1 && c[2] === 1 && c[3] === 0 && c[4] === 1 && c[5] === 1, c.join(' '));
  ok('firs before the snow, white ridges before the firs', firs(FIRS) === 0 && firs(FIRS + 300) > 0 && firs(CLIMB[0]) > 0.4 && cold(CLIMB[0]) === 0 && snowline(RIDGE) === 520 && snowline(FIRS) < 150 && snowline(CLIMB[0]) === 0 && firs(CLIMB[1]) === 1, `firs at the snow line ${firs(CLIMB[0]).toFixed(2)}, ridges white above ${snowline(FIRS).toFixed(0)} m where the firs begin`);
  ok('ice is where it is more cold than not', [16000, 16559, 16561, 17000, 27000, 27119, 27121, 27500].map(s => iced(s)).join() === 'false,false,true,true,true,true,false,false' && iced(CLIMB[1]) && !iced(THAW[1]));
  let dc = 0, df = 0, dl = 0, year = 0; for (let s = 0; s < FAR; s += 1) { dc = Math.max(dc, Math.abs(cold(s + 1) - cold(s))); df = Math.max(df, Math.abs(firs(s + 1) - firs(s))); dl = Math.max(dl, Math.abs(snowline(s + 1) - snowline(s))); if (s > RIDGE) year = Math.max(year, Math.abs(cold(s + YEAR) - cold(s)), Math.abs(firs(s + YEAR) - firs(s)), Math.abs(snowline(s + YEAR) - snowline(s)) / 520); }
  ok('nothing jumps: cold and firs change by less than 0.01 a metre, the ridges\' snow by less than 1 m', dc < 0.01 && df < 0.01 && dl < 1, `${dc.toFixed(4)}, ${df.toFixed(4)}, ${dl.toFixed(2)} m`); ok('a year on it is the same again', year < 1e-9, year);
  let off = 0, turns = 0; for (let s = 1; s < FAR; s += 1) { const a = band(s - 1e-6), b = band(s + 1e-6); if (a[0] === b[0]) continue; turns++; off = Math.max(off, ...[cold, firs, s => snowline(s) / 520].map(f => Math.abs(f(s - 1e-6) - f(s + 1e-6)))); if (!(s > a[3] && s < b[0])) off = 9; } ok('where one band of snow hands over to the next, both say the same', turns === 2 && off < 1e-6, `${turns} turns, off by ${off}`);
  const b = band(CLIMB[0]); ok('the band is the one the constants name', b.join() === [...CLIMB, ...THAW].join() && band(0).join() === b.join() && band(CLIMB[0] + YEAR).join() === b.map(v => v + YEAR).join()); }

{ const C = new Country(7), R = new Country(5, { run: true }); let off = 0, r = 0; for (let s = 0; s < FAR; s += 97) { off = Math.max(off, Math.abs(C.cold(-s) - cold(s)), Math.abs(C.firs(-s) - firs(s))); r = Math.max(r, R.cold(-s), R.firs(-s)); }
  ok('the country says what the climate says, and the storm\'s country is never cold', off === 0 && r === 0); 
  // (pieces 48 to 61 of river 7 are its first temple: there buildings must stand, each in the piece its middle is in, and where one stands something is built; in the first pieces nothing is, and the storm's river has gates of stone but no buildings)
  const S = []; for (let k = 48; k <= 61; k++) for (const s of C.sites(k)) S.push([k, s]); let none = 0; for (let k = 0; k < 12; k++) none += C.sites(k).length + R.sites(k + 48).length + (C.built(C.mid(-(k + 0.5) * L), -(k + 0.5) * L) ? 1 : 0);
  ok('sites and what is built: buildings stand in the first temple, and nothing in the first pieces or before the storm', S.length >= 1 && S.every(([k, s]) => s.k === k && s.kind === 'temple' && s.hx > 0 && s.hz > 0 && C.built(s.x, s.z)) && none === 0, `${S.map(([k, s]) => `${s.what} in piece ${k}`).join(', ') || 'none'}; ${none} where none belongs`); }

// the land below the snow: every number the mood had when the file was written. Where a temple or the works stand now it is another place, and meant to be
if (!fs.existsSync(FILE)) ok('the moods of before are there to compare with (tools/test-climate.json, --write)', false); else {
  const was = JSON.parse(fs.readFileSync(FILE)), now = moods(), diff = []; let n = 0, built = 0;
  for (const s of SEEDS) was.seeds[s].forEach((A, i) => { const B = now[s][i], name = B.place?.name; if (name === 'temple' || name === 'works') { built++; return; } n++; for (const w in A) { const a = A[w], b = B[w]; if (w === 'place' ? JSON.stringify(a) !== JSON.stringify(b) : a !== b) { diff.push(`seed ${s} at ${(-was.z[i]).toFixed(0)} m: ${w} ${JSON.stringify(a)} > ${JSON.stringify(b)}`); break; } } });
  ok('below the snow line the land is as it was', was.z.join() === Z.join() && !diff.length && built < n / 3, diff.length ? `${diff.length} differ, the first: ${diff.slice(0, 3).join('; ')}` : `${n} places on three rivers, ${built} more are temples now`);
}
console.log(bad ? `\n${bad} FAILED` : '\nall good'); process.exit(bad ? 1 : 0);
