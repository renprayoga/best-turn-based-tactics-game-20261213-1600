// Lanternfall Tactics — entry hand-in program (Node 22).
// Copies game/ and screenshots/ next to this file into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere)
// and writes dossier.json with the kit's buildDossier, unchanged.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
};

for (const part of ['game', 'screenshots']) {
  const src = join(here, part);
  if (!existsSync(src)) throw new Error('missing ' + part + '/ next to main.ts');
  const dst = join(out, part);
  rmSync(dst, { recursive: true, force: true });
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true });
}

writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('Lanternfall Tactics handed in: game/, screenshots/, dossier.json -> ' + out);
