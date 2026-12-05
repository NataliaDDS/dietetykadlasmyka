import { defineMiddleware } from 'astro:middleware';
import { session } from './lib/server/security';
import { usesSanityOrders } from './lib/server/shop-storage';
import {isHomepagePreview, previewCookie, studioOrigin} from './lib/server/homepage-preview';
export const onRequest = defineMiddleware(async (context, next) => {
  const preview = context.url.pathname === '/' && isHomepagePreview(context.cookies.get(previewCookie)?.value);
  context.locals.homepagePreview = preview;
  if (context.url.pathname.startsWith('/admin') && usesSanityOrders())
    return context.redirect('/admin');
  if (context.url.pathname.startsWith('/admin') && context.url.pathname !== '/admin/login') {
    const user = await session(context.cookies.get('tc_admin')?.value);
    if (!user) return context.redirect('/admin/login');
  }
  const response = await next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  // Keep the setup form's same-origin POST verifiable. The OAuth callback
  // continues to suppress referrers so its authorization code cannot leak.
  response.headers.set(
    'Referrer-Policy',
    context.url.pathname === '/api/google-calendar/connect' ? 'same-origin' : 'no-referrer',
  );
  const presentationRoute = context.url.pathname === '/' || context.url.pathname.startsWith('/api/draft-mode/');
  if (presentationRoute) {
    response.headers.delete('X-Frame-Options');
    response.headers.set('Content-Security-Policy', `frame-ancestors 'self' ${studioOrigin} http://localhost:3333`);
  } else response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (preview) {
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.append('Vary', 'Cookie');
  } else if (context.url.pathname.startsWith('/_astro/')) {
    response.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (/^\/(admin|api|pobierz|zamowienie)/.test(context.url.pathname)) {
    response.headers.set('Cache-Control', 'no-store');
  } else {
    response.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  }
  return response;
});
