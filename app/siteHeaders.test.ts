import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const routes = JSON.parse(readFileSync('vercel.json', 'utf8')).routes;
const policy: string = routes[0].headers['Content-Security-Policy'];

describe('site headers', () => {
    // The browser refuses an inline script whose hash is not listed. After
    // changing one in index.html, put its new hash in vercel.json.
    it('allows every inline script in index.html, by its hash', () => {
        const html = readFileSync('index.html', 'utf8').replace(/\r\n/g, '\n');
        const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
        expect(scripts.length).toBeGreaterThan(0);
        for (const s of scripts) expect(policy).toContain(`'sha256-${createHash('sha256').update(s).digest('base64')}'`);
    });
    it('never allows scripts written into the page, or the site inside a frame', () => {
        const scripts = policy.split('; ').find(p => p.startsWith('script-src'))!;
        expect(scripts).not.toMatch(/unsafe|\*/);
        expect(policy).toContain("frame-ancestors 'none'");
    });
    it('keeps what the till uses switched on, and Google sign-in working', () => {
        const h = routes[0].headers;
        for (const f of ['camera', 'microphone', 'geolocation', 'serial', 'usb', 'bluetooth']) expect(h['Permissions-Policy']).toContain(`${f}=(self)`);
        expect(h['Cross-Origin-Opener-Policy']).toBe('same-origin-allow-popups');
    });
    it('prints nothing in the browser of the live app', () => {
        expect(readFileSync('vite.config.ts', 'utf8')).toMatch(/command === 'build' \? \{ drop: \['console', 'debugger'\]/);
        for (const f of ['index.html', 'public/sw.js', 'public/firebase-messaging-sw.js']) expect(readFileSync(f, 'utf8')).not.toMatch(/console\./);
    });
});
