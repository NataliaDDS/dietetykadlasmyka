import { expect, test } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`Custom booking stays compact without Google embed at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    let googleRequests = 0;
    page.on('request', (request) => {
      if (request.url().startsWith('https://calendar.google.com/')) googleRequests++;
    });
    await page.route('**/api/booking/availability?*', (route) =>
      route.fulfill({
        json: {
          times: Array.from(
            { length: 32 },
            (_, i) =>
              String(9 + Math.floor(i / 4)).padStart(2, '0') +
              ':' +
              String((i % 4) * 15).padStart(2, '0'),
          ),
        },
      }),
    );
    await page.goto('/');
    const reject = page.locator('[data-cookie-reject]');
    if (await reject.isVisible()) await reject.click();
    const trigger = page.locator('[data-booking-open]:visible').first();
    await trigger.click();
    const dialog = page.locator('.booking-dialog');
    await expect(dialog).toBeVisible();
    const bounds = await dialog.boundingBox();
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(768);
    if (width > 1100) {
      expect(await dialog.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    }
    await expect(dialog.locator('iframe')).toHaveCount(0);
    await dialog.locator('[data-booking-group]').selectOption('parents');
    await expect(dialog.locator('[data-service-group]:visible')).toHaveCount(2);
    await dialog.locator('[name=bookingService][value=parents_meal]').check();
    await expect(dialog.locator('[data-service-summary]')).toContainText('45 min · 379 zł');
    await dialog.locator('[data-date]:not(:disabled)').first().click();
    await dialog.locator('[data-time]').first().click();
    await expect(dialog.locator('[data-booking-summary]')).toContainText('45 min · 379 zł');
    await dialog.locator('[data-change-time]').click();
    await expect(dialog.locator('[data-time-section]')).toBeVisible();
    await dialog.locator('[data-booking-group]').selectOption('adults');
    await dialog.locator('[name=bookingService][value=adults_package]').check();
    await expect(dialog.locator('[data-service-summary]')).toContainText('860 zł');
    await expect(dialog.locator('[data-booking-form]')).toBeHidden();
    await dialog.locator('[data-booking-group]').selectOption('intro');
    await dialog.locator('[data-date]:not(:disabled)').first().click();
    await expect(dialog.locator('[data-time]')).toHaveCount(32);
    expect(
      await dialog.locator('.time-options').evaluate((el) => el.clientHeight),
    ).toBeLessThanOrEqual(190);
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await dialog.locator('[data-time]').last().click();
    await expect(dialog.locator('[data-booking-form]')).toBeVisible();
    await expect(dialog.locator('[data-booking-summary]')).toContainText('16:45');
    await dialog.locator('[data-booking-close]').click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(googleRequests).toBe(0);
  });
}
