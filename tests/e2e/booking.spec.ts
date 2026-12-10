import { expect, test } from '@playwright/test';

test('pricing variants open the matching booking service', async ({ page }) => {
  await page.goto('/oferta');
  const reject = page.locator('[data-cookie-reject]');
  if (await reject.isVisible()) await reject.click();
  const dialog = page.locator('.booking-dialog');
  for (const service of ['pregnancy', 'pregnancy_meal', 'pregnancy_package', 'parents', 'parents_meal', 'adults', 'adults_meal', 'adults_package']) {
    const trigger = page.locator(`[data-booking-service="${service}"]`).first();
    await trigger.locator('strong').click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(`input[name="bookingService"][value="${service}"]`)).toBeChecked();
    await expect(dialog.locator('[data-booking-group]')).toHaveValue(service.split('_')[0]!);
    await dialog.locator('[data-booking-close]').click();
    await expect(trigger).toBeFocused();
  }
});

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
      expect(await dialog.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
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

test('paid consultation redirects to status and waits for verified payment', async ({ page }) => {
  await page.route('**/api/booking/availability?*', (route) =>
    route.fulfill({ json: { times: ['09:00'] } }),
  );
  let submitted: Record<string, unknown> | undefined;
  await page.route('**/api/booking', async (route) => {
    submitted = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      json: { redirect: `/rezerwacja/status?token=${submitted!.accessToken}` },
    });
  });
  let status = 'pending';
  await page.route('**/api/booking/status?*', (route) =>
    route.fulfill({
      json: {
        id: 'test-booking',
        status,
        label: 'Dla rodziców — jednorazowa konsultacja',
        total: 20000,
        date: '2030-01-10',
        time: '09:00',
        timeZone: 'Europe/Warsaw',
        expiresAt: new Date(Date.now() + 1200000).toISOString(),
        paymentUrl: null,
      },
    }),
  );
  await page.goto('/');
  const reject = page.locator('[data-cookie-reject]');
  if (await reject.isVisible()) await reject.click();
  await page.locator('[data-booking-open]:visible').first().click();
  const dialog = page.locator('.booking-dialog');
  await dialog.locator('[data-booking-group]').selectOption('parents');
  await dialog.locator('[data-date]:not(:disabled)').first().click();
  await dialog.locator('[data-time]').first().click();
  await dialog.locator('[name=name]').fill('Anna');
  await dialog.locator('[name=email]').fill('anna@example.test');
  await dialog.locator('[name=privacyAccepted]').check();
  await dialog.locator('[name=termsAccepted]').check();
  await expect(dialog.locator('[data-booking-submit]')).toHaveText('Rezerwuję i płacę 200 zł');
  await dialog.locator('[data-booking-submit]').click();
  await expect(page).toHaveURL(/\/rezerwacja\/status\?token=[a-f0-9]{64}/);
  expect(submitted).toMatchObject({ service: 'parents', termsAccepted: true });
  expect(submitted).not.toHaveProperty('total');
  await expect(page.locator('[data-payment-message]')).toContainText('wstępnie zablokowany');
  status = 'confirmed';
  await page.locator('[data-payment-refresh]').click();
  await expect(page.locator('[data-payment-message]')).toContainText('Wizyta jest potwierdzona');
});
