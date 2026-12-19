/**
 * The icon font, cut down to the icons this app uses.
 *
 * Google's full Material Symbols file is 5.4 MB, and until it arrives every
 * icon shows as a word ("shopping_cart"). Asking for named icons only makes it
 * about 130 KB. This saves that file in styles/fonts, with the list of what is
 * in it beside it.
 *
 *   npm run icons:build   after using an icon the app did not have before
 *   npm run icons:check   fails if an icon in the code is not in the font (CI)
 *
 * An icon is any official icon name that stands alone in the source as a quoted
 * string or an element's text. That also picks up ordinary words that happen to
 * be icon names ("home"), which costs a few bytes and can never miss one.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONT_FILE = path.join(ROOT, 'styles', 'fonts', 'material-symbols-rounded.woff2');
const LIST = path.join(ROOT, 'styles', 'fonts', 'material-symbols-rounded.txt');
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

const listed = new Set(fs.existsSync(LIST) ? fs.readFileSync(LIST, 'utf8').split(/\s+/) : []);
const missing = [...used].filter(name => !listed.has(name)).sort();

if (process.argv.includes('--check')) {
    if (missing.length || !fs.existsSync(FONT_FILE)) {
        console.error(`Not in the icon font: ${missing.join(', ')}\nRun npm run icons:build and commit styles/fonts.`);
        process.exit(1);
    }
    console.log(`All ${used.size} icons are in the font.`);
} else {
    const names = [...used].sort();
    // Google picks the file format by browser; only a modern one gets woff2.
    const css = await fetch(`${FONT}${names.join(',')}&display=block`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36' },
    });
    const url = (await css.text()).match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\) format\('woff2'\)/)?.[1];
    const font = url && Buffer.from(await (await fetch(url)).arrayBuffer());
    if (!font || font.subarray(0, 4).toString() !== 'wOF2') throw new Error(`Could not download the icon font (${css.status})`);
    fs.writeFileSync(FONT_FILE, font);
    fs.writeFileSync(LIST, names.join('\n') + '\n');
    console.log(`${names.length} icons, ${Math.round(font.length / 1024)} KB, written to styles/fonts.`);
}
