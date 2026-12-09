import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import node from '@astrojs/node';
import netlify from '@astrojs/netlify';
import sanity from '@sanity/astro';
import { loadEnv } from 'vite';

const runtimeEnv = loadEnv(process.env.NODE_ENV || 'development', process.cwd(), '');
const sanityProjectId = runtimeEnv.PUBLIC_SANITY_PROJECT_ID || runtimeEnv.SANITY_PROJECT_ID;
const sanityDataset = runtimeEnv.PUBLIC_SANITY_DATASET || 'production';
if (!sanityProjectId || sanityProjectId === 'detached-project') {
  throw new Error('Missing valid PUBLIC_SANITY_PROJECT_ID. Refusing to build with a placeholder Sanity project.');
}

export default defineConfig({
  output: 'server',
  adapter: process.env.NETLIFY ? netlify() : node({ mode: 'standalone' }),
  site: process.env.SITE_URL || 'http://localhost:4321',
  security: {
    checkOrigin: true,
    // Trust only this site's host forwarded by the HTTPS hosting proxy.
    allowedDomains: [{ hostname: 'dietetykadlasmyka.pl' }, { hostname: 'www.dietetykadlasmyka.pl' }],
  },
  integrations: [
    sanity({
      projectId: sanityProjectId,
      dataset: sanityDataset,
      apiVersion: runtimeEnv.PUBLIC_SANITY_API_VERSION || '2026-11-05',
      useCdn: true,
    }),
  ],
  image: {
    remotePatterns: [{ protocol: 'https', hostname: 'cdn.sanity.io' }],
  },
  server: { host: '0.0.0.0', port: 4321 },
  vite: {
    // Include preview helpers in the SSR release: SEOHOST deploys the built app,
    // without reinstalling its managed node_modules directory on every upload.
    ssr: {noExternal: [/^@sanity\/preview-url-secret/, /^@sanity\/visual-editing/, /^@sanity\/uuid/]},
    // The preview-only visual editing bundle imports styled-components. Rolldown's
    // dependency scanner cannot resolve its named exports in the current package,
    // and a failed scan leaves the regular client runtime pending in dev.
    optimizeDeps: { exclude: ['@sanity/visual-editing', 'styled-components'] },
    plugins: [tailwindcss()],
    server: { strictPort: true },
  },
});
