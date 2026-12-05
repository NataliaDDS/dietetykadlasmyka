import { expect, test } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`Custom booking stays compact without Google embed at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let googleRequests = 0;
    page.on('request', request => {
      if (request.url().startsWith('https://calendar.google.com/')) googleRequests++;
    });
    await page.route('**/api/booking/availability?*', route => route.fulfill({
      json: { times: Array.from({ length: 32 }, (_, i) =>
        String(9 + Math.floor(i / 4)).padStart(2, '0') + ':' + String(i % 4 * 15).padStart(2, '0')) },
    }));
    await page.goto('/');
    const reject = page.locator('[data-cookie-reject]');
    if (await reject.isVisible()) await reject.click();
    const trigger = page.locator('[data-booking-open]:visible').first();
    await trigger.click();
    const dialog = page.locator('.booking-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('iframe')).toHaveCount(0);
    await dialog.locator('[name=bookingService][value=intro]').check();
    await dialog.locator('[data-date]:not(:disabled)').first().click();
    await expect(dialog.locator('[data-time]')).toHaveCount(32);
    expect(await dialog.locator('.time-options').evaluate(el => el.clientHeight)).toBeLessThanOrEqual(190);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await dialog.locator('[data-time]').last().click();
    await expect(dialog.locator('[data-booking-form]')).toBeVisible();
    await expect(dialog.locator('[data-booking-summary]')).toContainText('16:45');
    await dialog.locator('[data-booking-close]').click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(googleRequests).toBe(0);
  });
}
