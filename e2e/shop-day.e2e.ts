/**
 * A shop's first day, start to finish: sign up, stock one item, open the till,
 * sell, refund, close the till. If one of these breaks, a shop cannot trade.
 *
 * One browser page all the way through, because that is how it happens, so the
 * steps run in order and a failure skips what follows.
 */
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { API_URL, BACKEND_DIR, DATABASE_URL } from './env.mjs';

const pg = createRequire(path.join(BACKEND_DIR, 'package.json'))('pg');
const RUN = Date.now();
const EMAIL = `e2e-${RUN}@test.local`;
const PASSWORD = 'shop-day-pass';
const ITEM = 'Mealie meal 10kg';

test.describe.configure({ mode: 'serial' });

let page: Page;
let db: any;

test.beforeAll(async ({ browser }) => {
    db = new pg.Client({ connectionString: DATABASE_URL });
    await db.connect();
    page = await browser.newPage();
});
test.afterAll(async () => { await page?.close(); await db?.end(); });

const stock = async () => Number((await db.query(
    `SELECT p.stock FROM products p JOIN stores s ON s.id = p.store_id WHERE s.name = $1 AND p.name = $2`,
    [`E2E Shop ${RUN}`, ITEM])).rows[0]?.stock);

test('sign up and open a shop', async () => {
    await page.goto('/register');
    await page.getByPlaceholder('Your name').fill('Test Owner');
    await page.getByPlaceholder('you@example.com').fill(EMAIL);
    await page.getByPlaceholder('Minimum 8 characters').fill(PASSWORD);
    await page.getByRole('button', { name: 'Continue' }).click();

    // The code is emailed; nothing here sends mail, so read it where it is kept.
    await expect(page.getByPlaceholder('000000')).toBeVisible();
    const code = (await db.query('SELECT verification_token FROM users WHERE email = $1', [EMAIL])).rows[0].verification_token;
    await page.getByPlaceholder('000000').fill(code);
    await page.getByRole('button', { name: 'Verify & Continue' }).click();

    await page.getByPlaceholder('Your store name').fill(`E2E Shop ${RUN}`);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Grocery & Supermarket' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    // An address, so the till does not stop to offer receipt setup.
    await page.getByPlaceholder('e.g. 123 Cairo Road, Lusaka').fill('1 Test Road, Lusaka');
    await page.getByRole('button', { name: 'Create Store' }).click();

    await expect(page).not.toHaveURL(/register/);
});

test('add a product', async () => {
    await page.goto('/inv/items');
    await page.getByRole('button', { name: /new product|add product|add your first/i }).first().click();
    await page.getByLabel('Name', { exact: true }).fill(ITEM);
    await page.locator('#costPrice').fill('80');
    await page.locator('#price').fill('100');
    await page.locator('#stock').fill('10');
    await page.getByRole('button', { name: /^(save|create|add)/i }).last().click();
    await expect.poll(stock).toBe(10);
});

test('mistakes are caught before they reach the till', async () => {
    const save = page.getByRole('button', { name: /^(Save product|Check \d+ things? first)$/ });
    const cost = async (name: string) => Number((await db.query(
        `SELECT p.cost_price FROM products p JOIN stores s ON s.id = p.store_id WHERE s.name = $1 AND p.name = $2`,
        [`E2E Shop ${RUN}`, name])).rows[0]?.cost_price);
    const inShop = async () => Number((await db.query(
        'SELECT COUNT(*) FROM products p JOIN stores s ON s.id = p.store_id WHERE s.name = $1', [`E2E Shop ${RUN}`])).rows[0].count);
    const sheet = page.getByRole('dialog');

    // The same item under a slightly different name leads back to the first one.
    await page.goto('/inv/items');
    await page.getByRole('button', { name: /new product/i }).first().click();
    await page.getByLabel('Name', { exact: true }).fill('mealie meal 10 KG');
    await expect(page.getByText(`You already have “${ITEM}”`)).toBeVisible();
    await page.getByRole('button', { name: 'Add stock to that one' }).click();
    await expect(sheet.getByText('The app says you have 10')).toBeVisible();

    // More than there is cannot be taken out, and a reason is needed.
    await sheet.getByRole('radio', { name: 'Went out' }).click();
    await sheet.locator('#stock-amount').fill('25');
    await expect(sheet.getByRole('button', { name: 'Choose what happened' })).toBeDisabled();
    await sheet.getByRole('radio', { name: 'Damaged or expired' }).click();
    await sheet.getByRole('button', { name: /Take out 25|Check 1 thing first/ }).click();
    await expect(sheet.getByText('You only have 10')).toBeVisible();
    await sheet.getByRole('button', { name: 'Close' }).click();
    expect(await stock()).toBe(10);
    expect(await inShop()).toBe(1);

    // A crate's price typed as the cost of one: asked about, and put right in a tap.
    await page.goto('/inv/items');
    await page.getByRole('button', { name: /new product/i }).first().click();
    await page.getByLabel('Name', { exact: true }).fill('Mosi 375ml');
    await page.locator('#costPrice').fill('240');
    await page.locator('#price').fill('15');
    await save.click();
    await expect(page.getByText('You would lose')).toBeVisible();
    expect(await inShop()).toBe(1);
    await page.getByRole('button', { name: /240.* is for a whole crate/ }).click();
    await page.locator('#unitsPerCarton').fill('24');
    await expect(page.getByText('You would lose')).toBeHidden();
    await expect(page.getByLabel('What this means')).toContainText(/you make K\s?5/);
    await save.click();
    await expect.poll(() => cost('Mosi 375ml')).toBe(10);

    // One that is already wrong is on the list, with its fix beside it.
    await db.query(`UPDATE products p SET cost_price = 99 FROM stores s WHERE s.id = p.store_id AND s.name = $1 AND p.name = 'Mosi 375ml'`, [`E2E Shop ${RUN}`]);
    await page.goto('/inv/items');
    await expect(page.getByText('1 product needs a look')).toBeVisible();
    await page.getByRole('button', { name: 'Fix it', exact: true }).click();
    await sheet.locator('#sheet-price').fill('120');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('needs a look')).toBeHidden();

    await db.query(`DELETE FROM products p USING stores s WHERE s.id = p.store_id AND s.name = $1 AND p.name = 'Mosi 375ml'`, [`E2E Shop ${RUN}`]);
});

test('problems are fixed one after another, and what is saved stays saved', async () => {
    const shop = `E2E Shop ${RUN}`;
    const row = async (id: string) => (await db.query('SELECT price::float, cost_price::float AS cost, stock::float, status FROM products WHERE id = $1', [`fix-${RUN}-${id}`])).rows[0];
    for (const [id, name, price, cost, stock] of [
        ['loss', 'Fixme Lager', 15, 240, 10], ['a', 'Fixme Soap', 20, 12, 7], ['b', 'fixme  soap', 22, 12, 5],
        ['minus', 'Fixme Salt', 10, 6, -4], ['noprice', 'Fixme Rice', 0, 30, 9],
    ] as const) {
        await db.query(`INSERT INTO products (id, store_id, name, price, cost_price, stock, sku, status)
            SELECT $1, s.id, $2, $3, $4, $5, $1, 'active' FROM stores s WHERE s.name = $6`, [`fix-${RUN}-${id}`, name, price, cost, stock, shop]);
    }
    const sheet = page.getByRole('dialog');
    const step = (n: string) => expect(sheet.getByText(n, { exact: true })).toBeVisible();

    // The worst one opens first, on its fix.
    await page.goto('/inv/items');
    await page.getByRole('button', { name: 'Fix them' }).click();
    await step('1 of 4');
    await sheet.getByRole('button', { name: /240.* is for a whole crate/ }).click();
    await sheet.locator('#unitsPerCarton').fill('24');

    // A save that fails says so and stays where it is.
    await page.route('**/api/products/fix-*', r => (r.request().method() === 'PUT' ? r.fulfill({
        status: 500, json: { message: 'Server is busy' },
        headers: { 'access-control-allow-origin': r.request().headers().origin, 'access-control-allow-credentials': 'true' },
    }) : r.continue()));
    await sheet.getByRole('button', { name: 'Save and next' }).click();
    await expect(sheet.getByRole('alert')).toBeVisible();
    await step('1 of 4');
    expect((await row('loss')).cost).toBe(240);
    await page.unroute('**/api/products/fix-*');
    await sheet.getByRole('button', { name: 'Save and next' }).click();
    await step('2 of 4');
    expect((await row('loss')).cost).toBe(10);

    // Two of the same: one is kept with all the stock, the other is archived.
    await expect(sheet.getByRole('button', { name: 'Keep this one' })).toBeDisabled();
    await sheet.getByRole('radio').first().check();
    await expect(sheet.locator('#fix-total')).toHaveValue('12');
    await sheet.getByRole('button', { name: 'Keep this one' }).click();
    await step('3 of 4');
    const pair = [await row('a'), await row('b')].sort((x, y) => y.stock - x.stock);
    expect(pair.map(p => `${p.status}:${p.stock}`)).toEqual(['active:12', 'archived:0']);

    // Stopping with a number typed asks first; what went before is kept.
    await sheet.locator('#fix-count').fill('3');
    await sheet.getByRole('button', { name: 'Continue later' }).click();
    await page.getByRole('button', { name: 'Go back' }).click();
    await expect(sheet.locator('#fix-count')).toHaveValue('3');
    await sheet.getByRole('button', { name: 'Continue later' }).click();
    await page.getByRole('button', { name: 'Leave it', exact: true }).click();
    await expect(sheet).toBeHidden();
    expect((await row('minus')).stock).toBe(-4);

    // Later, even after a reload, it carries on with what is left.
    await page.reload();
    await expect(page.getByText('2 products need a look')).toBeVisible();
    await page.getByRole('button', { name: 'Fix them' }).click();
    await step('1 of 2');
    await sheet.getByRole('button', { name: 'Skip for now' }).click();
    await step('2 of 2');
    // With no signal the fix is kept here, and sent when the signal is back.
    await page.context().setOffline(true);
    await sheet.locator('#sheet-price').fill('45');
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet.getByText('1 sorted out, 1 left')).toBeVisible();
    expect((await row('noprice')).price).toBe(0);
    await page.context().setOffline(false);
    await expect.poll(async () => (await row('noprice')).price, { timeout: 30_000 }).toBe(45);
    await sheet.getByRole('button', { name: 'Go through it now' }).click();
    await sheet.locator('#fix-count').fill('3');
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toBeHidden();
    expect((await row('minus')).stock).toBe(3);
    await expect(page.getByText(/needs? a look/)).toBeHidden();

    // A hint on another screen lands on the fix itself, once.
    await db.query('UPDATE products SET price = 0 WHERE id = $1', [`fix-${RUN}-minus`]);
    await page.goto(`/inv/items?fix=fix-${RUN}-minus`);
    await expect(sheet.locator('#sheet-price')).toBeFocused();
    await expect(page).not.toHaveURL(/fix=/);

    await db.query(`DELETE FROM products WHERE id LIKE $1`, [`fix-${RUN}-%`]);
});

test('open the till', async () => {
    await page.goto('/pos');
    // First visit walks the cashier round the till.
    await page.getByRole('button', { name: /skip/i }).click();
    await page.getByRole('button', { name: /Till closed/ }).click();
    await page.getByLabel('Cash in the drawer to start (float)').fill('200');
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Open till' }).click();
    await expect(sheet.getByText('Opening float')).toBeVisible();
    await sheet.getByRole('button', { name: 'Done' }).click();
});

test('sell two for cash', async () => {
    const card = page.locator('#pos-product-list').getByRole('button', { name: ITEM });
    await card.click();
    await card.click();
    await page.getByRole('button', { name: /Process payment .*200/ }).click();
    await page.getByRole('button', { name: /^Exact cash/ }).click();
    // No dialog to dismiss: the till is ready for the next customer.
    await expect(page.getByText('Add items to start a sale')).toBeVisible();
    await expect.poll(stock).toBe(8);
});

test('refund one of them', async () => {
    await page.goto('/pos/history');
    await page.locator('.histcard').first().click();
    const details = page.getByRole('complementary', { name: 'Sale details' });
    await details.getByRole('button', { name: 'Refund', exact: true }).click();
    await details.getByRole('button', { name: 'Increase' }).click();
    await details.getByRole('button', { name: /Process Refund .*100/ }).click();
    await expect.poll(stock).toBe(9);
    await expect(page.locator('.histcard').first()).toContainText(/refund/i);
});

test('close the till and the drawer balances', async () => {
    await page.goto('/pos');
    await page.locator('#pos-menu-btn').click();
    await page.getByRole('menuitem', { name: 'Cash drawer' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Close till' }).click();
    // 200 float + 200 sold - 100 refunded.
    await sheet.getByRole('button', { name: 'Type the total instead' }).click();
    await sheet.getByLabel('Counted total').fill('300');
    await sheet.getByRole('button', { name: 'Submit count' }).click();
    await expect(sheet.getByText('Drawer balanced')).toBeVisible();
});

test('the profit figure is what was made', async () => {
    const figures = await page.evaluate(async url => {
        const r = await fetch(`${url}/metrics?keys=gross_profit`, { credentials: 'include' });
        return r.json();
    }, API_URL);
    // One kept, sold at 100, cost 80.
    expect(figures.metrics.gross_profit.value).toBe(20);
});

test('the stock helper is one tap from stock', async () => {
    await page.goto('/inv/items');
    await page.getByRole('button', { name: 'Stock helper' }).first().click();
    await expect(page.getByRole('heading', { name: 'Stock helper' })).toBeVisible();
});

test('a shop that cannot hear WhatsApp replies is told', async () => {
    await page.goto('/crm/whatsapp');
    await page.getByRole('button', { name: 'Connect' }).first().click();
    await page.getByLabel(/Phone Number ID/).fill(String(RUN));
    await page.getByLabel(/Access Token/).fill('not-a-real-token');
    await page.getByRole('button', { name: 'Save connection' }).click();
    await expect(page.getByText('Replies not working')).toBeVisible();
    await page.getByRole('tab', { name: 'Chats' }).click();
    await expect(page.getByRole('alert').filter({ hasText: "replies can't reach you" })).toBeVisible();
    await page.getByRole('button', { name: 'Fix it' }).click();
    await page.getByLabel(/App Secret/).fill('a-secret');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Replies not working')).toBeHidden();
});

test('an expense taken on account is paid later, and the books agree', async () => {
    // What the books say is owed, and whether the records behind it agree.
    const owed = () => page.evaluate(async url => {
        const r = await fetch(`${url}/accounting/health`, { credentials: 'include' });
        const c = (await r.json()).checks.find((x: any) => x.key === 'payables');
        return `${c.ledger} ${c.ok}`;
    }, API_URL);
    const sheet = page.getByRole('dialog');

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/expenses?new');
    await sheet.getByLabel('Amount').fill('150');
    await sheet.getByLabel('What was it for?').selectOption('Transport');
    await sheet.getByLabel('Paid by').selectOption('On account (pay later)');
    await sheet.getByLabel('Details (optional)').fill('Delivery truck');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(sheet).toBeHidden();
    const toPay = page.getByRole('button', { name: /Still to pay/ });
    await expect(toPay).toContainText('K150.00');
    expect(await owed()).toBe('150 true');

    await toPay.click();
    await page.getByRole('button', { name: /Delivery truck/ }).click();
    await sheet.getByRole('button', { name: 'Mark as paid' }).click();
    await sheet.getByRole('button', { name: 'Mark as paid' }).click();
    await expect(sheet).toBeHidden();
    await expect(toPay).toContainText('K0.00');
    expect(await owed()).toBe('0 true');

    await toPay.click();
    await expect(toPay).toBeHidden();
    await page.getByRole('button', { name: /Delivery truck/ }).click();
    await expect(sheet.getByText('Paid on')).toBeVisible();
    // A slip of the thumb can be taken back.
    await sheet.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Not paid', exact: true }).click();
    await expect(toPay).toContainText('K150.00');
    expect(await owed()).toBe('150 true');
    await page.getByRole('button', { name: /Delivery truck/ }).click();
    await sheet.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete this expense?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('button', { name: /Delivery truck/ })).toBeHidden();
    expect(await owed()).toBe('0 true');
    await page.setViewportSize({ width: 1280, height: 720 });
});

test('the dashboard pages fit a phone, figures included', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ['/dash', '/dash?show=products']) {
        await page.goto(path);
        await expect(page.getByText(path.includes('show') ? ITEM : 'Recent transactions').first()).toBeVisible();
        const cutOff = await page.evaluate(() => [...document.querySelectorAll('main *')]
            // Icons are words until their font arrives, so they are not measured.
            .filter(e => !e.classList.contains('msr') && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
            .map(e => e.className || e.tagName));
        expect(cutOff, path).toEqual([]);
    }
    // The old Sales and Products pages open their section of the dashboard.
    for (const old of ['/dash/products', '/dash/sales']) {
        await page.goto(old);
        await expect(page).toHaveURL(/\/dash$/);
        await expect(page.getByRole('heading', { name: 'Units Sold by Product' })).toBeVisible();
    }
    await page.getByRole('button', { name: /This Week/ }).click();
    // Opens over the bottom bar, not behind it.
    await page.getByRole('dialog', { name: 'Choose reporting period' }).getByRole('button', { name: 'Today' }).click();
    await expect(page.getByRole('button', { name: /Today/ }).and(page.locator('.dash-period__btn'))).toBeVisible();
    // The figures beside the product, which a table used to push off the edge.
    await expect(page.getByRole('listitem').filter({ hasText: ITEM })).toContainText(/K200\.00\s*2 sold in 1 sale · 1 returned\s*Profit K40\.00/);
    // The same period, saved as a PDF.
    const saved = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Sales report' }).click();
    const report = await saved;
    expect(report.suggestedFilename()).toMatch(/sales.report.*\.pdf$/i);
    expect(readFileSync((await report.path())!).subarray(0, 5).toString()).toBe('%PDF-');
    await page.setViewportSize({ width: 1280, height: 720 });
});

test('on a wide screen the list stays beside the product', async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/inv/items');
    const row = page.getByRole('button', { name: new RegExp(ITEM) }).first();
    await expect(page.getByText('Pick a product')).toBeVisible();
    // Common actions are buttons; the rest wait under More, not in both places.
    await expect(page.getByRole('button', { name: 'Low-stock report' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import from CSV' })).toBeVisible();
    await page.getByRole('button', { name: 'More', exact: true }).click();
    const more = page.getByRole('dialog', { name: 'Stock actions' });
    await expect(more.getByRole('button', { name: /Export to CSV/ })).toBeVisible();
    await expect(more.getByRole('button', { name: /Low-stock report/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(more).toHaveCount(0);
    // The filters carry the counts; no stat cards above them.
    await expect(page.getByRole('group', { name: 'Key figures' })).toHaveCount(0);
    await row.click();
    const change = page.getByRole('button', { name: 'Change stock' });
    await expect(change).toBeVisible();
    await expect(row).toBeVisible();
    expect((await change.boundingBox())!.x).toBeGreaterThan((await row.boundingBox())!.x + (await row.boundingBox())!.width);
});

test('a long list is split into pages, on a laptop and on a phone', async () => {
    await db.query(`INSERT INTO products (id, store_id, name, price, cost_price, stock, sku, status)
        SELECT 'page-${RUN}-' || n, s.id, 'Zz filler ' || lpad(n::text, 2, '0'), 10, 5, 50, 'ZZ-${RUN}-' || n, 'active'
        FROM stores s, generate_series(1, 25) n WHERE s.name = $1`, [`E2E Shop ${RUN}`]);
    for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 740 });
        await page.goto('/inv/items');
        const pager = page.getByRole('navigation', { name: 'Pages of products' });
        await expect(pager).toContainText('1–20 of 26');
        await expect(page.getByText('Zz filler 25')).toHaveCount(0);
        await pager.getByRole('button', { name: 'Next page' }).click();
        await expect(pager).toContainText('21–26 of 26');
        await expect(page.getByText('Zz filler 25')).toBeVisible();
        await expect(page.getByText('Zz filler 20').first()).toBeInViewport();
        await expect(pager.getByRole('button', { name: 'Next page' })).toBeDisabled();
        await pager.getByRole('combobox').selectOption('50');
        await expect(pager).toContainText('1–26 of 26');
        await expect(pager.getByRole('button')).toHaveCount(0);
    }
    await db.query(`DELETE FROM products WHERE id LIKE 'page-${RUN}-%'`);
});

test('the products screens fit a phone, under one row of tabs', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    const tabs = page.getByRole('navigation', { name: 'Stock sections' });
    const cutOff = () => page.evaluate(() => [...document.querySelectorAll('.crm-body *, [role="dialog"] *')].filter(e => {
        const box = e.getBoundingClientRect();
        if (!box.width || box.right <= innerWidth + 1 || e.classList.contains('msr')) return false;
        // A row made to be swiped may run past the edge.
        for (let up = e.parentElement; up; up = up.parentElement) if (/auto|scroll/.test(getComputedStyle(up).overflowX)) return false;
        return true;
    }).map(e => e.className || e.tagName));

    await page.goto('/inv/items');
    // The products themselves are on the first screen, not below it.
    const row = page.getByRole('button', { name: new RegExp(ITEM) }).first();
    await expect(row).toBeInViewport();
    await expect(tabs).toBeVisible();
    await expect(page.getByRole('tablist')).toHaveCount(0);
    expect(await cutOff(), 'list').toEqual([]);

    await row.click();
    await expect(page.getByRole('button', { name: 'Change stock' })).toBeInViewport();
    expect(await cutOff(), 'product').toEqual([]);
    await page.getByRole('button', { name: 'Change stock' }).click();
    await expect(page.getByRole('dialog').locator('#stock-amount')).toBeInViewport();
    expect(await cutOff(), 'stock').toEqual([]);

    await page.goto('/inv/items');
    await page.getByRole('button', { name: 'Add product' }).click();
    await expect(page.locator('#name')).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Save product' })).toBeInViewport();
    expect(await cutOff(), 'form').toEqual([]);

    // What used to be the second row: in the first, or under More until used.
    await page.goto('/inv/items');
    await page.getByRole('button', { name: 'More inventory actions' }).click();
    await page.getByRole('button', { name: /Expiry dates/ }).click();
    await expect(page).toHaveURL(/\/inv\/expiry/);
    await expect(tabs.getByRole('button', { name: /Expiry dates/ })).toHaveAttribute('aria-current', 'page');
    await tabs.getByRole('button', { name: /Categories/ }).click();
    await expect(page).toHaveURL(/\/inv\/categories/);
});

test('Rooms, open bills and table orders show only when the shop has them on', async () => {
    const sid = (await db.query('SELECT id FROM stores WHERE name = $1', [`E2E Shop ${RUN}`])).rows[0].id;
    const till = page.getByRole('main').or(page.locator('.sale'));

    // Off: no card, no menu entry, no button, and old links go somewhere useful.
    await page.goto('/dash');
    const key = page.getByRole('group', { name: 'Key figures' });
    await expect(key.getByRole('button')).toHaveText([/^\S*Net sales/, /Net profit/, /Total expenses/, /Outstanding/]);
    await expect(page.getByRole('heading', { name: 'Business health' })).toBeVisible();
    await expect(page.getByText(/occupied tonight|Open bills/i)).toHaveCount(0);
    // The rest waits, closed, until asked for.
    const more = page.getByRole('button', { name: /Additional insights/ });
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText('How the figures add up')).toHaveCount(0);
    await more.click();
    await expect(page.getByText('How the figures add up')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Financial details' })).toContainText(/Cost of stock sold.*Gross profit.*Gross margin.*Refunds/s);
    await expect(page.getByRole('group', { name: 'Inventory insights' })).toContainText(/Stock value.*No cost price.*Stock differences.*Expiring/s);
    await expect(page.getByRole('group', { name: 'Business performance' })).toContainText(/Number of sales.*1.*Average sale/s);
    await more.click();
    // Pressing the profit opens the sum behind it.
    await key.getByRole('button', { name: /Net profit/ }).click();
    await expect(page.locator('[data-line="net_profit"] .is-focus')).toBeVisible();
    await key.getByRole('button', { name: /Outstanding/ }).click();
    await expect(page).toHaveURL(/\/books#ar_management/);
    await expect(page.getByRole('link', { name: 'Rooms' }).or(page.getByRole('button', { name: 'Rooms' }))).toHaveCount(0);
    await page.goto('/pos/bills');
    await expect(page.locator('.sale__body')).toBeVisible();
    await page.goto('/pos/orders');
    await expect(till.first()).toBeVisible();
    await expect(page.getByPlaceholder(/Search online orders/)).toBeVisible();
    await expect(page.getByText('Table orders')).toHaveCount(0);

    // On: they appear.
    await db.query(`UPDATE store_settings SET lodge_enabled = TRUE, business_mode = 'hospitality' WHERE store_id = $1`, [sid]);
    await page.goto('/dash');
    await expect(page.getByText('Open bills').first()).toBeVisible();
    await page.goto('/pos/bills');
    await expect(page.locator('.sale__body')).toHaveCount(0);

    await db.query(`UPDATE store_settings SET lodge_enabled = FALSE, business_mode = 'retail' WHERE store_id = $1`, [sid]);
});

test('a sale on credit needs a due date, and is collected from the till', async () => {
    const shop = (await db.query('SELECT id FROM stores WHERE name = $1', [`E2E Shop ${RUN}`])).rows[0].id;
    await db.query(`INSERT INTO customers (id, name, phone, store_id) VALUES ($1, 'Mary Banda', '0977123456', $2)`, [`mary-${RUN}`, shop]);
    // The shop's own day. The database keeps UTC, which is still yesterday here until 2am.
    const today = new Date().toLocaleDateString('en-CA');
    const debt = async () => (await db.query(
        `SELECT payment_status AS st, amount_paid::float8 AS paid, total::float8 AS total, due_date - $2::date AS days FROM sales WHERE customer_id = $1`, [`mary-${RUN}`, today])).rows;

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/pos/collect');
    await expect(page.getByText('Nobody owes you anything')).toBeVisible();
    await page.getByRole('button', { name: 'Back to the till' }).click();
    // The drawer was closed earlier in the day, so the till offers to open it.
    const notNow = page.getByRole('button', { name: 'Not now' });
    if (await notNow.waitFor({ timeout: 4_000 }).then(() => true, () => false)) await notNow.click();

    await page.locator('#pos-product-list').getByRole('button', { name: ITEM }).first().click();
    await page.getByRole('button', { name: /Process payment/ }).click();
    await page.getByRole('button', { name: 'Pay later' }).click();
    // Nobody to owe it yet: one tap to the customer list, and back.
    await page.getByRole('button', { name: 'Choose customer' }).click();
    await page.getByPlaceholder(/name|phone/i).last().fill('Mary');
    await page.getByText('Mary Banda').first().click();
    await page.getByRole('button', { name: /Process payment/ }).click();
    await page.getByRole('button', { name: 'Pay later' }).click();
    await expect(page.getByRole('button', { name: 'Choose a due date' })).toBeDisabled();
    await page.getByRole('button', { name: /^14 days/ }).click();
    await page.getByRole('button', { name: /^Sell on credit · due / }).click();
    await expect.poll(async () => (await debt()).length).toBe(1);
    const [sold] = await debt();
    expect(sold).toMatchObject({ st: 'unpaid', paid: 0, days: 14 });

    // Three days past the day she promised.
    await db.query(`UPDATE sales SET due_date = $2::date - 3, timestamp = NOW() - INTERVAL '10 days' WHERE customer_id = $1`, [`mary-${RUN}`, today]);
    await page.getByRole('tab', { name: /Collect/ }).click();
    await expect(page.getByText('3 days overdue')).toBeVisible();
    await page.getByRole('button', { name: 'Collect', exact: true }).last().click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('Paying now').fill('40');
    await sheet.getByRole('button', { name: /^Receive .*40/ }).click();
    await expect(sheet).toBeHidden();
    await expect.poll(async () => (await debt())[0].paid).toBe(40);
    await expect(page.locator('.tabcard__total')).toContainText(String(sold.total - 40));

    // A phone shows the same list without spilling over.
    await page.setViewportSize({ width: 375, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.screenshot({ path: 'node_modules/.cache/collect-phone.png' });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: 'node_modules/.cache/collect-laptop.png' });

    await page.getByRole('button', { name: 'Collect', exact: true }).last().click();
    await sheet.getByRole('button', { name: /^Receive / }).click();
    await expect(page.getByText('Nobody owes you anything')).toBeVisible();
    expect((await debt())[0].st).toBe('paid');
});

test('the top bar is the same on every screen that has it', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ['/inv/items', '/crm', '/books', '/config', '/subscription', '/businesses', '/downloads', '/feedback', '/notify', '/account', '/support', '/dash']) {
        await page.goto(path);
        const bar = page.locator('header.sp-topbar');
        await expect(bar, path).toBeVisible();
        await expect(bar.getByRole('button'), path).toHaveCount(4);
        expect((await bar.boundingBox())!.height, path).toBe(64);
        // An icon whose font is missing shows as its name, far wider than the button.
        for (const icon of await bar.locator('button > span').all()) expect((await icon.boundingBox())!.width, path).toBeLessThanOrEqual(40);
        expect(await bar.getByRole('button').evaluateAll(all => all.map(b => b.getAttribute('aria-label')!.split(',')[0])), path)
            .toEqual(['My account', 'Switch to dark mode', 'Notifications', 'Menu']);
    }
    await page.getByRole('button', { name: 'My account' }).click();
    await expect(page).toHaveURL(/\/account/);
    await page.goto('/dash');
    const bar = page.locator('header.sp-topbar');
    await bar.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await bar.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.locator('html')).toHaveClass(/light/);
    // The app follows the device, and a tap does not stop it doing so.
    const html = page.locator('html');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(html).toHaveClass(/dark/);
    await bar.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(html).toHaveClass(/light/);
    await page.reload();
    await expect(html).toHaveClass(/light/);
    await page.emulateMedia({ colorScheme: 'light' }); // morning: the device agrees
    await expect(html).toHaveClass(/light/);
    await page.waitForFunction(() => !localStorage.getItem('themeTapped'));
    await page.emulateMedia({ colorScheme: 'dark' }); // evening: the app goes with it
    await expect(html).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(html).toHaveClass(/light/);
    await bar.getByRole('button', { name: 'Menu' }).click();
    const more = page.getByRole('dialog', { name: 'SalePilot apps' });
    const theme = more.getByTitle(/Switch theme/);
    const before = await theme.innerText();
    await theme.click();
    await expect(theme).not.toHaveText(before);
    await more.getByRole('button', { name: 'Log out' }).click();
    // It still asks first; then you are out.
    await page.getByRole('button', { name: /log ?out/i }).last().click();
    await expect(page.getByPlaceholder('you@example.com').or(page.getByRole('button', { name: 'Log in' })).first()).toBeVisible();
});
