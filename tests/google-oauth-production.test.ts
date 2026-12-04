import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import type { APIContext } from 'astro';
import { POST, GET } from '../src/pages/api/google-calendar/connect';
import {
  beginOAuth,
  completeOAuth,
  storedRefreshToken,
  setupKeyValid,
  productionSettings,
} from '../src/lib/server/google-oauth';

type Doc = { _id: string; _rev: string; payload?: string; used?: boolean };
const store = vi.hoisted(() => ({ docs: new Map<string, Doc>(), revision: 0 }));
vi.mock('../src/lib/server/shop-storage', async (original) => ({
  ...(await original<typeof import('../src/lib/server/shop-storage')>()),
  privateOrdersClient: async () => ({
    createOrReplace: async (doc: Doc) => {
      store.docs.set(doc._id, { ...doc, _rev: String(++store.revision) });
    },
    getDocument: async (id: string) => store.docs.get(id),
    patch: (id: string) => {
      let revision: string, values: Partial<Doc>, unset: string[];
      const patch = {
        ifRevisionId: (value: string) => {
          revision = value;
          return patch;
        },
        set: (value: Partial<Doc>) => {
          values = value;
          return patch;
        },
        unset: (value: string[]) => {
          unset = value;
          return patch;
        },
        commit: async () => {
          const doc = store.docs.get(id)!;
          if (doc._rev !== revision) throw new Error('conflict');
          const updated = { ...doc, ...values, _rev: String(++store.revision) };
          if (unset.includes('payload')) delete updated.payload;
          store.docs.set(id, updated);
        },
      };
      return patch;
    },
  }),
}));

beforeEach(() => {
  store.docs.clear();
  for (const [key, value] of Object.entries({
    SITE_URL: 'https://dietetykadlasmyka.pl',
    GOOGLE_OAUTH_STORAGE: 'sanity',
    GOOGLE_OAUTH_CLIENT_ID: 'client',
    GOOGLE_OAUTH_CLIENT_SECRET: 'secret',
    GOOGLE_OAUTH_OWNER_EMAIL: 'owner@example.test',
    GOOGLE_CALENDAR_ID: 'owner@example.test',
    GOOGLE_OAUTH_SETUP_KEY: 'a'.repeat(64),
    SANITY_ORDERS_ENCRYPTION_KEY: 'b'.repeat(64),
  }))
    vi.stubEnv(key, value);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function provider(
  email = 'owner@example.test',
  scopes = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy',
) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/token')) {
      expect((init?.body as URLSearchParams).get('redirect_uri')).toBe(
        'https://dietetykadlasmyka.pl/api/google-calendar/callback',
      );
      expect((init?.body as URLSearchParams).get('code_verifier')).toBeTruthy();
      return Response.json({
        access_token: 'access',
        refresh_token: 'private-refresh',
        scope: scopes,
      });
    }
    if (url.endsWith('/userinfo')) return Response.json({ email, email_verified: true });
    return Response.json({ calendars: { 'owner@example.test': { busy: [] } } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
async function flow() {
  const started = await beginOAuth();
  const auth = new URL(started.url);
  const callback = new URL(productionSettings().redirectUri);
  callback.searchParams.set('state', auth.searchParams.get('state')!);
  callback.searchParams.set('code', 'one-time-code');
  return { ...started, auth, callback };
}

describe('production Google OAuth', () => {
  it('protects the setup route against unauthenticated and cross-origin writes and sets a secure cookie', async () => {
    const cookies = { set: vi.fn() };
    const context = (key: string, origin = 'https://dietetykadlasmyka.pl') =>
      ({
        request: new Request('https://dietetykadlasmyka.pl/api/google-calendar/connect', {
          method: 'POST',
          headers: { Origin: origin },
          body: new URLSearchParams({ key }),
        }),
        cookies,
      }) as unknown as APIContext;
    expect((await POST(context('wrong'))).status).toBe(403);
    expect((await POST(context('a'.repeat(64), 'https://attacker.example'))).status).toBe(403);
    expect((await POST(context('a'.repeat(3000)))).status).toBe(413);
    expect(store.docs.size).toBe(0);
    const response = await POST(context('a'.repeat(64)));
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toMatch(/^https:\/\/accounts.google.com\//);
    expect(cookies.set).toHaveBeenCalledWith(
      '__Host-google-calendar-setup',
      expect.any(String),
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 600,
      }),
    );
    const page = await GET({
      url: new URL('https://dietetykadlasmyka.pl/api/google-calendar/connect'),
    } as APIContext);
    expect(page.headers.get('Cache-Control')).toBe('no-store');
    expect(page.headers.get('Content-Security-Policy')).toContain('https://accounts.google.com');
    expect(await page.text()).not.toContain('a'.repeat(64));
  });
  it('uses HTTPS and persists encrypted credentials across module instances', async () => {
    provider();
    expect(setupKeyValid('wrong')).toBe(false);
    expect(setupKeyValid('a'.repeat(64))).toBe(true);
    const started = await flow();
    expect(started.auth.searchParams.get('redirect_uri')).toBe(
      'https://dietetykadlasmyka.pl/api/google-calendar/callback',
    );
    expect(started.auth.searchParams.get('code_challenge_method')).toBe('S256');
    await completeOAuth(started.callback, started.browser);
    expect(JSON.stringify([...store.docs.values()])).not.toContain('private-refresh');
    expect(store.docs.get('integration.googleCalendarAttempt')?.payload).toBeUndefined();
    await expect(storedRefreshToken()).resolves.toBe('private-refresh');
    vi.resetModules();
    const restarted = await import('../src/lib/server/google-oauth');
    await expect(restarted.storedRefreshToken()).resolves.toBe('private-refresh');
    vi.stubEnv('GOOGLE_OAUTH_SETUP_KEY', '');
    expect(setupKeyValid('a'.repeat(64))).toBe(false);
    await expect(storedRefreshToken()).resolves.toBe('private-refresh');
    vi.stubEnv('GOOGLE_CALENDAR_ID', 'other@example.test');
    await expect(storedRefreshToken()).rejects.toThrow('configuration changed');
  });
  it('rejects wrong state, browser binding, expiry and replay before token exchange', async () => {
    const fetchMock = provider();
    const started = await flow();
    await expect(completeOAuth(started.callback, undefined)).rejects.toThrow();
    await expect(completeOAuth(started.callback, 'wrong-browser')).rejects.toThrow();
    const wrong = new URL(started.callback);
    wrong.searchParams.set('state', 'wrong');
    await expect(completeOAuth(wrong, started.browser)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
    await completeOAuth(started.callback, started.browser);
    fetchMock.mockClear();
    await expect(completeOAuth(started.callback, started.browser)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
    const expired = await flow();
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 601_000);
    await expect(completeOAuth(expired.callback, expired.browser)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('rejects another identity and missing consent without replacing an existing connection', async () => {
    provider();
    const initial = await flow();
    await completeOAuth(initial.callback, initial.browser);
    const saved = store.docs.get('integration.googleCalendar');
    provider('attacker@example.test');
    const wrong = await flow();
    await expect(completeOAuth(wrong.callback, wrong.browser)).rejects.toThrow('właściciela');
    expect(store.docs.get('integration.googleCalendar')).toEqual(saved);
    provider('owner@example.test', 'openid email');
    const partial = await flow();
    await expect(completeOAuth(partial.callback, partial.browser)).rejects.toThrow('uprawnienia');
    expect(store.docs.get('integration.googleCalendar')).toEqual(saved);
    const denied = await flow();
    denied.callback.searchParams.set('error', 'access_denied');
    const fetchMock = provider();
    await expect(completeOAuth(denied.callback, denied.browser)).rejects.toThrow('zgody');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.docs.get('integration.googleCalendar')).toEqual(saved);
  });
  it('rejects HTTP configuration and consumes a callback once under concurrent requests', async () => {
    vi.stubEnv('SITE_URL', 'http://localhost:4321');
    expect(productionSettings).toThrow('HTTPS');
    vi.stubEnv('SITE_URL', 'https://dietetykadlasmyka.pl');
    const fetchMock = provider();
    const started = await flow();
    const results = await Promise.allSettled([
      completeOAuth(started.callback, started.browser),
      completeOAuth(started.callback, started.browser),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/token'))).toHaveLength(1);
  });
});
