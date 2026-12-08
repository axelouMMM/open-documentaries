import { expect, test, type Page } from '@playwright/test';

const cards = (page: Page) => page.locator('#results .card');

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
});

test.describe('catalogue', () => {
  test('home lists every visible documentary', async ({ page }) => {
    await page.goto('./');
    await expect(cards(page)).toHaveCount(5);
    await expect(page.locator('.crumbs')).toContainText('Tout le catalogue');
    await expect(page.locator('#more')).toBeHidden();
  });

  test('a language filter updates results and URL, and survives reload', async ({ page }) => {
    await page.goto('./');
    await page.locator('details.facet[data-facet="lang"] > summary').click();
    await page.getByRole('checkbox', { name: 'VOSTFR' }).check();
    await expect(page).toHaveURL(/\?lang=VOSTFR$/);
    await expect(cards(page)).toHaveCount(2);
    await page.reload();
    await expect(cards(page)).toHaveCount(2);
    await expect(page.locator('.chip.on', { hasText: 'VOSTFR' })).toBeVisible();
  });

  test('removing an active chip clears that filter', async ({ page }) => {
    await page.goto('./?lang=VOSTFR');
    await expect(cards(page)).toHaveCount(2);
    await page.locator('.chip.on', { hasText: 'VOSTFR' }).click();
    await expect(cards(page)).toHaveCount(5);
    await expect(page).toHaveURL(/open-documentaries\/$/);
  });

  test('tampered URL parameters are ignored', async ({ page }) => {
    await page.goto('./?lang=XX&sort=foo&vue=zzz');
    await expect(cards(page)).toHaveCount(5);
  });

  test('no result shows a message and a reset button', async ({ page }) => {
    await page.goto('./');
    await page.locator('#search').fill('zzzz');
    await expect(page.getByText('Aucun résultat.')).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
    await expect(cards(page)).toHaveCount(5);
    await expect(page.locator('#search')).toHaveValue('');
  });

  test('search ignores accents and case', async ({ page }) => {
    await page.goto('./?q=EGYPTE');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).first()).toContainText('Égypte antique');
  });

  test('tree navigation leads to a category page with breadcrumb', async ({ page }) => {
    await page.goto('./');
    await page.locator('.tree a.node', { hasText: 'Histoire' }).click();
    await expect(page).toHaveURL(/\/open-documentaries\/c\/histoire\/$/);
    await expect(cards(page)).toHaveCount(4);
    await page.locator('.tree').getByRole('link', { name: /^Guerre \d+$/ }).click();
    await expect(page).toHaveURL(/\/c\/histoire\/guerre\/$/);
    await page.locator('.tree a.node', { hasText: 'Seconde Guerre mondiale' }).click();
    await expect(page).toHaveURL(/\/open-documentaries\/c\/histoire\/guerre\/seconde-guerre-mondiale\/$/);
    await expect(page.locator('.crumbs')).toContainText('Histoire › Guerre ›');
    await expect(cards(page)).toHaveCount(3);
    await expect(page.locator('.tree a.node[aria-current="page"]')).toContainText('Seconde Guerre mondiale');
  });

  test('search on a category page stays inside the category', async ({ page }) => {
    await page.goto('./c/histoire/guerre/');
    await page.locator('#search').fill('titre');
    await expect(cards(page)).toHaveCount(0);
  });

  test('"/" focuses the search field', async ({ page }) => {
    await page.goto('./');
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('/');
    await expect(page.locator('#search')).toBeFocused();
  });

  test('hostile titles are rendered literally', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByText('A <b> & "c" : l\'anxiété au quotidien')).toBeVisible();
  });

  test('list view shows descriptions and is kept in the URL', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Liste' }).click();
    await expect(page).toHaveURL(/vue=liste/);
    await expect(page.locator('#results .desc').first()).toBeVisible();
  });

  test('sorting by title reorders cards', async ({ page }) => {
    await page.goto('./');
    await page.locator('#sort').selectOption('titre');
    await expect(page).toHaveURL(/sort=titre/);
    await expect(cards(page).first()).toContainText('A <b>');
  });

  test('server-rendered cards are present without JavaScript', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('./');
    await expect(cards(page)).toHaveCount(5);
    await ctx.close();
  });

  test('no request fails with 404 on the main pages', async ({ page }) => {
    const missing: string[] = [];
    page.on('response', (r) => {
      if (r.status() === 404 && !r.url().includes('i.ytimg.com')) missing.push(r.url());
    });
    for (const path of ['./', './c/histoire/', './nouveautes/']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
    }
    expect(missing).toEqual([]);
  });
});
