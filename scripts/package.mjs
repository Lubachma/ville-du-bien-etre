import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { strayAddresses } from './page-guard.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Only generated, public runtime files belong in the deployable directory.
const output = path.join(root, 'dist');
await rm(output, { recursive: true, force: true });
await mkdir(output);
const keep = src => { const base = path.basename(src); return !base.startsWith('.') || base === '.nojekyll'; };
for (const name of ['index.html', 'app.js', 'sw.js', 'styles.css', 'styles-activities.css', 'styles-features.css', 'manifest.webmanifest', '.nojekyll', 'icons', 'fonts', 'apercu']) {
  await cp(path.join(root, name), path.join(output, name), { recursive: true, filter: keep });
}
const html = await readFile(path.join(output, 'index.html'), 'utf8');
const stray = strayAddresses(html);
if (stray.length) throw new Error('Unexpected absolute network dependency in index.html: ' + stray.join(', '));
console.log('GitHub Pages artifact prepared in dist/ (relative paths; no server required).');
