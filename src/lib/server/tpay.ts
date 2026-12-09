import { createHash, timingSafeEqual, verify, X509Certificate } from 'node:crypto';
import { env, required, siteUrl } from './env';
import { HttpError } from './security';

const failure = () => new HttpError(503, 'Nie udało się potwierdzić połączenia z Tpay.');
export const tpayEnvironment = () => env('TPAY_ENVIRONMENT', 'production');
function apiBase() {
  if (!['production', 'sandbox'].includes(tpayEnvironment())) throw failure();
  return tpayEnvironment() === 'sandbox'
    ? 'https://openapi.sandbox.tpay.com'
    : 'https://api.tpay.com';
}
async function accessToken() {
  const response = await fetch(`${apiBase()}/oauth/auth`, {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: required('TPAY_CLIENT_ID').trim(),
      client_secret: required('TPAY_CLIENT_SECRET').trim(),
    }),
  });
  if (!response.ok) throw failure();
  const data = await response.json();
  if (
    typeof data.access_token !== 'string' ||
    !data.access_token ||
    data.token_type?.toLowerCase() !== 'bearer'
  )
    throw failure();
  return data.access_token as string;
}
export function validTpayPaymentUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    const host = tpayEnvironment() === 'sandbox' ? 'secure.sandbox.tpay.com' : 'secure.tpay.com';
    return (
      url.protocol === 'https:' &&
      url.hostname === host &&
      !url.port &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
export async function createTpayTransaction(input: {
  orderId: string;
  total: number;
  name: string;
  email: string;
  accessToken: string;
  purpose?: 'booking';
}) {
  if (!Number.isSafeInteger(input.total) || input.total <= 0 || !siteUrl().startsWith('https://'))
    throw failure();
  const bearer = await accessToken();
  const returnUrl = `${siteUrl()}/${input.purpose === 'booking' ? 'rezerwacja/status' : 'zamowienie/sukces'}?token=${encodeURIComponent(input.accessToken)}`;
  // Never retry this POST: a timeout can mean the transaction was created.
  const response = await fetch(`${apiBase()}/transactions`, {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Bearer ${bearer}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      amount: input.total / 100,
      description: input.purpose === 'booking' ? 'Konsultacja online — Dietetyka dla Smyka' : 'Zakup e-booka — Dietetyka dla Smyka',
      hiddenDescription: input.orderId,
      payer: { name: input.name, email: input.email },
      callbacks: {
        notification: { url: `${siteUrl()}/api/tpay/notify` },
        payerUrls: { success: returnUrl, error: returnUrl },
      },
    }),
  });
  if (!response.ok) throw failure();
  const data = await response.json();
  if (
    data.result !== 'success' ||
    typeof data.transactionId !== 'string' ||
    !data.transactionId ||
    typeof data.title !== 'string' ||
    !data.title ||
    !validTpayPaymentUrl(data.transactionPaymentUrl)
  )
    throw failure();
  return {
    transactionId: data.transactionId as string,
    title: data.title as string,
    url: data.transactionPaymentUrl,
  };
}

const certificates = new Map<string, { certificate: X509Certificate; until: number }>();
async function certificate(url: string) {
  const cached = certificates.get(url);
  if (cached && cached.until > Date.now()) return cached.certificate;
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw failure();
  const pem = await response.text();
  if (pem.length > 20000) throw failure();
  const cert = new X509Certificate(pem);
  if (Date.parse(cert.validFrom) > Date.now() || Date.parse(cert.validTo) < Date.now())
    throw failure();
  if (certificates.size > 8) certificates.clear();
  certificates.set(url, {
    certificate: cert,
    until: Math.min(Date.now() + 3600000, Date.parse(cert.validTo)),
  });
  return cert;
}
export async function verifyTpaySignature(body: string, jws: string | null) {
  const invalid = () => new HttpError(400, 'Nieprawidłowy podpis Tpay.');
  if (!jws || jws.length > 8000) throw invalid();
  const parts = jws.split('.');
  if (parts.length !== 3 || parts[1] !== '' || !parts[0] || !parts[2]) throw invalid();
  let header;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
  if (
    header.alg !== 'RS256' ||
    header.crit !== undefined ||
    header.b64 !== undefined ||
    typeof header.x5u !== 'string'
  )
    throw invalid();
  let url;
  try {
    url = new URL(header.x5u);
  } catch {
    throw invalid();
  }
  const certificateOrigin =
    tpayEnvironment() === 'sandbox' ? 'https://secure.sandbox.tpay.com' : 'https://secure.tpay.com';
  // Exact host/path restrictions, no redirect, userinfo, query or arbitrary fetch.
  if (
    url.origin !== certificateOrigin ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/x509\/[a-zA-Z0-9_-]+\.pem$/.test(url.pathname)
  )
    throw invalid();
  const [signer, root] = await Promise.all([
    certificate(url.href),
    certificate(`${certificateOrigin}/x509/tpay-jws-root.pem`),
  ]);
  if (
    !signer.verify(root.publicKey) ||
    signer.publicKey.asymmetricKeyType !== 'rsa' ||
    !verify(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${Buffer.from(body).toString('base64url')}`),
      signer.publicKey,
      Buffer.from(parts[2], 'base64url'),
    )
  )
    throw invalid();
}
export function tpayAmount(value: string) {
  if (!/^\d{1,9}\.\d{2}$/.test(value)) throw new HttpError(400, 'Nieprawidłowa kwota Tpay.');
  const [whole, cents] = value.split('.');
  return Number(whole) * 100 + Number(cents);
}
export function parseTpayNotification(body: string) {
  const params = new URLSearchParams(body);
  for (const key of params.keys())
    if (params.getAll(key).length !== 1) throw new HttpError(400, 'Powtórzone pole Tpay.');
  const get = (key: string) => params.get(key) || '';
  const expected = createHash('md5')
    .update(get('id') + get('tr_id') + get('tr_amount') + get('tr_crc') + env('TPAY_SECURITY_CODE'))
    .digest('hex');
  if (
    !/^[a-f0-9]{32}$/i.test(get('md5sum')) ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(get('md5sum').toLowerCase())) ||
    get('id') !== required('TPAY_MERCHANT_ID').trim() ||
    get('test_mode') !== (tpayEnvironment() === 'sandbox' ? '1' : '0') ||
    (get('tr_currency') && get('tr_currency') !== 'PLN') ||
    get('tr_error') !== 'none' ||
    !['true', 'chargeback'].includes(get('tr_status')) ||
    !/^(?:order|booking)\.[a-f0-9]{64}$/.test(get('tr_crc')) ||
    !get('tr_id')
  )
    throw new HttpError(400, 'Nieprawidłowe potwierdzenie Tpay.');
  return {
    orderId: get('tr_crc'),
    title: get('tr_id'),
    amount: tpayAmount(get('tr_amount')),
    paid: tpayAmount(get('tr_paid')),
    status: get('tr_status'),
    environment: tpayEnvironment(),
  };
}
export type TpayNotification = ReturnType<typeof parseTpayNotification>;
