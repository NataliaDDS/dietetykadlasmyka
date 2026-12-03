import { setTimeout as delay } from 'node:timers/promises';

const site = new URL(process.env.SITE_URL || 'https://dietetykadlasmyka.pl');
const attempts = Number(process.env.DEPLOY_CHECK_ATTEMPTS || 12);
async function check() {
  for (const pathname of ['/', '/oferta']) {
    const url = new URL(pathname, site);
    url.searchParams.set('deploy-check', String(Date.now()));
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'Cache-Control': 'no-cache' } });
    if (!response.ok) throw new Error(`${pathname}: HTTP ${response.status}`);
    const html = await response.text();
    const assets = [...new Set([...html.matchAll(/(?:href|src)=["']([^"']+\.(?:css|js)(?:\?[^"']*)?)["']/g)].map((match) => match[1]))]
      .map((asset) => new URL(asset, site)).filter((asset) => asset.origin === site.origin && asset.pathname.startsWith('/_astro/'));
    if (!assets.some((asset) => asset.pathname.endsWith('.css'))) throw new Error(`${pathname}: no CSS assets found`);
    for (const asset of assets) {
      const result = await fetch(asset, { signal: AbortSignal.timeout(15000) });
      const type = result.headers.get('content-type') || '';
      await result.body?.cancel();
      const expected = asset.pathname.endsWith('.css') ? /text\/css/i : /(?:javascript|ecmascript)/i;
      if (!result.ok || !expected.test(type)) throw new Error(`${asset.pathname}: HTTP ${result.status}, MIME ${type}`);
    }
    console.log(`OK ${pathname}: ${assets.length} CSS/JS assets`);
  }
}
for (let attempt = 1; attempt <= attempts; attempt++) {
  try { await check(); break; }
  catch (error) {
    console.error(`Attempt ${attempt}/${attempts}: ${error.message}`);
    if (attempt === attempts) process.exitCode = 1;
    else await delay(10000);
  }
}
