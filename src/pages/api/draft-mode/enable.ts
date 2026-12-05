import type {APIRoute} from 'astro';
import {validatePreviewUrl} from '@sanity/preview-url-secret';
import {getSanityClient} from '../../../lib/sanity';
import {createPreviewSession, previewCookie, previewMaxAge, previewToken} from '../../../lib/server/homepage-preview';

export const GET: APIRoute = async ({request, cookies, redirect, url}) => {
  if (!previewToken()) return new Response('Podgląd wymaga SANITY_READ_TOKEN na serwerze.', {status: 503});
  try {
    const {isValid, studioPreviewPerspective} = await validatePreviewUrl(getSanityClient(true), request.url);
    if (!isValid) return new Response('Nieprawidłowy lub wygasły link podglądu.', {status: 401});
    const secure = url.protocol === 'https:';
    cookies.set(previewCookie, createPreviewSession(), {
      path: '/', httpOnly: true, secure, sameSite: secure ? 'none' : 'lax',
      partitioned: secure, maxAge: previewMaxAge,
    });
    cookies.set('sanity_preview_perspective', studioPreviewPerspective === 'published' ? 'published' : 'drafts', {
      path: '/', httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', partitioned: secure, maxAge: previewMaxAge,
    });
    // This preview grants access to the homepage only; never trust a redirect from the URL.
    return redirect('/', 307);
  } catch {
    return new Response('Nie udało się potwierdzić dostępu do podglądu.', {status: 401});
  }
};
