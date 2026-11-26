// Merpati Runway — the hand-in program (Node 22, standard library only).
// The game itself is plain static files in game/ (game/index.html plus its
// ES modules, no library, no network request), and the screenshots are real
// renders of it in screenshots/. This program's only job is to hand those
// two folders in: copy them beside this file into the output directory and
// write /output/dossier.json, the summary the judge reads, using the
// vendored make.fun library in vendor/makefun-game.ts.
//
// Run it outside the grader with MAKEFUN_OUTPUT_DIR standing in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fail fast with a clear message if the game folder is missing, instead of
// cpSync throwing a bare ENOENT halfway through the hand-in.
if (!existsSync(join(repoRoot, 'game'))) {
  throw new Error('game/ folder missing from repo root — cannot build dossier');
}

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The gate's own caps, passed through so this program refuses exactly what
// the scorer would refuse: at most 4 screenshots of 256 KiB each, game/ at
// most 993 entries and 48 MiB, and no path under game/ over 1000 bytes.
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
