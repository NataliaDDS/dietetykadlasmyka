import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { env, required, siteUrl } from './env';
import { privateOrdersClient, seal, unseal } from './shop-storage';

export const callbackPath = '/api/google-calendar/callback';
export const setupPath = '/api/google-calendar/connect';
export const oauthCookie = '__Host-google-calendar-setup';
export const calendarScopes = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.freebusy',
];
// Operational singleton IDs: one calendar connection and one active setup attempt.
const connectionId = 'integration.googleCalendar';
const attemptId = 'integration.googleCalendarAttempt';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const random = () => randomBytes(32).toString('base64url');
export class OAuthSetupError extends Error {}

export function productionSettings() {
  const origin = new URL(siteUrl());
  if (
    origin.protocol !== 'https:' ||
    origin.username ||
    origin.password ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash
  )
    throw new OAuthSetupError('Ustaw SITE_URL na publiczny adres HTTPS strony.');
  if (env('GOOGLE_OAUTH_STORAGE') !== 'sanity')
    throw new OAuthSetupError('Ustaw GOOGLE_OAUTH_STORAGE=sanity.');
  return {
    origin: origin.origin,
    redirectUri: origin.origin + callbackPath,
    clientId: required('GOOGLE_OAUTH_CLIENT_ID'),
    clientSecret: required('GOOGLE_OAUTH_CLIENT_SECRET'),
    calendarId: required('GOOGLE_CALENDAR_ID'),
    ownerEmail: required('GOOGLE_OAUTH_OWNER_EMAIL').toLowerCase(),
  };
}

export function setupKeyValid(value: string) {
  const key = env('GOOGLE_OAUTH_SETUP_KEY');
  return (
    /^[a-f0-9]{64}$/i.test(key) &&
    value.length <= 256 &&
    timingSafeEqual(Buffer.from(digest(value)), Buffer.from(digest(key)))
  );
}

const attemptSchema = z.object({
  stateHash: z.string(),
  browserHash: z.string(),
  verifier: z.string(),
  expiresAt: z.number(),
  clientId: z.string(),
  calendarId: z.string(),
  ownerEmail: z.string(),
  redirectUri: z.string(),
  setupKeyHash: z.string(),
});
const connectionSchema = z.object({
  refreshToken: z.string().min(1),
  clientId: z.string(),
  calendarId: z.string(),
  ownerEmail: z.string(),
});

export async function beginOAuth() {
  const settings = productionSettings();
  const client = await privateOrdersClient();
  const state = random(),
    browser = random(),
    verifier = random();
  const attempt = {
    stateHash: digest(state),
    browserHash: digest(browser),
    verifier,
    expiresAt: Date.now() + 600_000,
    clientId: settings.clientId,
    calendarId: settings.calendarId,
    ownerEmail: settings.ownerEmail,
    redirectUri: settings.redirectUri,
    setupKeyHash: digest(required('GOOGLE_OAUTH_SETUP_KEY')),
  };
  await client.createOrReplace({
    _id: attemptId,
    _type: 'googleCalendarOAuthAttempt',
    payload: seal(attempt, attemptId),
    used: false,
  });
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: settings.clientId,
    redirect_uri: settings.redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: [...calendarScopes, 'openid', 'email'].join(' '),
    state,
    login_hint: settings.ownerEmail,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  }).toString();
  return { url: url.toString(), browser };
}

export async function completeOAuth(url: URL, browser: string | undefined) {
  const settings = productionSettings();
  const state = url.searchParams.get('state');
  if (!state || state.length > 256 || !browser || browser.length > 256)
    throw new OAuthSetupError('Nieprawidłowa sesja logowania. Rozpocznij połączenie ponownie.');
  const client = await privateOrdersClient();
  const doc = await client.getDocument<{
    _id: string;
    _rev: string;
    payload?: string;
    used: boolean;
  }>(attemptId);
  if (!doc?.payload || doc.used)
    throw new OAuthSetupError('Sesja logowania została już wykorzystana.');
  const attempt = attemptSchema.parse(unseal(doc.payload, attemptId));
  if (
    attempt.stateHash !== digest(state) ||
    attempt.browserHash !== digest(browser) ||
    attempt.expiresAt <= Date.now() ||
    attempt.clientId !== settings.clientId ||
    attempt.calendarId !== settings.calendarId ||
    attempt.ownerEmail !== settings.ownerEmail ||
    attempt.redirectUri !== settings.redirectUri ||
    !env('GOOGLE_OAUTH_SETUP_KEY') ||
    attempt.setupKeyHash !== digest(env('GOOGLE_OAUTH_SETUP_KEY'))
  )
    throw new OAuthSetupError('Sesja logowania jest nieprawidłowa lub wygasła.');
  // Revision check makes consumption atomic across Node processes; no automatic retry.
  await client
    .patch(attemptId)
    .ifRevisionId(doc._rev)
    .set({ used: true })
    .unset(['payload'])
    .commit();
  const code = url.searchParams.get('code');
  if (url.searchParams.has('error') || !code)
    throw new OAuthSetupError(
      'Nie udzielono zgody Google. Poprzednie połączenie pozostaje bez zmian.',
    );
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({
      code,
      client_id: settings.clientId,
      client_secret: settings.clientSecret,
      redirect_uri: settings.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: attempt.verifier,
    }),
  });
  if (!response.ok)
    throw new OAuthSetupError('Google odrzuciło kod logowania. Rozpocznij połączenie ponownie.');
  const tokens = z
    .object({
      access_token: z.string().min(1),
      refresh_token: z.string().min(1),
      scope: z.string(),
    })
    .safeParse(await response.json());
  if (
    !tokens.success ||
    !calendarScopes.every((scope) => tokens.data.scope.split(' ').includes(scope))
  )
    throw new OAuthSetupError(
      'Zaakceptuj oba uprawnienia kalendarza i dostęp offline przy ponownym logowaniu.',
    );
  const headers = { Authorization: `Bearer ${tokens.data.access_token}` };
  const identity = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers,
    signal: AbortSignal.timeout(15_000),
  });
  if (!identity.ok) throw new OAuthSetupError('Nie można potwierdzić konta Google.');
  const user = z
    .object({ email: z.email(), email_verified: z.literal(true) })
    .safeParse(await identity.json());
  if (!user.success || user.data.email.toLowerCase() !== settings.ownerEmail)
    throw new OAuthSetupError('Zaloguj się na konto właściciela wskazane w konfiguracji serwera.');
  const probe = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      timeMin: new Date().toISOString(),
      timeMax: new Date(Date.now() + 3600_000).toISOString(),
      items: [{ id: settings.calendarId }],
    }),
  });
  if (!probe.ok)
    throw new OAuthSetupError(
      'Nie można odczytać kalendarza. Sprawdź włączenie Google Calendar API.',
    );
  const calendar = (await probe.json()).calendars?.[settings.calendarId];
  if (!calendar || calendar.errors?.length || !Array.isArray(calendar.busy))
    throw new OAuthSetupError('Brak dostępu do wskazanego kalendarza.');
  const connection = {
    refreshToken: tokens.data.refresh_token,
    clientId: settings.clientId,
    calendarId: settings.calendarId,
    ownerEmail: settings.ownerEmail,
  };
  await client.createOrReplace({
    _id: connectionId,
    _type: 'googleCalendarConnection',
    payload: seal(connection, connectionId),
    connectedAt: new Date().toISOString(),
  });
}

export async function storedRefreshToken() {
  const client = await privateOrdersClient();
  const doc = await client.getDocument<{ _id: string; payload: string }>(connectionId);
  if (!doc) throw new Error('Google Calendar OAuth is not connected.');
  const connection = connectionSchema.parse(unseal(doc.payload, connectionId));
  if (
    connection.clientId !== env('GOOGLE_OAUTH_CLIENT_ID') ||
    connection.calendarId !== env('GOOGLE_CALENDAR_ID') ||
    connection.ownerEmail !== env('GOOGLE_OAUTH_OWNER_EMAIL').toLowerCase()
  )
    throw new Error('Google Calendar OAuth configuration changed. Reconnect the account.');
  return connection.refreshToken;
}
