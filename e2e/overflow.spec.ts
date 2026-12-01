import { Page, expect, test } from '@playwright/test';

/** Default = demo login (npm start). With emulators set E2E_USER / E2E_PASS. */
const USER = process.env['E2E_USER'] ?? 'admin';
const PASS = process.env['E2E_PASS'] ?? 'admin123';

async function noHorizontalOverflow(page: Page) {
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(r.sw, `scrollWidth ${r.sw} > innerWidth ${r.iw}`).toBeLessThanOrEqual(r.iw);
}

async function ensureLoggedIn(page: Page) {
  await page.goto('/setup');
  await page.waitForLoadState('networkidle');
  const form = page.locator('form input[formcontrolname="businessName"]');
  if (await form.count()) {
    await page.fill('input[formcontrolname="businessName"]', 'चाचणी फवारणी सेवा');
    await page.fill('input[formcontrolname="name"]', 'E2E Owner');
    await page.fill('input[formcontrolname="username"]', USER);
    await page.fill('input[formcontrolname="password"]', PASS);
    await page.fill('input[formcontrolname="password2"]', PASS);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/owner');
    return;
  }
  await page.goto('/login');
  if (page.url().includes('/owner')) return;
  await page.fill('input[formcontrolname="username"]', USER);
  await page.fill('input[formcontrolname="password"]', PASS);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/owner');
}

test('login page fits the screen', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('input[formcontrolname="username"]')).toBeVisible();
  await noHorizontalOverflow(page);
});

test.describe('owner pages fit the screen', () => {
  const pages = ['/owner', '/owner/farmers', '/owner/spray/new', '/owner/payments', '/owner/sprays', '/owner/drivers', '/owner/calculator', '/owner/reports', /* '/owner/seasons' (hidden for now), */ '/owner/settings'];
  for (const url of pages) {
    test(url, async ({ page }) => {
      await ensureLoggedIn(page);
      await page.goto(url);
      await page.waitForLoadState('networkidle');
      await noHorizontalOverflow(page);
    });
  }

  test('phone shows bottom nav, desktop shows drawer', async ({ page }, info) => {
    await ensureLoggedIn(page);
    await page.goto('/owner');
    if (info.project.name.startsWith('phone')) {
      await expect(page.locator('.bottom-nav')).toBeVisible();
    } else {
      await expect(page.locator('mat-sidenav.drawer')).toBeVisible();
    }
  });
});
