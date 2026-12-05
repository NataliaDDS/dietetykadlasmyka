import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {APIContext} from 'astro';
import {createPreviewSession, isHomepagePreview, previewMaxAge} from '../src/lib/server/homepage-preview';
import {GET} from '../src/pages/api/draft-mode/enable';

const validate = vi.hoisted(() => vi.fn());
vi.mock('@sanity/preview-url-secret', () => ({validatePreviewUrl: validate}));
vi.mock('../src/lib/sanity', () => ({getSanityClient: () => ({})}));
beforeEach(() => {vi.stubEnv('SANITY_READ_TOKEN', 'test-server-secret'); validate.mockReset();});
afterEach(() => vi.unstubAllEnvs());

function context() {
  const url = new URL('https://example.test/api/draft-mode/enable?redirectTo=https://evil.test');
  return {url, request: new Request(url), cookies: {set: vi.fn()},
    redirect: (location: string, status: number) => new Response(null, {status, headers: {location}}),
  };
}
describe('homepage preview access', () => {
  it('accepts a signed session but rejects forgery, expiration and a changed signing key', () => {
    const now = 100000;
    const cookie = createPreviewSession(now);
    expect(isHomepagePreview(cookie, now)).toBe(true);
    expect(isHomepagePreview('true', now)).toBe(false);
    expect(isHomepagePreview(cookie + 'a', now)).toBe(false);
    expect(isHomepagePreview(cookie, now + previewMaxAge * 1000)).toBe(false);
    vi.stubEnv('SANITY_READ_TOKEN', 'another-token');
    expect(isHomepagePreview(cookie, now)).toBe(false);
  });
  it('fails closed without server credentials', async () => {
    vi.stubEnv('SANITY_READ_TOKEN', '');
    const ctx = context();
    expect((await GET(ctx as unknown as APIContext)).status).toBe(503);
    expect(ctx.cookies.set).not.toHaveBeenCalled();
    expect(validate).not.toHaveBeenCalled();
  });
  it('rejects invalid Presentation links without setting a session', async () => {
    validate.mockResolvedValue({isValid: false});
    const ctx = context();
    expect((await GET(ctx as unknown as APIContext)).status).toBe(401);
    expect(ctx.cookies.set).not.toHaveBeenCalled();
  });
  it('sets a protected iframe session and confines redirects to the homepage', async () => {
    validate.mockResolvedValue({isValid: true, redirectTo: 'https://evil.test'});
    const ctx = context();
    const response = await GET(ctx as unknown as APIContext);
    expect(response.headers.get('location')).toBe('/');
    expect(ctx.cookies.set).toHaveBeenCalledWith('sanity_homepage_preview', expect.any(String),
      expect.objectContaining({httpOnly: true, secure: true, sameSite: 'none', partitioned: true}));
    expect(isHomepagePreview(ctx.cookies.set.mock.calls[0][1])).toBe(true);
  });
});
