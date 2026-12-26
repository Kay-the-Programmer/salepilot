/**
 * A device downloads a list once, and again only when it changed.
 *
 * Counts what the browser really asks the API for: opening the app used to read
 * all sixteen lists of the shop, every time, and so did every save. The other
 * half matters as much: a change made elsewhere must still reach the screen.
 */
import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { BACKEND_DIR, DATABASE_URL } from './env.mjs';

const fromBackend = createRequire(path.join(BACKEND_DIR, 'package.json'));
const pg = fromBackend('pg');
const bcrypt = fromBackend('bcryptjs');

const RUN = Date.now();
const STORE = `store-reuse-${RUN}`;
const OWNER = `reuse-owner-${RUN}`;
const EMAIL = `${OWNER}@test.local`;
const PASSWORD = 'reuse-downloads-pass';
const SOAP = `soap-${RUN}`;

const LISTS = ['settings', 'products', 'categories', 'customers', 'suppliers', 'sales', 'purchase-orders', 'accounting/accounts',
    'accounting/journal-entries', 'accounting/supplier-invoices', 'users', 'returns', 'audit', 'stock-takes/active', 'expenses', 'recurring-expenses'];

let db: any;
let page: Page;
let asked: string[] = [];
let checks = 0;

/** Lists asked for since the last call, once the app has gone quiet. */
const downloads = async () => {
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    const got = [...new Set(asked)].sort();
    asked = [];
    return got;
};

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser }) => {
    db = new pg.Client({ connectionString: DATABASE_URL });
    await db.connect();
    await db.query(`INSERT INTO stores (id, name, status, subscription_status, subscription_plan, subscription_ends_at, owner_id)
                    VALUES ($1, 'Reuse Shop ${RUN}', 'active', 'active', 'plan_enterprise', NOW() + INTERVAL '30 days', $2)`, [STORE, OWNER]);
    await db.query(`INSERT INTO store_settings (store_id, name, tax_rate, currency, low_stock_threshold, enable_store_credit)
                    VALUES ($1, 'Reuse Shop', 0, '{"symbol":"K","code":"ZMW","position":"before"}', 5, FALSE)`, [STORE]);
    await db.query(`INSERT INTO users (id, name, email, password_hash, role, current_store_id, is_verified)
                    VALUES ($1, 'Reuse Owner', $2, $3, 'admin', $4, TRUE)`, [OWNER, EMAIL, await bcrypt.hash(PASSWORD, 4), STORE]);
    await db.query(`INSERT INTO products (id, name, sku, price, cost_price, stock, status, store_id)
                    VALUES ($1, 'Blue Soap', $1, 10, 6, 100, 'active', $2)`, [SOAP, STORE]);

    page = await (await browser.newContext()).newPage();
    page.on('request', r => {
        if (r.method() !== 'GET') return;
        const at = new URL(r.url()).pathname.replace(/^\/api\//, '');
        if (at === 'sync/versions') checks++;
        if (LISTS.includes(at)) asked.push(at);
    });
    await page.goto('/login');
    await page.getByPlaceholder('you@gmail.com').fill(EMAIL);
    await page.getByPlaceholder('Enter your password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page).not.toHaveURL(/login/);
});

test.afterAll(async () => { await db?.end(); });

test('the first visit downloads the shop', async () => {
    await page.goto('/inv/items');
    await expect(page.getByText('Blue Soap').first()).toBeVisible();
    await page.waitForTimeout(3000);
    expect((await downloads()).length).toBeGreaterThan(12);
});

test('coming back downloads nothing but what is never saved', async () => {
    checks = 0;
    await page.reload();
    await expect(page.getByText('Blue Soap').first()).toBeVisible();
    const got = await downloads();
    console.log('returning visit:', got, 'checks:', checks);
    // Expenses and the open count are not kept on the device.
    expect(got.filter(l => !['expenses', 'recurring-expenses', 'stock-takes/active', 'settings'].includes(l))).toEqual([]);
    expect(checks).toBeGreaterThan(0);
});

test('a price changed elsewhere is fetched, and only the lists that show it', async () => {
    await db.query(`UPDATE products SET name = 'Green Soap', price = 12 WHERE id = $1`, [SOAP]);
    await page.reload();
    await expect(page.getByText('Green Soap').first()).toBeVisible();
    const got = await downloads();
    console.log('after a price change:', got);
    expect(got).toContain('products');
    for (const l of ['customers', 'suppliers', 'users', 'categories', 'accounting/accounts', 'accounting/journal-entries', 'returns']) expect(got).not.toContain(l);
});

test('moving between apps downloads nothing when nothing changed', async () => {
    await page.evaluate(() => { history.pushState({}, '', '/pos'); dispatchEvent(new PopStateEvent('popstate')); });
    await expect(page.getByText('Green Soap').first()).toBeVisible();
    const got = await downloads();
    console.log('opening the till:', got);
    expect(got.filter(l => l !== 'settings')).toEqual([]);
});

test('opening an app shows what changed since', async () => {
    await db.query(`UPDATE products SET name = 'Red Soap' WHERE id = $1`, [SOAP]);
    await page.evaluate(() => { history.pushState({}, '', '/inv/items'); dispatchEvent(new PopStateEvent('popstate')); });
    await expect(page.getByText('Red Soap').first()).toBeVisible();
    expect(await downloads()).toContain('products');
});
