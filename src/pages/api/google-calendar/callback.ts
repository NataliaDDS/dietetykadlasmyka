import type { APIRoute } from 'astro';
import { completeOAuth, oauthCookie, setupPath } from '../../../lib/server/google-oauth';

export const GET: APIRoute = async ({ url, cookies }) => {
  try {
    await completeOAuth(url, cookies.get(oauthCookie)?.value);
    cookies.delete(oauthCookie, { path: '/' });
    // Strip the code from the URL before showing a result; no tokens in the browser.
    return new Response(null, {
      status: 303,
      headers: {
        Location: setupPath + '?result=connected',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch {
    cookies.delete(oauthCookie, { path: '/' });
    return new Response(null, {
      status: 303,
      headers: {
        Location: setupPath + '?result=failed',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  }
};
