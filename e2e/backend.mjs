/**
 * The API server the browser tests run against.
 *
 * Starts the sibling backend checkout (or SP_BACKEND_DIR) on its own port and
 * its own database, `salepilot_e2e`, which is created if missing and kept:
 * every run signs up a new shop, so old ones do no harm.
 *
 * It starts from this folder rather than the backend's own so the backend's
 * `.env` is never read. That file may hold live mail, payment and SMS keys,
 * and a test must not be able to use them.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_PORT, BACKEND_DIR, DATABASE_URL } from './env.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pg = createRequire(path.join(BACKEND_DIR, 'package.json'))('pg');

const admin = new URL(DATABASE_URL);
const name = admin.pathname.slice(1);
if (!['localhost', '127.0.0.1'].includes(admin.hostname)) throw new Error('Browser tests only run against a database on this machine.');
admin.pathname = '/postgres';
const client = new pg.Client({ connectionString: admin.href });
await client.connect();
const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
if (!found.rowCount) await client.query(`CREATE DATABASE "${name}"`);
await client.end();

const build = spawnSync('node', ['node_modules/typescript/bin/tsc'], { cwd: BACKEND_DIR, stdio: 'inherit' });
if (build.status) process.exit(build.status);

const server = spawn('node', [path.join(BACKEND_DIR, 'dist', 'index.js')], {
    cwd: here,
    stdio: 'inherit',
    env: {
        ...process.env, PORT: String(API_PORT), DATABASE_URL, DB_SSL: 'false', JWT_SECRET: 'e2e-only-secret',
        SUPERADMIN_EMAIL: 'e2e-superadmin@example.test', SUPERADMIN_PASSWORD: 'e2e-only-password',
    },
});
server.on('exit', code => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.kill());
