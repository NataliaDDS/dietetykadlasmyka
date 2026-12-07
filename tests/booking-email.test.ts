import { afterEach, expect, it, vi } from 'vitest';
const { sendMail, close } = vi.hoisted(() => ({ sendMail: vi.fn(), close: vi.fn() }));
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail, close }) } }));
import { sendBookingConfirmation } from '../src/lib/server/booking-email';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it('wysyła szczegóły rezerwacji i bezpiecznie koduje HTML', async () => {
  vi.stubEnv('SMTP_HOST', 'smtp.example.test');
  vi.stubEnv('SMTP_FROM', 'Natalia <contact@example.test>');
  sendMail.mockResolvedValue({ accepted: ['anna@example.test'], rejected: [] });
  await sendBookingConfirmation({
    id: 'abc',
    name: '<Anna>',
    email: 'anna@example.test',
    date: '2030-02-28',
    time: '09:00',
    timeZone: 'Europe/Warsaw',
    service: 'Bezpłatna rozmowa wstępna',
    durationMinutes: 15,
  });
  const mail = sendMail.mock.calls[0][0];
  expect(mail.to).toBe('anna@example.test');
  expect(mail.text).toContain('28.02.2030, godz. 09:00 (Europe/Warsaw)');
  expect(mail.text).toContain('15 min');
  expect(mail.html).toContain('&lt;Anna&gt;');
  expect(mail.html).not.toContain('<Anna>');
  expect(close).toHaveBeenCalledOnce();
});

it('zgłasza odrzucenie odbiorcy i zamyka połączenie', async () => {
  vi.stubEnv('SMTP_HOST', 'smtp.example.test');
  vi.stubEnv('SMTP_FROM', 'contact@example.test');
  sendMail.mockResolvedValue({ accepted: [], rejected: ['anna@example.test'] });
  await expect(
    sendBookingConfirmation({
      id: 'abc',
      name: 'Anna',
      email: 'anna@example.test',
      date: '2030-02-28',
      time: '09:00',
      timeZone: 'Europe/Warsaw',
      service: 'Konsultacja',
      durationMinutes: 60,
    }),
  ).rejects.toThrow('not accepted');
  expect(close).toHaveBeenCalledOnce();
});
