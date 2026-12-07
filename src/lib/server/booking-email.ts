import nodemailer from 'nodemailer';
import { env, required } from './env';
import { emailTemplate, escapeHtml } from './email';

export async function sendBookingConfirmation(input: {
  id: string;
  name: string;
  email: string;
  date: string;
  time: string;
  timeZone: string;
  service: string;
  durationMinutes: number;
}) {
  const host = env('SMTP_HOST', 'smtp.gmail.com');
  const gmail = host === 'smtp.gmail.com';
  const user = env('SMTP_USER', gmail ? 'dietetykadlasmyka@gmail.com' : '');
  const from = env('SMTP_FROM', gmail ? `Natalia Dworzyńska <${user}>` : '');
  if (!from) throw new Error('Brak konfiguracji: SMTP_FROM');
  const transport = nodemailer.createTransport({
    host,
    port: Number(env('SMTP_PORT', gmail ? '465' : '587')),
    secure: env('SMTP_SECURE', gmail ? 'true' : 'false') === 'true',
    auth: user ? { user, pass: required('SMTP_PASSWORD') } : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });
  const date = input.date.split('-').reverse().join('.');
  const subject = 'Potwierdzenie rezerwacji — Dietetyka dla Smyka';
  const text = `Dzień dobry, ${input.name}!\n\nPotwierdzamy rezerwację: ${input.service}.\nTermin: ${date}, godz. ${input.time} (${input.timeZone}).\nCzas trwania: ${input.durationMinutes} min.\n\nW razie pytań lub potrzeby zmiany terminu odpowiedz na tę wiadomość.\n\nNatalia Dworzyńska\nDietetyka dla Smyka`;
  try {
    const result = await transport.sendMail({
      from,
      to: input.email,
      subject,
      text,
      html: emailTemplate(subject, `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`),
      messageId: `<booking-${input.id}@${env('MAIL_MESSAGE_DOMAIN', 'dietetykadlasmyka.pl')}>`,
    });
    if (!result.accepted?.length || result.rejected?.length) {
      throw new Error('Booking confirmation was not accepted by SMTP.');
    }
  } finally {
    transport.close();
  }
}
