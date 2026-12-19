/**
 * The icon font, cut down to the icons this app uses.
 *
 * Google's full Material Symbols file is 5.4 MB, and until it arrives every
 * icon shows as a word ("shopping_cart"). Asking for named icons only makes it
 * about 130 KB. This writes those names into the link in index.html.
 *
 *   npm run icons:build   after using an icon the app did not have before
 *   npm run icons:check   fails if an icon in the code is not in the link (CI)
 *
 * An icon is any official icon name that stands alone in the source as a quoted
 * string or an element's text. That also picks up ordinary words that happen to
 * be icon names ("home"), which costs a few bytes and can never miss one.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML = path.join(ROOT, 'index.html');
const OFFICIAL = 'https://raw.githubusercontent.com/google/material-design-icons/master/variablefont/MaterialSymbolsRounded%5BFILL%2CGRAD%2Copsz%2Cwght%5D.codepoints';
// Sized and filled like before; one weight, because the app draws only one.
const FONT = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,400,0..1,0&icon_names=';
const SKIP = new Set(['node_modules', 'dist', 'docs', 'e2e', 's-back', 'public', 'scripts']);

const sources = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (SKIP.has(e.name) || e.name.startsWith('.')) return [];
    const file = path.join(dir, e.name);
    return e.isDirectory() ? sources(file) : /\.(tsx?|jsx?)$/.test(e.name) ? [file] : [];
});

const res = await fetch(OFFICIAL);
if (!res.ok) throw new Error(`Could not read the official icon list (${res.status})`);
const official = new Set((await res.text()).trim().split('\n').map(line => line.split(' ')[0]));

// The server names some icons too; include them when it is checked out alongside.
const backend = path.join(ROOT, '..', 's-back', 'src');
const used = new Set();
for (const file of [...sources(ROOT), ...(fs.existsSync(backend) ? sources(backend) : [])]) {
    for (const [, name] of fs.readFileSync(file, 'utf8').matchAll(/(?<=['"`>]\s*)([a-z0-9_]+)(?=\s*['"`<])/g)) {
        if (official.has(name)) used.add(name);
    }
}

const html = fs.readFileSync(HTML, 'utf8');
const link = /https:\/\/fonts\.googleapis\.com\/css2\?family=Material\+Symbols\+Rounded[^"]*/;
const listed = new Set((html.match(link)?.[0].match(/icon_names=([^&]*)/)?.[1] || '').split(','));
const missing = [...used].filter(name => !listed.has(name)).sort();

if (process.argv.includes('--check')) {
    if (missing.length) {
        console.error(`Not in the icon font: ${missing.join(', ')}\nRun npm run icons:build and commit index.html.`);
        process.exit(1);
    }
    console.log(`All ${used.size} icons are in the font.`);
} else {
    fs.writeFileSync(HTML, html.replace(link, `${FONT}${[...used].sort().join(',')}&display=block`));
    console.log(`${used.size} icons written to index.html.`);
}
