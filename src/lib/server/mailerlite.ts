import { env } from './env';
import { HttpError } from './security';

export async function subscribeNewsletter(input: { name: string; email: string }) {
  const apiKey = env('MAILERLITE_API_KEY').trim();
  const groupId = env('MAILERLITE_GROUP_ID').trim();
  if (!apiKey || apiKey === 'twoj_klucz' || !/^\d+$/.test(groupId))
    throw new HttpError(503, 'Zapisy do newslettera są chwilowo niedostępne.');

  let response: Response;
  try {
    response = await fetch('https://connect.mailerlite.com/api/subscribers', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        email: input.email,
        fields: { name: input.name },
        groups: [groupId],
        // Account settings control double opt-in. Never force reactivation.
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new HttpError(503, 'Nie udało się potwierdzić zapisu. Spróbuj ponownie później.');
  }

  if (!response.ok) {
    // Do not expose provider response bodies, subscriber details or credentials.
    console.error(
      JSON.stringify({ event: 'mailerlite_subscribe_failed', status: response.status }),
    );
    if (response.status === 422)
      throw new HttpError(
        422,
        'Nie udało się zapisać tego adresu. Sprawdź e-mail lub skontaktuj się z nami.',
      );
    throw new HttpError(
      503,
      'Zapisy do newslettera są chwilowo niedostępne. Spróbuj ponownie później.',
    );
  }

  const result = (await response.json()) as { data?: { status?: string } };
  if (result.data?.status === 'unconfirmed')
    return { message: 'Sprawdź skrzynkę i potwierdź zapis, klikając link w wiadomości od nas.' };
  if (result.data?.status === 'active')
    return { message: 'Dziękujemy! Twój adres jest zapisany do newslettera.' };
  throw new HttpError(503, 'Nie udało się potwierdzić zapisu. Skontaktuj się z nami.');
}
