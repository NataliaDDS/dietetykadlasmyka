import type { APIRoute } from 'astro';
import {
  beginOAuth,
  oauthCookie,
  productionSettings,
  setupKeyValid,
  setupPath,
  OAuthSetupError,
} from '../../../lib/server/google-oauth';

export function setupPage(message = '', status = 200) {
  return new Response(
    `<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex,nofollow"><title>Połącz kalendarz Google</title><body><main><h1>Połącz kalendarz Google</h1><p>${message.replace(/[<>&"]/g, '')}</p><p>Wpisz klucz konfiguracji otrzymany od administratora strony. Następnie zaloguj się na konto Google właściciela kalendarza.</p><form method="post" action="${setupPath}"><label>Klucz konfiguracji <input name="key" type="password" required maxlength="256" autocomplete="off"></label><button type="submit">Połącz z Google</button></form></main></body></html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'none'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'",
        // Native form POSTs send Origin: null under no-referrer.
        'Referrer-Policy': 'same-origin',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}

export const GET: APIRoute = ({ url }) =>
  setupPage(
    url.searchParams.get('result') === 'connected'
      ? 'Zakończono połączenie. Token zapisano na serwerze. Możesz zamknąć tę kartę.'
      : url.searchParams.get('result') === 'failed'
        ? 'Nie udało się połączyć. Sprawdź konto Google, zaakceptuj wszystkie zgody i rozpocznij ponownie. Poprzednie połączenie nie zostało zmienione.'
        : '',
  );
export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const settings = productionSettings();
    if (request.headers.get('origin') !== settings.origin)
      return setupPage('Niedozwolone źródło żądania.', 403);
    if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))
      return setupPage('Nieprawidłowy formularz.', 400);
    // Bound the streamed request too (Content-Length is untrusted).
    const reader = request.body?.getReader();
    if (!reader) return setupPage('Brak formularza.', 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2048) {
        await reader.cancel();
        return setupPage('Formularz jest za duży.', 413);
      }
      chunks.push(value);
    }
    const key = new URLSearchParams(Buffer.concat(chunks).toString('utf8')).get('key') || '';
    if (!setupKeyValid(key))
      return setupPage('Nieprawidłowy klucz lub łączenie zostało wyłączone.', 403);
    const flow = await beginOAuth();
    cookies.set(oauthCookie, flow.browser, {
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 600,
    });
    return new Response(null, {
      status: 303,
      headers: {
        Location: flow.url,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch (error) {
    return setupPage(
      error instanceof OAuthSetupError
        ? error.message
        : 'Połączenie niedostępne. Sprawdź konfigurację OAuth, klucza szyfrowania i migrację MariaDB na serwerze.',
      503,
    );
  }
};
