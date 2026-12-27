/**
 * A change this device could not save has to be seen and sent again by the
 * person who made it, and a lost device has to be signed out from another one.
 *
 * The refusal is a real one: a sale made with no signal, for a day the books
 * were closed before it could be sent.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { BACKEND_DIR, DATABASE_URL } from './env.mjs';

const fromBackend = createRequire(path.join(BACKEND_DIR, 'package.json'));
const pg = fromBackend('pg');
const bcrypt = fromBackend('bcryptjs');

const RUN = Date.now();
const STORE = `store-unsent-${RUN}`;
const PASSWORD = 'unsent-changes-pass';
const emailOf = (who: string) => `unsent-${who}-${RUN}@test.local`;

test.describe.configure({ mode: 'serial' });

let db: any;
let till: Page;
let cashier: Page;

const signIn = async (browser: Browser, who: string) => {
    const page = await (await browser.newContext()).newPage();
    await page.goto('/login');
    await page.getByPlaceholder('you@gmail.com').fill(emailOf(who));
    await page.getByPlaceholder('Enter your password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page).not.toHaveURL(/login/);
    return page;
};
const salesInShop = async () => Number((await db.query('SELECT COUNT(*) FROM sales WHERE store_id = $1', [STORE])).rows[0].count);
const closeBooks = (closed: boolean) => db.query(
    `UPDATE store_settings SET books_locked_until = ${closed ? `CURRENT_DATE + 1` : 'NULL'} WHERE store_id = $1`, [STORE]);

/** Ring up soap for cash with no signal, then let the server refuse it. */
const sellOfflineAndBeRefused = async (page: Page, times: number) => {
    await closeBooks(false);
    await page.goto('/pos');
    const skip = page.getByRole('button', { name: /skip/i });
    const soap = page.locator('#pos-product-list').getByRole('button', { name: 'Blue Soap' });
    await expect(soap).toBeVisible();
    if (await skip.waitFor({ timeout: 4000 }).then(() => true, () => false)) await skip.click();
    await page.context().setOffline(true);
    for (let i = 1; i <= times; i++) {
        await soap.click();
        await page.getByRole('button', { name: /Process payment/ }).click();
        await page.getByRole('button', { name: /^Exact cash/ }).click();
        await expect(page.getByRole('button', { name: new RegExp(`Offline — ${i} sales? saved here`) })).toBeVisible();
    }
    await closeBooks(true);
    await page.context().setOffline(false);
};

test.beforeAll(async ({ browser }) => {
    db = new pg.Client({ connectionString: DATABASE_URL });
    await db.connect();
    await db.query(`INSERT INTO stores (id, name, status, subscription_status, subscription_plan, subscription_ends_at, owner_id)
                    VALUES ($1, 'Unsent Shop ${RUN}', 'active', 'active', 'plan_enterprise', NOW() + INTERVAL '30 days', $2)`, [STORE, `owner-${RUN}`]);
    await db.query(`INSERT INTO store_settings (store_id, name, tax_rate, currency, low_stock_threshold, enable_store_credit, address)
                    VALUES ($1, 'Unsent Shop', 0, '{"symbol":"K","code":"ZMW","position":"before"}', 5, FALSE, '1 Test Road')`, [STORE]);
    const hash = await bcrypt.hash(PASSWORD, 4);
    for (const [who, role] of [['owner', 'admin'], ['cashier', 'staff']]) {
        await db.query(`INSERT INTO users (id, name, email, password_hash, role, current_store_id, is_verified)
                        VALUES ($1, $2, $3, $4, $5, $6, TRUE)`, [`${who}-${RUN}`, `Unsent ${who}`, emailOf(who), hash, role, STORE]);
    }
    await db.query(`INSERT INTO products (id, name, sku, price, cost_price, stock, status, store_id)
                    VALUES ($1, 'Blue Soap', $1, 10, 6, 100, 'active', $2)`, [`soap-${RUN}`, STORE]);
    till = await signIn(browser, 'owner');
});
test.afterAll(async () => {
    await till?.context().close();
    await cashier?.context().close();
    await db?.end();
});

test('a refused sale is announced, explained, and saved once by trying again', async () => {
    await sellOfflineAndBeRefused(till, 2);
    await expect(till.getByText("2 changes couldn't be saved.")).toBeVisible();
    await expect(till.getByRole('button', { name: '2 not saved', exact: true })).toBeVisible();
    await till.getByRole('button', { name: 'See why' }).click();

    await expect(till).toHaveURL(/\/account\/unsent$/);
    const rows = till.getByRole('listitem').filter({ hasText: 'Sale' });
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('K10.00 · 1 item');
    await expect(rows.first()).toContainText(/books are closed/i);
    expect(await salesInShop()).toBe(0);

    // Still closed: it stays, and it stays only once.
    await rows.first().getByRole('button', { name: 'Try again' }).click();
    await expect(till.getByText("1 change couldn't be saved.")).toBeVisible();
    await expect(rows).toHaveCount(2);

    await closeBooks(false);
    await rows.first().getByRole('button', { name: 'Try again' }).click();
    await expect(rows).toHaveCount(1);
    expect(await salesInShop()).toBe(1);
});

test('it is still there after a reload, and an owner can remove it', async () => {
    await till.goto('/account');
    await expect(till.getByRole('button', { name: 'My account, 1 not saved' })).toBeVisible();
    await till.getByRole('button', { name: '1 change not saved' }).click();
    await till.getByRole('button', { name: 'Remove' }).click();
    const ask = till.getByRole('dialog');
    await expect(ask).toContainText('Sale · K10.00 · 1 item was never saved');
    await ask.getByRole('button', { name: 'Remove' }).click();
    await expect(till.getByRole('heading', { name: 'Everything is saved' })).toBeVisible();
    await till.goto('/account');
    await expect(till.getByRole('button', { name: 'Unsent changes' })).toBeVisible();
    expect(await salesInShop()).toBe(1);
});

test('a cashier can try again but cannot make a refused sale disappear', async ({ browser }) => {
    cashier = await signIn(browser, 'cashier');
    await sellOfflineAndBeRefused(cashier, 1);
    await cashier.getByRole('button', { name: '1 not saved', exact: true }).click();
    await expect(cashier.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(cashier.getByRole('button', { name: 'Remove' })).toBeHidden();
    await closeBooks(false);
    await cashier.getByRole('button', { name: 'Try again' }).click();
    await expect(cashier.getByRole('heading', { name: 'Everything is saved' })).toBeVisible();
    expect(await salesInShop()).toBe(2);
});

test('sign out everywhere reaches the other device, and says so when it could not', async ({ browser }) => {
    const lost = await signIn(browser, 'owner');
    const signOut = async () => {
        await till.getByRole('button', { name: 'Sign out everywhere' }).click();
        await till.getByRole('dialog').getByRole('button', { name: 'Sign out everywhere' }).click();
    };
    await till.goto('/account');
    // The page's own code must be in before the signal goes, or there is no page to press.
    await expect(till.getByRole('button', { name: 'Sign out everywhere' })).toBeVisible();
    await till.context().setOffline(true);
    await signOut();
    await expect(till.getByText('Your other devices may still be signed in.')).toBeVisible();
    await expect(till).toHaveURL(/\/account$/);
    await till.context().setOffline(false);
    await lost.reload();
    await expect(lost).not.toHaveURL(/login/);

    await signOut();
    await expect(till.getByText('You are signed out on every device.')).toBeVisible();
    await expect(till.getByPlaceholder('Enter your password')).toBeVisible();
    await lost.goto('/account');
    await expect(lost.getByPlaceholder('Enter your password')).toBeVisible();

    // Only the owner's own sessions.
    await cashier.goto('/pos');
    await expect(cashier.locator('#pos-product-list')).toBeVisible();
    await lost.context().close();
});
