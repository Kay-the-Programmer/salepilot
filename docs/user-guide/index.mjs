/**
 * The SalePilot user guide — one source, three apps.
 *
 * The guide used to exist as a single thin page in the web app and nowhere at
 * all on Windows or Android, which meant the people most likely to need it
 * (someone standing at a till for the first time) had nothing to read. Writing
 * it three times would have been worse: prose drifts silently, and a guide that
 * tells you to tap a button that was renamed last month is worse than no guide.
 *
 * So the words live here once, in plain JavaScript, and `scripts/build-user-guide.mjs`
 * compiles them into:
 *
 *   - components/help-app/guideContent.generated.ts        (web app)
 *   - ../salepilot-desktop/lib/features/help/guide_content.g.dart   (Windows till)
 *   - ../salepilot_mobile_v2/lib/features/help/guide_content.g.dart (Android)
 *   - docs/USER_GUIDE.md                                   (readable by support)
 *
 * Run `npm run guide:build` after editing anything in this folder.
 *
 * ── How to write an article ──────────────────────────────────────────────────
 *
 * Every article is for a shopkeeper, not a developer. The rules the prose keeps:
 *
 *   - Say what the person wants to do, in their words ("Give a discount"), not
 *     ours ("Apply a line-level adjustment").
 *   - Name buttons exactly as they appear on screen, in **bold**.
 *   - Numbered steps for anything you do; sentences for anything you need to
 *     understand. Never numbered steps for an explanation.
 *   - No jargon without a plain-language gloss in the same sentence. "COGS"
 *     becomes "what the goods cost you".
 *   - Never promise a feature an app does not have. That is what `apps` is for.
 *
 * ── The shapes ──────────────────────────────────────────────────────────────
 *
 * A section is a chapter. An article is one answer. A block is a paragraph, a
 * list, a numbered procedure, or a callout. Authored as single-key objects so
 * writing prose stays close to reading it:
 *
 *   { p: "A paragraph." }
 *   { steps: ["First.", "Second."] }
 *   { bullets: ["One thing.", "Another."] }
 *   { note: "Worth knowing." }
 *   { tip: "A shortcut." }
 *   { warn: "Be careful." }
 *
 * Any block may carry `only: ["web"]` when the wording genuinely differs per
 * app — a different button name, a step that only exists on one of them. The
 * build drops blocks the app does not qualify for, so no app ever shows an
 * instruction it cannot follow.
 *
 * `**bold**` inside any text renders as bold in all three apps.
 */

import start from './sections/start.mjs';
import till from './sections/till.mjs';
import stock from './sections/stock.mjs';
import customers from './sections/customers.mjs';
import buying from './sections/buying.mjs';
import money from './sections/money.mjs';
import extras from './sections/extras.mjs';
import admin from './sections/admin.mjs';
import help from './sections/help.mjs';

/** The three apps a reader can be holding. */
export const APPS = ['web', 'desktop', 'android'];

/** Human names, used in the generated files' headers and in the markdown. */
export const APP_LABELS = {
    web: 'SalePilot web app',
    desktop: 'SalePilot for Windows',
    android: 'SalePilot for Android',
};

export const SECTIONS = [
    ...start,
    ...till,
    ...stock,
    ...customers,
    ...buying,
    ...money,
    ...extras,
    ...admin,
    ...help,
];

const BLOCK_KEYS = ['p', 'steps', 'bullets', 'note', 'tip', 'warn'];

/**
 * Turn an authored block into its compiled form, or null when this app should
 * not see it.
 */
const compileBlock = (block, app) => {
    if (block.only && !block.only.includes(app)) return null;
    const type = BLOCK_KEYS.find(k => k in block);
    if (!type) throw new Error(`Guide block has no known key: ${JSON.stringify(block)}`);
    const value = block[type];
    if (type === 'steps' || type === 'bullets') {
        if (!Array.isArray(value) || value.length === 0) {
            throw new Error(`Guide block "${type}" needs a non-empty array`);
        }
        return { type, items: value };
    }
    if (typeof value !== 'string' || !value.trim()) {
        throw new Error(`Guide block "${type}" needs text`);
    }
    return { type, text: value };
};

/**
 * The guide as one app should see it: sections and articles this app applies
 * to, with per-app blocks resolved and empty sections dropped.
 */
export const guideFor = (app) => {
    if (!APPS.includes(app)) throw new Error(`Unknown app: ${app}`);
    const out = [];
    for (const section of SECTIONS) {
        const articles = [];
        for (const article of section.articles) {
            if (!article.apps.includes(app)) continue;
            const blocks = article.blocks.map(b => compileBlock(b, app)).filter(Boolean);
            if (blocks.length === 0) continue;
            articles.push({
                id: article.id,
                title: article.title,
                summary: article.summary,
                keywords: article.keywords || [],
                blocks,
            });
        }
        if (articles.length === 0) continue;
        out.push({
            id: section.id,
            title: section.title,
            icon: section.icon,
            summary: section.summary,
            articles,
        });
    }
    return out;
};

/** Every id must be unique, or search results and anchors collide. */
export const validate = () => {
    const sectionIds = new Set();
    const articleIds = new Set();
    for (const section of SECTIONS) {
        if (sectionIds.has(section.id)) throw new Error(`Duplicate section id: ${section.id}`);
        sectionIds.add(section.id);
        if (!section.articles?.length) throw new Error(`Section ${section.id} has no articles`);
        for (const article of section.articles) {
            if (articleIds.has(article.id)) throw new Error(`Duplicate article id: ${article.id}`);
            articleIds.add(article.id);
            if (!article.apps?.length) throw new Error(`Article ${article.id} is for no app`);
            for (const app of article.apps) {
                if (!APPS.includes(app)) throw new Error(`Article ${article.id} names unknown app "${app}"`);
            }
            if (!article.summary) throw new Error(`Article ${article.id} has no summary`);
            article.blocks.forEach(b => compileBlock(b, article.apps[0]));
        }
    }
    return { sections: sectionIds.size, articles: articleIds.size };
};

export default SECTIONS;
