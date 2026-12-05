import type {APIRoute} from 'astro';
import {isHomepagePreview, previewCookie, previewMaxAge} from '../../../lib/server/homepage-preview';
export const GET: APIRoute = ({cookies, url, redirect}) => {
  if (!isHomepagePreview(cookies.get(previewCookie)?.value)) return new Response('Unauthorized', {status: 401});
  const perspective = url.searchParams.get('perspective');
  if (perspective !== 'drafts' && perspective !== 'published') return new Response('Invalid perspective', {status: 400});
  const secure = url.protocol === 'https:';
  cookies.set('sanity_preview_perspective', perspective, {
    path: '/', httpOnly: true, secure, sameSite: secure ? 'none' : 'lax', partitioned: secure, maxAge: previewMaxAge,
  });
  return redirect('/', 303);
};
