import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHash, sign, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  createTpayTransaction,
  parseTpayNotification,
  validTpayPaymentUrl,
  verifyTpaySignature,
} from '../src/lib/server/tpay';

beforeEach(() => {
  vi.stubEnv('TPAY_ENVIRONMENT', 'production');
  vi.stubEnv('TPAY_MERCHANT_ID', '123');
  vi.stubEnv('TPAY_SECURITY_CODE', 'security-code');
  vi.stubEnv('TPAY_CLIENT_ID', 'id');
  vi.stubEnv('TPAY_CLIENT_SECRET', 'secret');
  vi.stubEnv('SITE_URL', 'https://shop.example.test');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
function notification(overrides = {}) {
  const data = {
    id: '123',
    tr_id: 'TR-TEST',
    tr_crc: `order.${'a'.repeat(64)}`,
    tr_amount: '10.00',
    tr_paid: '10.00',
    tr_status: 'true',
    tr_error: 'none',
    test_mode: '0',
    ...overrides,
  };
  const md5sum = createHash('md5')
    .update(data.id + data.tr_id + data.tr_amount + data.tr_crc + 'security-code')
    .digest('hex');
  return new URLSearchParams({ ...data, md5sum }).toString();
}
it('validates merchant, checksum, environment, currency and strict amounts', () => {
  expect(parseTpayNotification(notification()).amount).toBe(1000);
  expect(parseTpayNotification(notification({ tr_crc: `booking.${'b'.repeat(64)}` })).orderId).toBe(`booking.${'b'.repeat(64)}`);
  for (const changes of [
    { id: '999' },
    { test_mode: '1' },
    { tr_currency: 'EUR' },
    { tr_paid: '1e3' },
    { tr_status: 'false' },
  ])
    expect(() => parseTpayNotification(notification(changes))).toThrow();
  expect(() =>
    parseTpayNotification(notification().replace('tr_amount=10.00', 'tr_amount=90.00')),
  ).toThrow();
  expect(() => parseTpayNotification(notification() + '&tr_paid=10.00')).toThrow();
});
it('rejects missing signatures and hostile certificate URLs without fetching', async () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  await expect(verifyTpaySignature('body', null)).rejects.toThrow();
  for (const x5u of [
    'https://secure.tpay.com.evil.test/x509/a.pem',
    'https://secure.tpay.com@evil.test/x509/a.pem',
    'http://secure.tpay.com/x509/a.pem',
    'https://secure.tpay.com/elsewhere.pem',
  ]) {
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', x5u })).toString('base64url');
    await expect(verifyTpaySignature('body', `${header}..AA`)).rejects.toThrow();
  }
  expect(fetcher).not.toHaveBeenCalled();
});
it('restricts payer redirects to the exact Tpay host', () => {
  expect(validTpayPaymentUrl('https://secure.tpay.com/abc')).toBe(true);
  expect(validTpayPaymentUrl('https://secure.tpay.com.evil.test/abc')).toBe(false);
  expect(validTpayPaymentUrl('https://user@secure.tpay.com/abc')).toBe(false);
});
it('verifies a real RSA signature and certificate chain and rejects a tampered body', async () => {
  const fixture = (name: string) =>
    readFileSync(new URL(`./fixtures/tpay/${name}.pem`, import.meta.url), 'utf8');
  const signer = fixture('test-signer');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.parse(new X509Certificate(signer).validFrom) + 3600000);
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (url: string) =>
        new Response(url.endsWith('tpay-jws-root.pem') ? fixture('test-root') : signer),
    ),
  );
  const body = notification();
  const header = Buffer.from(
    JSON.stringify({ alg: 'RS256', x5u: 'https://secure.tpay.com/x509/test-signer.pem' }),
  ).toString('base64url');
  const signature = sign(
    'RSA-SHA256',
    Buffer.from(`${header}.${Buffer.from(body).toString('base64url')}`),
    fixture('test-signer-key'),
  ).toString('base64url');
  await expect(verifyTpaySignature(body, `${header}..${signature}`)).resolves.toBeUndefined();
  await expect(
    verifyTpaySignature(body + '&changed=true', `${header}..${signature}`),
  ).rejects.toThrow();
  const invalidHeader = Buffer.from(
    JSON.stringify({ alg: 'HS256', x5u: 'https://secure.tpay.com/x509/test-signer.pem' }),
  ).toString('base64url');
  await expect(verifyTpaySignature(body, `${invalidHeader}..${signature}`)).rejects.toThrow();
});
it.each([undefined, 'booking'] as const)('registers the server amount and callbacks for %s without retrying a failed POST', async (purpose) => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ access_token: 'bearer', token_type: 'Bearer' }))
    .mockRejectedValueOnce(new Error('timeout'));
  vi.stubGlobal('fetch', fetcher);
  await expect(
    createTpayTransaction({
      orderId: 'order.test',
      total: 1234,
      name: 'Test',
      email: 'test@example.test',
      accessToken: 'access',
      purpose,
    }),
  ).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledTimes(2);
  const body = JSON.parse(fetcher.mock.calls[1]![1].body);
  expect(body.amount).toBe(12.34);
  expect(body.hiddenDescription).toBe('order.test');
  expect(body.callbacks.notification.url).toBe('https://shop.example.test/api/tpay/notify');
  expect(body.callbacks.payerUrls.success).toBe(`https://shop.example.test/${purpose === 'booking' ? 'rezerwacja/status' : 'zamowienie/sukces'}?token=access`);
});
