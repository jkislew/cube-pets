// Hands the Cube Pets entry in: copy the playable game (game/, plain static files a desktop browser
// loads offline) and the screenshots beside them into the output directory, then write the dossier
// the judge reads, using the vendored make.fun helper. Node 22+, standard library only.
//
//   node serve.ts                                   play it on http://localhost:8080
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader's container MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

/** This repository's root (main.ts sits at it). */
const here = fileURLToPath(new URL('.', import.meta.url));
/** Where the entry is assembled: the grader's /output, or MAKEFUN_OUTPUT_DIR for a local run. */
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

// game/index.html is required: a game is a directory of static files with its page at the root.
if (!existsSync(join(gameDir, 'index.html'))) {
  throw new Error('main: game/index.html is missing: the entry has no playable page');
}
if (!existsSync(shotsDir)) {
  throw new Error('main: screenshots/ is missing: the entry needs 3 or 4 renders of the game');
}

// The copies are rebuilt from scratch so a stale file from an earlier run cannot ride along.
for (const name of ['game', 'screenshots'] as const) {
  rmSync(join(outDir, name), { recursive: true, force: true });
}
mkdirSync(outDir, { recursive: true });
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json). Only text_max_bytes shapes the dossier's bytes; the
// rest make this program refuse exactly what the scorer would refuse: more than 4 screenshots or one
// over 256 KiB, more than 993 files in game/ or 48 MiB of them, or a game path over 1000 bytes.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log(`main: wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
