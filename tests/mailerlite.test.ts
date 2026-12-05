import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeNewsletter } from '../src/lib/server/mailerlite';

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubEnv('MAILERLITE_API_KEY', 'test-secret');
  vi.stubEnv('MAILERLITE_GROUP_ID', '123456789012345678');
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe('MailerLite newsletter', () => {
  it.each(['active', 'unconfirmed'])(
    'handles %s without forcing subscriber status',
    async (status) => {
      fetchMock.mockResolvedValue(Response.json({ data: { status } }));
      const result = await subscribeNewsletter({ name: 'Anna', email: 'anna@example.com' });
      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe('https://connect.mailerlite.com/api/subscribers');
      expect(JSON.parse(options.body)).toEqual({
        email: 'anna@example.com',
        fields: { name: 'Anna' },
        groups: ['123456789012345678'],
      });
      expect(result.message).toContain(status === 'active' ? 'zapisany' : 'potwierdź');
    },
  );

  it('rejects placeholder configuration before sending data', async () => {
    vi.stubEnv('MAILERLITE_API_KEY', 'twoj_klucz');
    await expect(
      subscribeNewsletter({ name: 'Anna', email: 'anna@example.com' }),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([401, 422, 429, 500])('does not report success or retry on HTTP %s', async (status) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockResolvedValue(Response.json({ message: 'private provider detail' }, { status }));
    await expect(
      subscribeNewsletter({ name: 'Anna', email: 'anna@example.com' }),
    ).rejects.toMatchObject({ status: status === 422 ? 422 : 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry after an uncertain network failure', async () => {
    fetchMock.mockRejectedValue(new Error('timeout'));
    await expect(
      subscribeNewsletter({ name: 'Anna', email: 'anna@example.com' }),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not report a suppressed subscriber as subscribed', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: { status: 'unsubscribed' } }));
    await expect(
      subscribeNewsletter({ name: 'Anna', email: 'anna@example.com' }),
    ).rejects.toMatchObject({ status: 503 });
  });
});
