import { env, required } from './env';

// Booking confirmations and shop receipts use the same configured mailbox.
export function mailConfig() {
  const host = env('SMTP_HOST', 'smtp.gmail.com');
  const gmail = host === 'smtp.gmail.com';
  const user = env('SMTP_USER', gmail ? 'dietetykadlasmyka@gmail.com' : '');
  const from = env('SMTP_FROM', gmail ? `Natalia Dworzyńska <${user}>` : '');
  if (!from) throw new Error('Brak konfiguracji: SMTP_FROM');
  return {
    from,
    transport: {
      host,
      port: Number(env('SMTP_PORT', gmail ? '465' : '587')),
      secure: env('SMTP_SECURE', gmail ? 'true' : 'false') === 'true',
      auth: user ? { user, pass: required('SMTP_PASSWORD') } : undefined,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
    },
  };
}
export function mailConfigured() {
  try {
    mailConfig();
    return true;
  } catch {
    return false;
  }
}
