import { afterEach, expect, it, vi } from 'vitest';
import { mailConfig, mailConfigured } from '../src/lib/server/mail-config';
afterEach(() => vi.unstubAllEnvs());
it('uses the existing Gmail mailbox when only its app password is configured', () => {
  for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_FROM'])
    vi.stubEnv(key, '');
  vi.stubEnv('SMTP_PASSWORD', 'test-only-password');
  const config = mailConfig();
  expect(config.transport.host).toBe('smtp.gmail.com');
  expect(config.transport.port).toBe(465);
  expect(config.transport.secure).toBe(true);
  expect(config.transport.auth?.user).toBe('dietetykadlasmyka@gmail.com');
  expect(config.from).toContain('dietetykadlasmyka@gmail.com');
  expect(mailConfigured()).toBe(true);
  vi.stubEnv('SMTP_PASSWORD', '');
  expect(mailConfigured()).toBe(false);
});
