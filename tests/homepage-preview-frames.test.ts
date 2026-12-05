import {expect, it} from 'vitest';
import {chromium} from 'playwright';
import {previewFramePolicy, studioOrigin} from '../src/lib/server/homepage-preview';

it('allows Dashboard > Studio > preview but blocks an unrelated ancestor', async () => {
  const browser = await chromium.launch();
  try {
    for (const [parent, allowed] of [['https://www.sanity.io', true], ['https://untrusted.example', false]] as const) {
      const page = await browser.newPage();
      await page.route('**/*', route => {
        const origin = new URL(route.request().url()).origin;
        if (origin === parent) return route.fulfill({contentType: 'text/html', body: `<iframe src="${studioOrigin}/"></iframe>`});
        if (origin === studioOrigin) return route.fulfill({contentType: 'text/html', body: '<iframe src="https://preview.example/"></iframe>'});
        return route.fulfill({contentType: 'text/html', headers: {'Content-Security-Policy': previewFramePolicy}, body: '<h1>Preview content</h1>'});
      });
      await page.goto(parent);
      const content = page.frameLocator('iframe').frameLocator('iframe').locator('h1');
      if (allowed) await content.waitFor({state: 'visible'});
      else {await page.waitForTimeout(300); expect(await content.count()).toBe(0);}
      await page.close();
    }
  } finally {await browser.close();}
});
