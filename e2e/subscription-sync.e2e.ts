/**
 * What the Super Admin does to a shop's subscription has to reach everybody in
 * it, on the screen they already have open.
 *
 * The case this guards: a shop two days from the end of its trial is put on a
 * plan and its payment recorded, and a cashier who signed in beforehand still
 * reads "2 days left of your free trial", even after a reload. They sign in with
 * a session cookie, so nothing on the device re-read the shop's status.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { API_URL, BACKEND_DIR, DATABASE_URL } from './env.mjs';

const fromBackend = createRequire(path.join(BACKEND_DIR, 'package.json'));
const pg = fromBackend('pg');
const bcrypt = fromBackend('bcryptjs');

const RUN = Date.now();
const STORE = `store-subsync-${RUN}`;
const PASSWORD = 'subscription-sync-pass';
const PEOPLE = { owner: 'admin', staff: 'staff' } as const;
type Who = keyof typeof PEOPLE;
const emailOf = (who: Who) => `subsync-${who}-${RUN}@test.local`;
const TRIAL = /2 days left of your free trial/;

test.describe.configure({ mode: 'serial' });

let db: any;
let superToken: string;
const pages = {} as Record<Who, Page>;

const superadmin = async (method: string, route: string, body: unknown) => {
    const res = await fetch(`${API_URL}/superadmin${route}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
        body: JSON.stringify(body),
    });
    expect(res.ok, `${method} ${route} answered ${res.status}`).toBe(true);
};

const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

/** What the browser does when somebody comes back to the window. */
const comeBackTo = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));

const signIn = async (browser: Browser, who: Who) => {
    // Its own context: the owner and the cashier are on different devices.
    const page = await (await browser.newContext()).newPage();
    await page.clock.install();
    await page.goto('/login');
    await page.getByPlaceholder('you@gmail.com').fill(emailOf(who));
    await page.getByPlaceholder('Enter your password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page).not.toHaveURL(/login/);
    return page;
};

test.beforeAll(async ({ browser }) => {
    db = new pg.Client({ connectionString: DATABASE_URL });
    await db.connect();
    await db.query(
        `INSERT INTO stores (id, name, status, subscription_status, subscription_plan, subscription_ends_at, owner_id)
         VALUES ($1, $2, 'active', 'trial', 'plan_basic', $3, $4)`,
        [STORE, `Subscription Sync ${RUN}`, inDays(2), `subsync-owner-${RUN}`]);
    const hash = await bcrypt.hash(PASSWORD, 10);
    for (const who of Object.keys(PEOPLE) as Who[]) {
        await db.query(
            `INSERT INTO users (id, name, email, password_hash, role, current_store_id, is_verified)
             VALUES ($1, $2, $3, $4, $5, $6, TRUE)`,
            [`subsync-${who}-${RUN}`, `Sync ${who}`, emailOf(who), hash, PEOPLE[who], STORE]);
    }
    const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'e2e-superadmin@example.test', password: 'e2e-only-password' }),
    });
    superToken = (await res.json()).token;
    for (const who of Object.keys(PEOPLE) as Who[]) pages[who] = await signIn(browser, who);
});
test.afterAll(async () => {
    for (const page of Object.values(pages)) await page.context().close();
    await db?.end();
});

test('both start on a trial with two days left, on a cookie session', async () => {
    for (const page of Object.values(pages)) {
        await expect(page.getByText(TRIAL)).toBeVisible();
        // The sign-in the fault needs: no token kept on the device.
        expect(await page.evaluate(() => JSON.parse(localStorage.getItem('salePilotUser')!).token)).toBeUndefined();
    }
});

for (const who of Object.keys(PEOPLE) as Who[]) {
    test(`${who}: a recorded payment ends the trial countdown`, async () => {
        const page = pages[who];
        await superadmin('PATCH', `/stores/${STORE}`, { subscriptionStatus: 'trial', subscriptionEndsAt: inDays(2) });
        await page.reload();
        await expect(page.getByText(TRIAL)).toBeVisible();

        await superadmin('PATCH', `/stores/${STORE}`, { subscriptionStatus: 'active', subscriptionPlan: 'plan_pro' });
        await superadmin('POST', '/revenue/payments', {
            storeId: STORE, amount: 399, currency: 'ZMW', periodDays: 30, planId: 'plan_pro', reference: `${STORE}-${who}`,
        });
        await page.reload();
        await expect(page.getByText(TRIAL)).toBeHidden();
        const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('salePilotUser')!));
        expect([saved.subscriptionStatus, saved.subscriptionPlan]).toEqual(['active', 'plan_pro']);
    });
}

test('staff: the change arrives without a reload, on coming back or within a minute', async () => {
    const page = pages.staff;
    await superadmin('PATCH', `/stores/${STORE}`, { subscriptionStatus: 'trial', subscriptionEndsAt: inDays(2) });
    await comeBackTo(page);
    await expect(page.getByText(TRIAL)).toBeVisible();

    await superadmin('PATCH', `/stores/${STORE}`, { subscriptionStatus: 'active', subscriptionEndsAt: inDays(30) });
    await page.clock.fastForward(60_000);
    await expect(page.getByText(TRIAL)).toBeHidden();
});

test('staff: a suspension locks the screen, and lifting it unlocks it', async () => {
    const page = pages.staff;
    await superadmin('PATCH', `/stores/${STORE}`, { status: 'suspended', reason: 'Test' });
    await comeBackTo(page);
    await expect(page.getByRole('heading', { name: 'This shop is suspended' })).toBeVisible();

    await superadmin('PATCH', `/stores/${STORE}`, { status: 'active' });
    await comeBackTo(page);
    await expect(page.getByRole('heading', { name: 'This shop is suspended' })).toBeHidden();
});

test('staff: an expired subscription locks the screen, and renewing unlocks it', async () => {
    const page = pages.staff;
    await superadmin('PATCH', `/stores/${STORE}`, { subscriptionStatus: 'past_due', subscriptionEndsAt: inDays(-10) });
    await comeBackTo(page);
    await expect(page.getByRole('heading', { name: 'Your subscription has expired' })).toBeVisible();

    await superadmin('POST', '/revenue/payments', { storeId: STORE, amount: 399, currency: 'ZMW', periodDays: 30, planId: 'plan_pro' });
    await comeBackTo(page);
    await expect(page.getByRole('heading', { name: 'Your subscription has expired' })).toBeHidden();
});

for (const who of Object.keys(PEOPLE) as Who[]) {
    test(`${who}: notices reach the inbox, and an urgent message reaches an open screen`, async () => {
        const page = pages[who];
        await superadmin('POST', '/revenue/payments', { storeId: STORE, amount: 399, currency: 'ZMW', periodDays: 30, planId: 'plan_pro' });
        await page.goto('/notify');
        await expect(page.getByText(/Payment recorded/).first()).toBeVisible();

        await page.goto(who === 'staff' ? '/pos' : '/dash');
        const title = `Urgent for ${who} ${RUN}`;
        await superadmin('POST', '/notifications', { title, message: 'Please read this.', type: 'urgent' });
        await page.clock.fastForward(30_000);
        await expect(page.getByRole('dialog').getByText(title)).toBeVisible();
    });
}
