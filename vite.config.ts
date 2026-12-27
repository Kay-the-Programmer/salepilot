import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Not worth every phone's data: the platform owner's console, the public pages
 * nobody opens from a till, the pictures on the sign-up form, and the HTML-to-
 * canvas code jsPDF can load but this app never asks for. The service worker
 * keeps them too, once somebody has actually opened them.
 */
const NOT_PRECACHED = /\/(SuperAdminApp|AboutPage|StoreRegistrationPage|html2canvas|index\.es|purify)[.-]|\/(boutique|hardware|mini-mart|pharmacy|resturant|retail-shop)-/;

/**
 * Tells public/sw.js which files this build is made of, so the whole app is on
 * the device after one visit. The name of the build comes from its contents: an
 * identical rebuild changes nothing for anybody.
 */
const swPrecache = (): Plugin => {
  let outDir = '';
  return {
    name: 'salepilot-sw-precache',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir); },
    closeBundle() {
      const sw = path.join(outDir, 'sw.js');
      if (!fs.existsSync(sw)) return;
      const source = fs.readFileSync(sw, 'utf8');
      const files = [
        ...fs.readdirSync(path.join(outDir, 'assets')).map(f => `/assets/${f}`).filter(f => !NOT_PRECACHED.test(f)).sort(),
        '/manifest.json',
        '/images/salepilot.png?v=2',
      ];
      const build = crypto.createHash('sha256')
        .update(source).update(files.join()).update(fs.readFileSync(path.join(outDir, 'index.html')))
        .digest('hex').slice(0, 12);
      const filled = source
        .replace("/*__BUILD__*/'dev'", () => JSON.stringify(build))
        .replace('/*__PRECACHE__*/[]', () => JSON.stringify(files));
      if (filled.includes('/*__')) throw new Error('public/sw.js: the precache placeholders were not found');
      fs.writeFileSync(sw, filled);
    },
  };
};

export default defineConfig(({ command }) => {
  return {
    plugins: [react(), swPrecache()],
    resolve: {
      dedupe: ['react', 'react-dom'],
      extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    },
    // The live app says nothing in the browser's console: orders, customers and
    // server answers used to be printed there. Crashes still go to Sentry.
    // `npm run dev` keeps every log.
    esbuild: command === 'build' ? { drop: ['console', 'debugger'] as ('console' | 'debugger')[] } : {},
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          // Only group what is genuinely shared by every route. The old rule
          // matched any path containing "react", which swept react-markdown,
          // react-joyride, react-icons, react-leaflet… into one 500 KB chunk
          // that every first visit downloaded, and created a circular chunk
          // that dragged leaflet and jspdf into the entry as well. Everything
          // else is left to Rollup, so it loads with the lazy route that uses it.
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/.test(id)) {
              return 'react-vendor';
            }
            if (/[\\/]node_modules[\\/](firebase|@firebase)[\\/]/.test(id)) {
              return 'firebase-vendor';
            }
          }
        }
      }
    },
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
          secure: false,
        },
        '/uploads': {
          target: 'http://localhost:5000',
          changeOrigin: true,
          secure: false,
        },
        '/images/uploads': {
          target: 'http://localhost:5000',
          changeOrigin: true,
          secure: false,
        }
      }
    }
  };
});
