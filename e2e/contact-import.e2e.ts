/**
 * Bringing phone contacts in, on a phone-sized screen: a .vcf becomes customers
 * and suppliers, people already saved are not added twice, and the forms keep
 * Save on screen.
 */
import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { BACKEND_DIR, DATABASE_URL } from './env.mjs';

const pg = createRequire(path.join(BACKEND_DIR, 'package.json'))('pg');
const RUN = Date.now();
const EMAIL = `e2e-vcf-${RUN}@test.local`;
const SHOP = `E2E Contacts ${RUN}`;

const VCF = [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:Banda;Mary;;;', 'FN:Mary Banda', 'TEL;type=CELL:+260 977 123 456', 'EMAIL:mary@example.test',
    'ADR;type=HOME:;;12 Cairo Road;Lusaka;;;Zambia', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:2.1', 'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=5A=6F=C3=AB=20=4D=', '=77=61=6E=73=61', 'TEL;CELL:0966200300', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:John Tembo', 'ORG:Zambeef;Sales', 'TEL;type=WORK:0211369000', 'TEL;type=CELL:0955111222', 'END:VCARD',
].join('\r\n');
const file = { name: 'contacts.vcf', mimeType: 'text/vcard', buffer: Buffer.from(VCF) };

test.describe.configure({ mode: 'serial' });
let page: Page;
let db: any;

test.beforeAll(async ({ browser }) => {
    db = new pg.Client({ connectionString: DATABASE_URL });
    await db.connect();
    page = await browser.newPage({ viewport: { width: 390, height: 844 } });
});
test.afterAll(async () => { await page?.close(); await db?.end(); });

const saved = async (table: 'customers' | 'suppliers') => (await db.query(
    `SELECT t.* FROM ${table} t JOIN stores s ON s.id = t.store_id WHERE s.name = $1 ORDER BY t.name`, [SHOP])).rows;

test('sign up and open a shop', async () => {
    await page.goto('/register');
    await page.getByPlaceholder('Your name').fill('Test Owner');
    await page.getByPlaceholder('you@example.com').fill(EMAIL);
    await page.getByPlaceholder('Minimum 8 characters').fill('contacts-pass');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByPlaceholder('000000')).toBeVisible();
    const code = (await db.query('SELECT verification_token FROM users WHERE email = $1', [EMAIL])).rows[0].verification_token;
    await page.getByPlaceholder('000000').fill(code);
    await page.getByRole('button', { name: 'Verify & Continue' }).click();
    await page.getByPlaceholder('Your store name').fill(SHOP);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Grocery & Supermarket' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByPlaceholder('e.g. 123 Cairo Road, Lusaka').fill('1 Test Road, Lusaka');
    await page.getByRole('button', { name: 'Create Store' }).click();
    await expect(page).not.toHaveURL(/register/);
});

test('add a customer by hand', async () => {
    await page.goto('/crm/customers');
    await page.getByRole('button', { name: 'Add customer' }).click();
    await page.getByLabel('Full name').fill('Mary at the salon');
    await page.getByLabel('Phone number').fill('0977123456');
    await expect(page.getByRole('button', { name: 'Save customer' })).toBeInViewport();
    await page.getByRole('button', { name: 'Save customer' }).click();
    await expect(page.getByRole('button', { name: /Mary at the salon/ })).toBeVisible();
});

test('import customers, leaving out one already saved', async () => {
    await page.getByRole('button', { name: 'Import' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.locator('input[type=file]').setInputFiles(file);
    // Same number, written the other way.
    await expect(sheet.getByLabel(/Mary Banda/)).toBeDisabled();
    // Nobody is ticked until the shop says so.
    await expect(sheet.getByRole('button', { name: 'Tick the contacts to add' })).toBeDisabled();
    await sheet.getByRole('button', { name: 'Tick all 2' }).click();
    await sheet.getByRole('button', { name: 'Add 2 customers' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('button', { name: /Zoë Mwansa/ })).toBeVisible();
    expect((await saved('customers')).map((c: any) => [c.name, c.phone])).toEqual([
        ['John Tembo', '0955111222'], ['Mary at the salon', '0977123456'], ['Zoë Mwansa', '0966200300'],
    ]);
});

test('import a supplier under the business name', async () => {
    await page.goto('/procure/suppliers');
    await page.getByRole('button', { name: 'Import' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.locator('input[type=file]').setInputFiles({ ...file, buffer: Buffer.from('hello') });
    await expect(sheet.getByRole('alert')).toContainText('No contacts were found');
    await sheet.locator('input[type=file]').setInputFiles(file);
    await sheet.getByLabel(/Zambeef/).check();
    await sheet.getByRole('button', { name: 'Add 1 supplier' }).click();
    await expect(sheet).toBeHidden();
    await page.getByRole('button', { name: /^.*Zambeef.*orders/ }).click();
    await expect(page.getByRole('heading', { name: 'Zambeef' })).toBeVisible();
    expect(await saved('suppliers')).toMatchObject([
        { name: 'Zambeef', contact_person: 'John Tembo', phone: '0955111222', notes: 'Other numbers: 0211369000' },
    ]);
});

test('the supplier form keeps Save on screen', async () => {
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('button', { name: 'Save supplier' })).toBeInViewport();
    await page.getByLabel('Payment terms').selectOption('Net 30');
    await page.getByRole('button', { name: 'Save supplier' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect.poll(async () => (await saved('suppliers'))[0].payment_terms).toBe('Net 30');
});
