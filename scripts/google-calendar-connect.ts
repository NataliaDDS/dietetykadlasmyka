import 'dotenv/config';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const redirectUri = 'http://127.0.0.1:53682/oauth/google/callback';
export const scopes = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.freebusy',
];

export function validState(actual: string | null, expected: string) {
  return (
    !!actual &&
    Buffer.byteLength(actual) === Buffer.byteLength(expected) &&
    timingSafeEqual(Buffer.from(actual), Buffer.from(expected))
  );
}

export function updateEnv(source: string, values: Record<string, string>) {
  let result = source;
  for (const [key, value] of Object.entries(values)) {
    if (!/^[A-Z_]+$/.test(key) || /[\r\n"\\]/.test(value)) {
      throw new Error('Invalid configuration value.');
    }
    const line = `${key}="${value}"`;
    const pattern = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=.*$`, 'gm');
    result = pattern.test(result)
      ? result.replace(pattern, () => line)
      : `${result.replace(/\s*$/, '')}\n${line}\n`;
  }
  return result;
}

export async function connect() {
  const credentialsPath = process.argv[2];
  if (!credentialsPath)
    throw new Error('Użycie: npm run calendar:connect -- "ścieżka-do-klienta-OAuth.json"');
  const credentials = JSON.parse(await readFile(resolve(credentialsPath), 'utf8')).web;
  if (
    typeof credentials?.client_id !== 'string' ||
    typeof credentials?.client_secret !== 'string' ||
    !credentials.redirect_uris?.includes(redirectUri)
  ) {
    throw new Error(`Potrzebny klient OAuth typu Aplikacja internetowa z URI: ${redirectUri}`);
  }
  const calendarId = process.env.GOOGLE_CALENDAR_ID || 'dietetykadlasmyka@gmail.com';
  const envPath = resolve('.env');
  const readEnv = () =>
    readFile(envPath, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return '';
      throw error;
    });
  const originalEnv = await readEnv();
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.search = new URLSearchParams({
    client_id: credentials.client_id,
    redirect_uri: redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: scopes.join(' '),
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    login_hint: 'dietetykadlasmyka@gmail.com',
  }).toString();

  await new Promise<void>((complete, fail) => {
    let consumed = false;
    const finish = (error?: Error) => {
      clearTimeout(timer);
      server.close();
      if (error) fail(error);
      else complete();
    };
    const server = createServer(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const url = new URL(req.url || '/', redirectUri);
      if (
        req.method !== 'GET' ||
        req.headers.host !== '127.0.0.1:53682' ||
        url.pathname !== '/oauth/google/callback'
      ) {
        res.writeHead(404).end('Nie znaleziono.');
        return;
      }
      if (consumed || !validState(url.searchParams.get('state'), state)) {
        res.writeHead(400).end('Nieprawidłowa lub wykorzystana sesja logowania.');
        return;
      }
      consumed = true;
      try {
        const code = url.searchParams.get('code');
        if (url.searchParams.has('error') || !code)
          throw new Error('Nie udzielono zgody Google. Uruchom połączenie ponownie.');
        const response = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          signal: AbortSignal.timeout(15_000),
          body: new URLSearchParams({
            code,
            client_id: credentials.client_id,
            client_secret: credentials.client_secret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
            code_verifier: verifier,
          }),
        });
        if (!response.ok)
          throw new Error(
            'Google odrzuciło wymianę kodu OAuth. Sprawdź klienta i URI przekierowania.',
          );
        const tokens = await response.json();
        if (
          typeof tokens.refresh_token !== 'string' ||
          !tokens.refresh_token ||
          typeof tokens.access_token !== 'string' ||
          !tokens.access_token ||
          typeof tokens.scope !== 'string' ||
          !scopes.every((scope) => tokens.scope.split(' ').includes(scope))
        ) {
          throw new Error(
            'Brak trwałego tokena lub wymaganych uprawnień. Zaloguj się ponownie i zaznacz obie zgody kalendarza.',
          );
        }
        const probe = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
          method: 'POST',
          signal: AbortSignal.timeout(15_000),
          headers: {
            Authorization: `Bearer ${tokens.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            timeMin: new Date().toISOString(),
            timeMax: new Date(Date.now() + 3600_000).toISOString(),
            items: [{ id: calendarId }],
          }),
        });
        if (!probe.ok) throw new Error('Nie udało się potwierdzić dostępu do kalendarza.');
        const calendar = (await probe.json()).calendars?.[calendarId];
        if (!calendar || calendar.errors?.length || !Array.isArray(calendar.busy)) {
          throw new Error('Wybrane konto Google nie ma dostępu do wskazanego kalendarza.');
        }
        if ((await readEnv()) !== originalEnv)
          throw new Error('Plik .env zmienił się podczas logowania. Uruchom połączenie ponownie.');
        await writeFile(
          envPath,
          updateEnv(originalEnv, {
            GOOGLE_OAUTH_CLIENT_ID: credentials.client_id,
            GOOGLE_OAUTH_CLIENT_SECRET: credentials.client_secret,
            GOOGLE_OAUTH_REFRESH_TOKEN: tokens.refresh_token,
            GOOGLE_CALENDAR_ID: calendarId,
          }),
          { mode: 0o600 },
        );
        res.end('Połączono kalendarz. Możesz zamknąć tę kartę.');
        console.log(
          'Połączono kalendarz. Dane zapisano w .env bez wyświetlania tokenów. Zrestartuj lokalny serwer.',
        );
        finish();
      } catch (error) {
        res.writeHead(400).end('Połączenie nie zostało zapisane. Sprawdź komunikat w terminalu.');
        finish(error instanceof Error ? error : new Error('Błąd połączenia.'));
      }
    });
    const timer = setTimeout(
      () => finish(new Error('Minął czas logowania (10 minut). Uruchom ponownie.')),
      600_000,
    );
    server.on('error', () =>
      finish(new Error('Nie można uruchomić lokalnego callbacku na porcie 53682.')),
    );
    server.listen(53682, '127.0.0.1', () => {
      console.log(
        'Otwórz ten adres na tym komputerze i zaloguj się na konto dietetykadlasmyka@gmail.com:\n',
      );
      console.log(authUrl.toString());
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  connect().catch((error) => {
    // Never print provider responses, credentials or authorization codes.
    console.error(
      error instanceof Error && !('code' in error) && !(error instanceof SyntaxError)
        ? error.message
        : 'Nie udało się odczytać lub zapisać konfiguracji OAuth.',
    );
    process.exitCode = 1;
  });
}
