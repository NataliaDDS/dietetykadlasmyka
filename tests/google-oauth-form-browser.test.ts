import { it, expect, vi } from 'vitest';
import { chromium } from '@playwright/test';
import type { APIContext, MiddlewareHandler } from 'astro';
import { setupPage } from '../src/pages/api/google-calendar/connect';
import { onRequest } from '../src/middleware';
vi.mock('astro:middleware', () => ({ defineMiddleware: (handler: MiddlewareHandler) => handler }));

it('preserves browser Origin on the setup form through middleware and hides callback referrers', async () => {
  const origin = 'https://dietetykadlasmyka.pl';
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    let submittedOrigin: string | undefined;
    await page.route(`${origin}/**`, async (route) => {
      const request = route.request();
      if (request.method() === 'POST') {
        submittedOrigin = request.headers().origin;
        await route.fulfill({ status: 200, contentType: 'text/plain', body: 'received' });
        return;
      }
      const url = new URL(request.url());
      const response = await onRequest({ url } as APIContext, async () => setupPage());
      if (!response) throw new Error('Missing middleware response');
      expect(response.headers.get('Referrer-Policy')).toBe('same-origin');
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    });
    await page.goto(`${origin}/api/google-calendar/connect`);
    await page.getByLabel('Klucz konfiguracji').fill('test-only-invalid-key');
    await Promise.all([
      page.waitForURL('**/api/google-calendar/connect', { waitUntil: 'load' }),
      page.getByRole('button', { name: 'Połącz z Google' }).click(),
    ]);
    await page.getByText('received').waitFor();
    expect(submittedOrigin).toBe(origin);
    const callback = await onRequest(
      { url: new URL(`${origin}/api/google-calendar/callback?code=example`) } as APIContext,
      async () =>
        new Response(null, { status: 303, headers: { Location: '/api/google-calendar/connect' } }),
    );
    if (!callback) throw new Error('Missing callback response');
    expect(callback.headers.get('Referrer-Policy')).toBe('no-referrer');
  } finally {
    await browser.close();
  }
});
