import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
});

test.describe('documentary page', () => {
  test('embeds the privacy-enhanced player and switches versions', async ({ page }) => {
    await page.goto('./doc/archives-oubliees-troisieme-reich-2008/');
    await expect(page.locator('h1')).toHaveText('Les archives oubliées du Troisième Reich');
    const frame = page.locator('.player iframe');
    await expect(frame).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/AAAAAAAAAA2/);
    await page.getByRole('button', { name: /VOSTFR · Chaîne Démo Deux/ }).click();
    await expect(frame).toHaveAttribute('src', /embed\/AAAAAAAAAA3/);
    await expect(page.getByRole('link', { name: /Voir sur YouTube/ })).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=AAAAAAAAAA3',
    );
  });

  test('lists series episodes and missing ones, and plays a chosen episode', async ({ page }) => {
    await page.goto('./doc/resistants-ordinaires-2015/');
    const episodes = page.locator('.episodes button');
    await expect(episodes).toHaveCount(3);
    await expect(page.getByText('Épisodes manquants sur YouTube : 4')).toBeVisible();
    await episodes.nth(1).click();
    await expect(page.locator('.player iframe')).toHaveAttribute('src', /embed\/AAAAAAAAAB2/);
  });

  test('an unavailable documentary shows a notice and no player', async ({ page }) => {
    await page.goto('./doc/doc-retire-2010/');
    await expect(page.getByText('Ce documentaire n’est plus disponible sur YouTube.')).toBeVisible();
    await expect(page.locator('.player iframe')).toHaveCount(0);
  });

  test('shows facts, category paths and tag links', async ({ page }) => {
    await page.goto('./doc/stalingrad-la-bataille-2019/');
    await expect(page.locator('.facts')).toContainText('1:32:10');
    await expect(page.locator('.facts')).toContainText('XXe siècle');
    await expect(page.locator('.facts')).toContainText('Allemagne');
    await expect(page.locator('.facts')).not.toContainText('120000');
    await page.getByRole('link', { name: "Front de l'Est" }).first().click();
    await expect(page).toHaveURL(/\/c\/histoire\/guerre\/seconde-guerre-mondiale\/front-de-l-est\/$/);
  });

  test('clicking a tag opens the catalogue filtered on that tag', async ({ page }) => {
    await page.goto('./doc/stalingrad-la-bataille-2019/');
    await page.locator('.taglist').getByRole('link', { name: 'urss' }).click();
    await expect(page).toHaveURL(/\/open-documentaries\/\?tag=urss$/);
    await expect(page.locator('#results .card')).toHaveCount(1);
    await expect(page.locator('.chip.on', { hasText: 'urss' })).toBeVisible();
  });

  test('a card on the home page leads to its documentary page', async ({ page }) => {
    await page.goto('./');
    await page.locator('#results .card', { hasText: 'Égypte antique' }).click();
    await expect(page).toHaveURL(/\/doc\/egypte-antique-pharaons-2017\/$/);
  });
});
