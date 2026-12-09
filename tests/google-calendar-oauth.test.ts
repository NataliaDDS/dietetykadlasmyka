import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getGoogleBusy,
  createGoogleEvent,
  deleteGoogleEvent,
} from '../src/lib/server/google-calendar';
import { validState, updateEnv } from '../scripts/google-calendar-connect';

const start = new Date('2030-01-01T10:00:00Z');
const end = new Date('2030-01-01T11:00:00Z');
beforeEach(() => {
  vi.stubEnv('GOOGLE_OAUTH_STORAGE', 'env');
  vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_EMAIL', '');
  vi.stubEnv('GOOGLE_PRIVATE_KEY', '');
  vi.stubEnv('GOOGLE_CALENDAR_ID', 'owner@example.test');
  vi.stubEnv('GOOGLE_OAUTH_CLIENT_ID', 'client');
  vi.stubEnv('GOOGLE_OAUTH_CLIENT_SECRET', 'secret');
  vi.stubEnv('GOOGLE_OAUTH_REFRESH_TOKEN', crypto.randomUUID());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Google Calendar OAuth', () => {
  it('uses a complete service account without reading OAuth credentials from Sanity', async () => {
    const { generateKeyPairSync } = await import('node:crypto');
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_EMAIL', 'calendar@example.test');
    vi.stubEnv('GOOGLE_PRIVATE_KEY', privateKey as string);
    vi.stubEnv('GOOGLE_OAUTH_STORAGE', 'sanity');
    vi.stubEnv('GOOGLE_OAUTH_CLIENT_ID', '');
    vi.stubEnv('GOOGLE_OAUTH_CLIENT_SECRET', '');

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/token')) {
        const body = String(init?.body);
        expect(body).toContain('urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer');
        return Response.json({ access_token: 'service-account-token', expires_in: 3600 });
      }
      return Response.json({ calendars: { 'owner@example.test': { busy: [] } } });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(getGoogleBusy(start, end)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalled();
  });

  it('refreshes without a service account, reuses tokens and renews before expiry for reads and writes', async () => {
    vi.useFakeTimers();
    let refreshes = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/token')) {
        const body = init?.body as URLSearchParams;
        expect(body.get('grant_type')).toBe('refresh_token');
        expect(body.get('client_secret')).toBe('secret');
        expect(body.get('refresh_token')).toBe(process.env.GOOGLE_OAUTH_REFRESH_TOKEN);
        expect(body.has('assertion')).toBe(false);
        refreshes++;
        return Response.json({ access_token: `access-${refreshes}`, expires_in: 3600 });
      }
      expect((init?.headers as Record<string, string>).Authorization).toBe(
        `Bearer access-${refreshes}`,
      );
      if (url.endsWith('/freeBusy'))
        return Response.json({ calendars: { 'owner@example.test': { busy: [] } } });
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(getGoogleBusy(start, end)).resolves.toEqual([]);
    await createGoogleEvent({
      id: 'booking',
      name: 'Test',
      email: 'test@example.test',
      start: start.toISOString(),
      end: end.toISOString(),
      timeZone: 'Europe/Warsaw',
    });
    expect(refreshes).toBe(1);
    vi.advanceTimersByTime(3550_000);
    await deleteGoogleEvent('booking');
    expect(refreshes).toBe(2);
  });

  it('does not fall back to service credentials on incomplete OAuth or leak Google error details', async () => {
    vi.stubEnv('GOOGLE_OAUTH_CLIENT_SECRET', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(getGoogleBusy(start, end)).rejects.toThrow('OAuth configuration is incomplete');
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubEnv('GOOGLE_OAUTH_CLIENT_SECRET', 'secret');
    fetchMock.mockResolvedValue(
      Response.json({ error: 'invalid_grant', secret: 'private' }, { status: 400 }),
    );
    await expect(getGoogleBusy(start, end)).rejects.toThrow('Google token request failed (400).');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid callback states and safely updates only the selected env values', () => {
    expect(validState(null, 'expected')).toBe(false);
    expect(validState('different', 'expected')).toBe(false);
    expect(validState('expecteD', 'expected')).toBe(false);
    expect(validState('expected', 'expected')).toBe(true);
    const original = '# config\nOTHER="untouched"\nGOOGLE_OAUTH_CLIENT_ID=old\n';
    const updated = updateEnv(original, {
      GOOGLE_OAUTH_CLIENT_ID: 'new',
      GOOGLE_OAUTH_REFRESH_TOKEN: 'token$&',
    });
    expect(updated).toContain('OTHER="untouched"');
    expect(updated).toContain('GOOGLE_OAUTH_CLIENT_ID="new"');
    expect(updated).toContain('GOOGLE_OAUTH_REFRESH_TOKEN="token$&"');
    expect(updated).not.toContain('=old');
    expect(() => updateEnv(original, { GOOGLE_OAUTH_CLIENT_ID: 'bad\nOTHER=changed' })).toThrow();
  });
});
