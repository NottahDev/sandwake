// Rebuilds every baked asset from source. Needs a C compiler (gcc or clang); textures also need ImageMagick.
import { execSync as x } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const t = mkdtempSync(join(tmpdir(), 'sandwake-')), run = c => { console.log('>', c); x(c, { stdio: 'inherit' }); };
run(`cc -O3 -ffast-math -o "${join(t, 'sculpt')}" tools/sculpt.c -lm -lpthread`); run(`"${join(t, 'sculpt')}" "${t}"`); run(`node tools/bake-models.mjs "${t}"`);
if (process.argv.includes('--textures')) { run(`cc -O3 -ffast-math -o "${join(t, 'tex')}" tools/textures.c -lm`); run(`"${join(t, 'tex')}" "${t}"`); for (const n of ['plate', 'hide', 'bone', 'cloth', 'grain']) run(`magick "${join(t, n + '.ppm')}" -sampling-factor 4:4:4 -quality 84 assets/${n}.jpg`); }
