// Builds the public demo site into site/ for GitHub Pages.
// Run `npm run build` first; this copies the demo and the built library side by side
// and points the demo's imports at the copies.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'site');
const lib = join(root, 'dist', 'index.js');
if (!existsSync(lib)) {
  console.error('dist/index.js is missing. Run `npm run build` first.');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'samples'), { recursive: true });

let html = readFileSync(join(root, 'demo', 'index.html'), 'utf8');
const swaps = [
  ["from '../dist/index.js'", "from './khmer-fuzzy.js'"],
  ['href="../tests/fixtures/', 'href="./samples/'],
];
for (const [from, to] of swaps) {
  if (!html.includes(from)) {
    console.error(`demo/index.html no longer contains ${from}; update scripts/build-site.mjs.`);
    process.exit(1);
  }
  html = html.split(from).join(to);
}
writeFileSync(join(out, 'index.html'), html);
cpSync(join(root, 'demo', 'words.js'), join(out, 'words.js'));
cpSync(lib, join(out, 'khmer-fuzzy.js'));
for (const f of ['sample-khmer.docx', 'sample-khmer.pdf']) {
  cpSync(join(root, 'tests', 'fixtures', f), join(out, 'samples', f));
}
writeFileSync(join(out, '.nojekyll'), '');
console.log('Built site/ (index.html, words.js, khmer-fuzzy.js, samples/)');
