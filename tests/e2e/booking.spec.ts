import { expect, test } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`Google booking opens on demand and fits viewport ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let googleRequests = 0;
    let legacyRequests = 0;
    page.on('request', (request) => {
      if (request.url().includes('/api/booking')) legacyRequests++;
    });
    await page.route('https://calendar.google.com/**', async (route) => {
      googleRequests++;
      await route.fulfill({
        contentType: 'text/html',
        body: '<html><body>Google booking</body></html>',
      });
    });
    await page.goto('/');
    const reject = page.locator('[data-cookie-reject]');
    if (await reject.isVisible()) await reject.click();
    const dialog = page.locator('.booking-dialog');
    const frame = dialog.locator('iframe');
    await expect(frame).not.toHaveAttribute('src');
    expect(googleRequests).toBe(0);
    const trigger = page.locator('[data-booking-open]:visible').first();
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(frame).toHaveAttribute('src', /calendar.google.com.*gv=true/);
    await expect(page.frameLocator('.booking-frame').locator('body')).toContainText(
      'Google booking',
    );
    const bounds = await dialog.boundingBox();
    expect(bounds!.width).toBeLessThanOrEqual(Math.min(1040, width));
    expect(bounds!.height).toBeLessThanOrEqual(900);
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(dialog.locator('footer a')).toHaveAttribute('target', '_blank');
    await dialog.locator('[data-booking-close]').click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.style.overflow)).not.toBe('hidden');
    await trigger.click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(legacyRequests).toBe(0);
  });
}
