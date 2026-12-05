// Run with: cd studio && npx sanity exec ../scripts/verify-homepage-preview.ts --with-user-token
// The CLI credential stays in memory and is used only by the temporary local server.
import {getCliClient} from 'sanity/cli';
import {spawn} from 'node:child_process';
import {createHmac} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const token = getCliClient({apiVersion: '2026-11-05'}).config().token;
assert(token, 'Authenticated Sanity CLI required');
const origin = 'http://localhost:4447';
const root = fileURLToPath(new URL('../', import.meta.url));
const server = spawn(process.execPath, ['dist/server/entry.mjs'], {
  cwd: root, stdio: 'ignore',
  env: {...process.env, HOST: '127.0.0.1', PORT: '4447', SITE_URL: origin,
    SANITY_READ_TOKEN: token, APP_ENV: 'production', DEMO_CATALOG: 'false'},
});
let browser;
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(origin)).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  browser = await chromium.launch();
  const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const published = await page.goto(origin);
  assert.equal(published?.status(), 200);
  assert.equal(await page.locator('.preview-exit').count(), 0);
  assert.equal(await page.locator('[data-sanity]').count(), 0);
  const rejected = await page.request.get(`${origin}/api/draft-mode/enable?sanity-preview-secret=invalid`);
  assert.equal(rejected.status(), 401);
  const expires = String(Date.now() + 3600000);
  const value = `${expires}.${createHmac('sha256', token).update(`homepage:${expires}`).digest('hex')}`;
  await page.context().addCookies([{name: 'sanity_homepage_preview', value, url: origin, httpOnly: true}]);
  const preview = await page.goto(origin);
  assert.equal(preview?.status(), 200);
  assert.equal(preview?.headers()['cache-control'], 'private, no-store');
  assert.equal(preview?.headers()['x-robots-tag'], 'noindex, nofollow');
  assert(!preview?.headers()['x-frame-options']);
  assert.equal(await page.locator('.preview-exit').count(), 1);
  assert((await page.locator('[data-sanity]').count()) > 10);
  assert.equal(await page.locator('#filozofia .feature').count(), 4);
  await page.waitForTimeout(1500);
  assert.equal(errors.length, 0, errors.join('\n'));
  await page.screenshot({path: `${root}/artifacts/homepage-presentation-preview.png`});
  const unrelated = await page.goto(`${origin}/oferta`);
  assert.equal(await page.locator('.preview-exit').count(), 0);
  assert.equal(unrelated?.headers()['x-frame-options'], 'DENY');
  await page.goto(`${origin}/api/draft-mode/disable`);
  assert.equal(await page.locator('.preview-exit').count(), 0);
  console.log('PASS: live draft rendering, overlay annotations, access rejection, cache isolation, homepage scope and exit');
} finally {
  await browser?.close();
  server.kill();
}
