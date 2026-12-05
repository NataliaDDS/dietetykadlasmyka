import type {APIRoute} from 'astro';
import {previewCookie} from '../../../lib/server/homepage-preview';
export const GET: APIRoute = ({cookies, redirect, url}) => {
  const secure = url.protocol === 'https:';
  cookies.delete(previewCookie, {path: '/', secure, sameSite: secure ? 'none' : 'lax', partitioned: secure});
  cookies.delete('sanity_preview_perspective', {path: '/', secure, sameSite: secure ? 'none' : 'lax', partitioned: secure});
  return redirect('/', 303);
};
