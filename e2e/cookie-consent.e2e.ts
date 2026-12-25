/** Asked once, refused as easily as agreed to, changeable later, and never over the till. */
import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test('the cookie question is asked once and can be changed on the privacy page', async ({ page }) => {
    await page.goto('/');
    const card = page.getByRole('region', { name: 'Cookies' });
    await expect(card).toBeVisible();
    await page.screenshot({ path: 'node_modules/.cache/consent-desktop.png' });
    await card.getByRole('button', { name: 'Only necessary' }).click();
    await expect(card).toBeHidden();
    await page.reload();
    await expect(page.getByRole('link', { name: 'Cookie settings' })).toBeAttached();
    await expect(card).toBeHidden();

    await page.getByRole('link', { name: 'Cookie settings' }).click();
    const allow = page.getByRole('checkbox', { name: 'Allow analytics cookies' });
    await expect(allow).toBeInViewport();
    await expect(allow).not.toBeChecked();
    await allow.check();

    // Changing it back clears what Google left, and only that.
    await page.evaluate(() => { document.cookie = '_ga=1; path=/'; document.cookie = 'sp_other=1; path=/'; });
    await allow.click();
    await expect.poll(() => page.evaluate(() => document.cookie)).toBe('sp_other=1');
    await expect(allow).not.toBeChecked();
});

test('it fits a phone and stays off the till', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/login');
    const card = page.getByRole('region', { name: 'Cookies' });
    await expect(card).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: 'node_modules/.cache/consent-phone.png' });
    await page.goto('/pos');
    await expect(page.getByPlaceholder('you@gmail.com')).toBeVisible();
    await expect(card).toBeHidden();
});
