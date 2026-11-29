// Hand in Cube Pets: copy the static game and its JPEG screenshots beside the
// program into the output directory and write the dossier the judge reads.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Inside the grader the output directory is /output. Play it locally with
// `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(out, 'game');
const shotsDir = join(out, 'screenshots');

mkdirSync(out, { recursive: true });

// Start clean so a renamed module never survives in the hand-in.
for (const dir of [gameDir, shotsDir]) {
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
}
mkdirSync(gameDir, { recursive: true });
mkdirSync(shotsDir, { recursive: true });

cpSync(join(here, 'game'), gameDir, { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), shotsDir, { recursive: true });
}

writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

console.log(`Cube Pets is in ${out} (dossier.json written).`);
