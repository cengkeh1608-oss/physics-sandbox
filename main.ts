// TIMBERFALL — the hand-in program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop browser loads
// offline (game/index.html and its ES modules, no library, no network request).
// This program copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun library.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an
// entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than
// 993 files in game/ or 48 MiB of game files in all).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
  process.exit(1);
}
console.log('TIMBERFALL handed in: game/ + screenshots/ copied, dossier.json written.');

// ---- dossier refusals: every reason buildDossier would refuse, one line each ----

function dossierRefusals(dir, root, caps) {
  const found = [];
  const n = (v) => v.toLocaleString('en-US');
  const treeDir = join(dir, root);
  const listing = (path, shown) => {
    try { return readdirSync(path, { withFileTypes: true }); }
    catch { found.push(`dossier: ${shown} cannot be read`); return []; }
  };
  if (!existsSync(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory`);
  else {
    let entries = 0, total = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop();
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), `${root}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
          found.push(`dossier cap: ${root}/${path} is over ${n(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)} bytes`);
        }
        entries++;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) total += st.size;
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file`);
      }
    }
    if (entries > (caps.game_max_files ?? 993)) found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories`);
    if (total > (caps.game_max_bytes ?? 50331648)) found.push(`dossier cap: ${root}/ files come to ${n(total)} bytes`);
    const index = join(treeDir, 'index.html');
    if (!existsSync(index)) found.push(`dossier: ${root}/index.html is missing`);
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is over ${n(INDEX_HTML_MAX_BYTES)} bytes`);
  }
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory');
  else {
    const shots = listing(shotsDir, 'screenshots/').filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)})`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: bad name`);
      const path = join(shotsDir, name);
      if (lstatSync(path).size > maxShotBytes) found.push(`dossier cap: screenshots/${name} is over ${n(maxShotBytes)} bytes`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found;
}

function refusalReport(dir, root, caps, err) {
  let found = [];
  try { found = dossierRefusals(dir, root, caps); } catch { /* buildDossier's own words below */ }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
