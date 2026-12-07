import nodemailer from 'nodemailer';
import { env } from './env';
import { mailConfig } from './mail-config';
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
  const config = mailConfig();
  const transport = nodemailer.createTransport(config.transport);
  const date = input.date.split('-').reverse().join('.');
  const subject = 'Potwierdzenie rezerwacji — Dietetyka dla Smyka';
  const text = `Dzień dobry, ${input.name}!\n\nPotwierdzamy rezerwację: ${input.service}.\nTermin: ${date}, godz. ${input.time} (${input.timeZone}).\nCzas trwania: ${input.durationMinutes} min.\n\nW razie pytań lub potrzeby zmiany terminu odpowiedz na tę wiadomość.\n\nNatalia Dworzyńska\nDietetyka dla Smyka`;
  try {
    const result = await transport.sendMail({
      from: config.from,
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
