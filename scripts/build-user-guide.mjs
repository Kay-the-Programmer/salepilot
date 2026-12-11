#!/usr/bin/env node
/**
 * Compile the user guide into the three apps.
 *
 * The words are written once in `docs/user-guide/`; this turns them into a
 * TypeScript module for the web app, a Dart file for each of the two Flutter
 * apps, and one readable markdown file for anyone answering support.
 *
 * The Flutter apps are siblings of this repo on disk and have their own git
 * histories, so the generated Dart is committed there. Each file says at the
 * top where it came from, and this script is idempotent: nothing is written
 * unless the content actually changed, so running it never produces noise in a
 * diff.
 *
 *   node scripts/build-user-guide.mjs            # write the files
 *   node scripts/build-user-guide.mjs --check    # fail if they are out of date
 *
 * `--check` is what a hook or CI should run: it means "somebody edited the
 * guide and forgot to rebuild".
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { APPS, APP_LABELS, SECTIONS, guideFor, validate } from '../docs/user-guide/index.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(here, '..');
const projects = resolve(webRoot, '..');

const check = process.argv.includes('--check');

const BANNER_SOURCE = 'salepilot/docs/user-guide/ (run `npm run guide:build`)';

/* --------------------------------------------------------------- the targets */

const targets = {
    web: join(webRoot, 'components', 'help-app', 'guideContent.generated.ts'),
    desktop: join(projects, 'salepilot-desktop', 'lib', 'features', 'help', 'guide_content.g.dart'),
    android: join(projects, 'salepilot_mobile_v2', 'lib', 'features', 'help', 'guide_content.g.dart'),
    markdown: join(webRoot, 'docs', 'USER_GUIDE.md'),
};

/** The repo each target lives in, so we can tell "not checked out" from "stale". */
const roots = {
    web: webRoot,
    desktop: join(projects, 'salepilot-desktop'),
    android: join(projects, 'salepilot_mobile_v2'),
    markdown: webRoot,
};

/* ------------------------------------------------------------------ emitters */

/** A Dart single-quoted string. `$` has to go, or Dart reads it as interpolation. */
const dartString = (value) => {
    const body = String(value)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\$/g, '\\$')
        .replace(/\r/g, '')
        .replace(/\n/g, '\\n');
    return `'${body}'`;
};

const dartList = (values) => `<String>[${values.map(dartString).join(', ')}]`;

const emitTypeScript = (sections) => {
    const lines = [
        '/**',
        ' * GENERATED FILE — do not edit.',
        ` * Source: ${BANNER_SOURCE}`,
        ' *',
        ' * The user guide as the web app sees it: every article tagged for `web`,',
        ' * with per-app paragraphs already resolved.',
        ' */',
        '',
        "export type GuideBlockType = 'p' | 'steps' | 'bullets' | 'note' | 'tip' | 'warn';",
        '',
        'export interface GuideBlock {',
        '    type: GuideBlockType;',
        '    /** Set for p / note / tip / warn. May contain `**bold**`. */',
        '    text?: string;',
        '    /** Set for steps / bullets. Each item may contain `**bold**`. */',
            '    items?: string[];',
        '}',
        '',
        'export interface GuideArticle {',
        '    id: string;',
        '    title: string;',
        '    summary: string;',
        '    keywords: string[];',
        '    blocks: GuideBlock[];',
        '}',
        '',
        'export interface GuideSection {',
        '    id: string;',
        '    title: string;',
        '    /** Semantic icon key; each app maps it to its own icon set. */',
        '    icon: string;',
        '    summary: string;',
        '    articles: GuideArticle[];',
        '}',
        '',
        `export const GUIDE_SECTIONS: GuideSection[] = ${JSON.stringify(sections, null, 4)};`,
        '',
        'export default GUIDE_SECTIONS;',
        '',
    ];
    return lines.join('\n');
};

const emitDart = (sections, app) => {
    const out = [];
    out.push('// GENERATED FILE — do not edit.');
    out.push(`// Source: ${BANNER_SOURCE}`);
    out.push('//');
    out.push(`// The user guide as ${APP_LABELS[app]} sees it. Articles that do not apply`);
    out.push('// to this app are not here at all, so nothing in it can tell a reader to');
    out.push('// tap something this app does not have.');
    out.push('');
    out.push('/// One paragraph, list, numbered procedure or callout.');
    out.push('///');
    out.push("/// [type] is one of 'p', 'steps', 'bullets', 'note', 'tip', 'warn'. Text may");
    out.push('/// contain `**bold**`, which the guide screen renders.');
    out.push('class GuideBlock {');
    out.push('  const GuideBlock(this.type, {this.text, this.items = const <String>[]});');
    out.push('');
    out.push('  final String type;');
    out.push('  final String? text;');
    out.push('  final List<String> items;');
    out.push('}');
    out.push('');
    out.push('/// One answer to one question.');
    out.push('class GuideArticle {');
    out.push('  const GuideArticle({');
    out.push('    required this.id,');
    out.push('    required this.title,');
    out.push('    required this.summary,');
    out.push('    required this.keywords,');
    out.push('    required this.blocks,');
    out.push('  });');
    out.push('');
    out.push('  final String id;');
    out.push('  final String title;');
    out.push('  final String summary;');
    out.push('  final List<String> keywords;');
    out.push('  final List<GuideBlock> blocks;');
    out.push('');
    out.push('  /// Everything searchable about this article, lowercased once.');
    out.push('  String get haystack => [');
    out.push('        title,');
    out.push('        summary,');
    out.push('        keywords.join(" "),');
    out.push('        for (final b in blocks) ...[b.text ?? "", ...b.items],');
    out.push('      ].join(" ").toLowerCase();');
    out.push('}');
    out.push('');
    out.push('/// A chapter.');
    out.push('class GuideSection {');
    out.push('  const GuideSection({');
    out.push('    required this.id,');
    out.push('    required this.title,');
    out.push('    required this.icon,');
    out.push('    required this.summary,');
    out.push('    required this.articles,');
    out.push('  });');
    out.push('');
    out.push('  final String id;');
    out.push('  final String title;');
    out.push('');
    out.push('  /// Semantic icon key; the guide screen maps it to an icon.');
    out.push('  final String icon;');
    out.push('  final String summary;');
    out.push('  final List<GuideArticle> articles;');
    out.push('}');
    out.push('');
    out.push('const List<GuideSection> kGuideSections = <GuideSection>[');
    for (const section of sections) {
        out.push('  GuideSection(');
        out.push(`    id: ${dartString(section.id)},`);
        out.push(`    title: ${dartString(section.title)},`);
        out.push(`    icon: ${dartString(section.icon)},`);
        out.push(`    summary: ${dartString(section.summary)},`);
        out.push('    articles: <GuideArticle>[');
        for (const article of section.articles) {
            out.push('      GuideArticle(');
            out.push(`        id: ${dartString(article.id)},`);
            out.push(`        title: ${dartString(article.title)},`);
            out.push(`        summary: ${dartString(article.summary)},`);
            out.push(`        keywords: ${dartList(article.keywords)},`);
            out.push('        blocks: <GuideBlock>[');
            for (const block of article.blocks) {
                if (block.items) {
                    out.push(`          GuideBlock(${dartString(block.type)}, items: ${dartList(block.items)}),`);
                } else {
                    out.push(`          GuideBlock(${dartString(block.type)}, text: ${dartString(block.text)}),`);
                }
            }
            out.push('        ],');
            out.push('      ),');
        }
        out.push('    ],');
        out.push('  ),');
    }
    out.push('];');
    out.push('');
    return out.join('\n');
};

const emitMarkdown = () => {
    const out = [];
    out.push('<!-- GENERATED FILE — do not edit. -->');
    out.push(`<!-- Source: ${BANNER_SOURCE} -->`);
    out.push('');
    out.push('# SalePilot — User Guide');
    out.push('');
    out.push('Every article in the guide, with the apps each one appears in. This file is');
    out.push('for whoever is answering a support message; the apps render the same words');
    out.push('from the same source.');
    out.push('');
    for (const section of SECTIONS) {
        out.push(`## ${section.title}`);
        out.push('');
        out.push(`*${section.summary}*`);
        out.push('');
        for (const article of section.articles) {
            out.push(`### ${article.title}`);
            out.push('');
            out.push(`*${article.summary}* — ${article.apps.map(a => APP_LABELS[a]).join(', ')}`);
            out.push('');
            for (const block of article.blocks) {
                const scope = block.only ? ` *(${block.only.join(', ')} only)*` : '';
                if ('p' in block) out.push(`${block.p}${scope}`);
                else if ('steps' in block) block.steps.forEach((s, i) => out.push(`${i + 1}. ${s}${i === 0 ? scope : ''}`));
                else if ('bullets' in block) block.bullets.forEach((s, i) => out.push(`- ${s}${i === 0 ? scope : ''}`));
                else if ('note' in block) out.push(`> **Good to know.** ${block.note}${scope}`);
                else if ('tip' in block) out.push(`> **Tip.** ${block.tip}${scope}`);
                else if ('warn' in block) out.push(`> **Careful.** ${block.warn}${scope}`);
                out.push('');
            }
        }
    }
    return out.join('\n');
};

/* ---------------------------------------------------------------------- write */

/** Write only on a real change, and report what happened. */
const put = (label, path, content) => {
    // A sibling repo that is not checked out is not stale, it is simply not
    // here. CI clones one repository at a time, so without this the check
    // would fail forever on the two Flutter targets and could never be a gate.
    const root = roots[label];
    if (root && !existsSync(root)) return { label, path, state: 'absent' };
    const existing = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (existing === content) return { label, path, state: 'unchanged' };
    if (check) return { label, path, state: 'stale' };
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, 'utf8');
    return { label, path, state: existing === null ? 'created' : 'updated' };
};

const counts = validate();
const results = [
    put('web', targets.web, emitTypeScript(guideFor('web'))),
    put('desktop', targets.desktop, emitDart(guideFor('desktop'), 'desktop')),
    put('android', targets.android, emitDart(guideFor('android'), 'android')),
    put('markdown', targets.markdown, emitMarkdown()),
];

for (const app of APPS) {
    const sections = guideFor(app);
    const articles = sections.reduce((n, s) => n + s.articles.length, 0);
    console.log(`${app.padEnd(8)} ${String(sections.length).padStart(2)} sections, ${String(articles).padStart(2)} articles`);
}
console.log(`source   ${counts.sections} sections, ${counts.articles} articles`);
for (const r of results) {
    console.log(`${r.state.padEnd(9)} ${r.label.padEnd(8)} ${r.path.replace(projects, '..')}`);
}

const stale = results.filter(r => r.state === 'stale');
if (stale.length) {
    console.error('\nThe guide has been edited but not rebuilt. Run: npm run guide:build');
    process.exit(1);
}
