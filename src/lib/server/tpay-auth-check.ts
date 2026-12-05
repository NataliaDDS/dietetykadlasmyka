import {env} from './env';

// Diagnostic only. Never creates a transaction or returns/stores the access token.
export async function checkTpayAuthentication() {
  const environment = env('TPAY_ENVIRONMENT', 'production');
  if (!['production', 'sandbox'].includes(environment)) return {ok: false, code: 'invalid_environment'};
  const clientId = env('TPAY_CLIENT_ID').trim();
  const clientSecret = env('TPAY_CLIENT_SECRET').trim();
  const configured = {clientId: Boolean(clientId), clientSecret: Boolean(clientSecret)};
  if (!clientId || !clientSecret) return {ok: false, code: 'missing_credentials', environment, configured};
  const base = environment === 'sandbox' ? 'https://openapi.sandbox.tpay.com' : 'https://api.tpay.com';
  try {
    const response = await fetch(`${base}/oauth/auth`, {
      method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json'},
      body: new URLSearchParams({client_id: clientId, client_secret: clientSecret}),
      signal: AbortSignal.timeout(12000), redirect: 'error', cache: 'no-store',
    });
    if (!response.ok) return {
      ok: false, code: [400, 401, 403].includes(response.status) ? 'credentials_rejected' : 'provider_error',
      environment, configured, httpStatus: response.status,
    };
    const data = await response.json();
    const ok = typeof data?.access_token === 'string' && data.access_token.length > 0 && data.token_type?.toLowerCase() === 'bearer';
    return {ok, code: ok ? 'authenticated' : 'invalid_response', environment, configured};
  } catch {
    return {ok: false, code: 'connection_failed', environment, configured};
  }
}
