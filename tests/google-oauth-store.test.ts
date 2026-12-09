import { afterEach, expect, it, vi } from 'vitest';
import { seal, unseal } from '../src/lib/server/google-oauth-store';

afterEach(() => vi.unstubAllEnvs());

it('encrypts credentials without Sanity and binds ciphertext to its record', () => {
  vi.stubEnv('GOOGLE_OAUTH_ENCRYPTION_KEY', 'a'.repeat(64));
  vi.stubEnv('SANITY_ORDERS_ENCRYPTION_KEY', '');
  vi.stubEnv('SANITY_ORDERS_TOKEN', '');
  const secret = { refreshToken: 'secret-refresh-token' };
  const encrypted = seal(secret, 'connection');
  expect(encrypted).not.toContain(secret.refreshToken);
  expect(unseal(encrypted, 'connection')).toEqual(secret);
  expect(() => unseal(encrypted, 'attempt')).toThrow();
  vi.stubEnv('GOOGLE_OAUTH_ENCRYPTION_KEY', 'b'.repeat(64));
  expect(() => unseal(encrypted, 'connection')).toThrow();
});

it('can retain the existing encryption key without a Sanity client', () => {
  vi.stubEnv('GOOGLE_OAUTH_ENCRYPTION_KEY', '');
  vi.stubEnv('SANITY_ORDERS_ENCRYPTION_KEY', 'b'.repeat(64));
  expect(unseal(seal({ token: 'value' }, 'connection'), 'connection')).toEqual({ token: 'value' });
  vi.stubEnv('SANITY_ORDERS_ENCRYPTION_KEY', '');
  expect(() => seal({}, 'connection')).toThrow('GOOGLE_OAUTH_ENCRYPTION_KEY');
});
