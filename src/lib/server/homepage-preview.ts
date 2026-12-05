import {createHmac, timingSafeEqual} from 'node:crypto';
import {env} from './env';

export const previewCookie = 'sanity_homepage_preview';
export const studioOrigin = 'https://dietetyka-dla-smyka.sanity.studio';
// Dashboard wraps Studio in an additional iframe; CSP checks every ancestor.
export const previewFramePolicy = `frame-ancestors 'self' ${studioOrigin} https://sanity.io https://*.sanity.io http://localhost:3333`;
export const previewMaxAge = 60 * 60;
export function previewToken() {
  return env('SANITY_READ_TOKEN');
}
export function createPreviewSession(now = Date.now()) {
  const token = previewToken();
  if (!token) throw new Error('Missing SANITY_READ_TOKEN');
  const expires = String(now + previewMaxAge * 1000);
  return `${expires}.${createHmac('sha256', token).update(`homepage:${expires}`).digest('hex')}`;
}
export function isHomepagePreview(value: string | undefined, now = Date.now()) {
  const token = previewToken();
  if (!value || !token) return false;
  const [expires, signature, extra] = value.split('.');
  if (extra || !/^\d+$/.test(expires) || !/^[a-f0-9]{64}$/.test(signature || '')) return false;
  const remaining = Number(expires) - now;
  if (remaining <= 0 || remaining > previewMaxAge * 1000) return false;
  const expected = createHmac('sha256', token).update(`homepage:${expires}`).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
