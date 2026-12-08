import { expect, test } from '@playwright/test';

test('about page explains the inclusion criteria', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'À propos' }).click();
  await expect(page).toHaveURL(/\/a-propos\/$/);
  await expect(page.locator('main')).toContainText('40 minutes');
  await expect(page.locator('main')).toContainText('Larry Ewing');
  await expect(page.locator('main')).toContainText('incrustés');
});

test('channels page lists approved channels with links to the filtered catalogue', async ({ page }) => {
  await page.goto('./chaines/');
  await expect(page.locator('main')).toContainText('Chaîne Démo Un');
  await page.getByRole('link', { name: /Chaîne Démo Deux/ }).click();
  await expect(page).toHaveURL(/\?chaine=UCdemoChaineDeux00000000$/);
  await expect(page.locator('#results .card')).toHaveCount(3);
});

test('unknown pages use the site 404', async ({ page }) => {
  const res = await page.goto('./nexiste-pas/');
  expect(res?.status()).toBe(404);
  await expect(page.getByText('Page introuvable')).toBeVisible();
  await expect(page.getByRole('link', { name: /Retour au catalogue/ })).toBeVisible();
});
