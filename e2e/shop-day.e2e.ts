/**
 * A shop's first day, start to finish: sign up, stock one item, open the till,
 * sell, refund, close the till. If one of these breaks, a shop cannot trade.
 *
 * One browser page all the way through, because that is how it happens, so the
 * steps run in order and a failure skips what follows.
 */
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
    await page.getByLabel('Product Name *').fill(ITEM);
    await page.locator('#costPrice').fill('80');
    await page.locator('#price').fill('100');
    await page.locator('#stock').fill('10');
    await page.getByRole('button', { name: /^(save|create|add)/i }).last().click();
    await expect.poll(stock).toBe(10);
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
    for (const path of ['/dash', '/dash/sales', '/dash/products']) {
        await page.goto(path);
        await expect(page.getByText(ITEM).or(page.getByText('Recent Activity')).first()).toBeVisible();
        const cutOff = await page.evaluate(() => [...document.querySelectorAll('main *')]
            // Icons are words until their font arrives, so they are not measured.
            .filter(e => !e.classList.contains('msr') && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
            .map(e => e.className || e.tagName));
        expect(cutOff, path).toEqual([]);
    }
    await page.goto('/dash/sales');
    await page.getByRole('button', { name: /This Week/ }).click();
    // Opens over the bottom bar, not behind it.
    await page.getByRole('dialog', { name: 'Choose reporting period' }).getByRole('button', { name: 'Today' }).click();
    await expect(page.getByRole('button', { name: /Today/ }).and(page.locator('.dash-period__btn'))).toBeVisible();
    // The figures beside the product, which a table used to push off the edge.
    await expect(page.getByRole('listitem').filter({ hasText: ITEM })).toContainText(/K200\.00\s*2 sold in 1 sale · 1 returned\s*Profit K40\.00/);
    await page.setViewportSize({ width: 1280, height: 720 });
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
