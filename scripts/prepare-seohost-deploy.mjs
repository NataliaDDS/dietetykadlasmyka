import { cp, mkdir, writeFile, access } from 'node:fs/promises';

const release = '.work/seohost-release';
const restart = '.work/seohost-restart/tmp';
await access('dist/server/entry.mjs');
await access('dist/client/_astro');
// Fresh directory per CI run; never copy source, secrets or hosting configuration.
await mkdir(release, { recursive: true });
await cp('dist', `${release}/dist`, { recursive: true });
await cp('package.json', `${release}/package.json`);
await cp('package-lock.json', `${release}/package-lock.json`);
await mkdir(`${release}/scripts`, { recursive: true });
await cp('scripts/setup-google-oauth-db.mjs', `${release}/scripts/setup-google-oauth-db.mjs`);
await cp('scripts/setup-booking-payments-db.mjs', `${release}/scripts/setup-booking-payments-db.mjs`);
await mkdir(`${release}/drizzle-mariadb`, { recursive: true });
await cp('drizzle-mariadb/0002_real_trauma.sql', `${release}/drizzle-mariadb/0002_real_trauma.sql`);
await mkdir(restart, { recursive: true });
await writeFile(`${restart}/restart.txt`, `${process.env.GITHUB_SHA || 'local'} ${new Date().toISOString()}\n`);
