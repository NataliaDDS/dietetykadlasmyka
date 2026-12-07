import { test, expect } from '@playwright/test';

test('koszyk działa po nawigacji bez odświeżania strony', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Odrzuć', exact: true }).click();
  await page.evaluate(() => {
    localStorage.removeItem('tc-cart-v1');
    Object.assign(window, { cartNavigationMarker: true });
  });
  await page.locator('#main-nav a[href="/koszyk"]').click();
  await expect(page.locator('.cart-empty h2')).toBeVisible();
  await page.locator('.cart-empty a[href="/sklep"]').click();
  await page.locator('.product-card a[href="/produkt/ebook-7-dni-zdrowego-jedzenia"]').first().click();
  await expect(page).toHaveURL(/\/produkt\/ebook-7-dni-zdrowego-jedzenia$/);
  await page.locator('button[data-add="demo-1"]').click();
  await expect(page.locator('[data-cart-count]')).toHaveText('1');
  await page.locator('#main-nav a[href="/koszyk"]').click();
  await expect(page.locator('.cart-row')).toHaveCount(1);
  await expect(page.locator('[data-total]')).toHaveText(/89,00/);
  await expect(page.locator('[data-cart-lines]')).toHaveAttribute('aria-busy', 'false');
  await page.goBack();
  await expect(page).toHaveURL(/\/produkt\/ebook-7-dni-zdrowego-jedzenia$/);
  await expect(page.locator('button[data-add="demo-1"]')).toBeEnabled();
  await expect(page.locator('[data-cart-count]')).toHaveText('1');
  await page.goForward();
  await expect(page.locator('.cart-row')).toHaveCount(1);
  await page.getByRole('button', { name: /^Usuń / }).click();
  await expect(page.locator('.cart-empty h2')).toBeVisible();
  await expect(page.locator('[data-cart-count]')).toHaveText('0');
  await page.locator('.cart-empty a[href="/sklep"]').click();
  await page
    .locator('.product-card')
    .filter({ has: page.locator('a[href="/produkt/ebook-7-dni-zdrowego-jedzenia"]') })
    .getByRole('button', { name: /Dodaj do koszyka/ })
    .click();
  await expect(page.locator('[data-cart-count]')).toHaveText('1');
  expect(await page.evaluate(() => Reflect.get(window, 'cartNavigationMarker'))).toBe(true);
});
