// cd studio && npx sanity exec ../scripts/check-tpay.ts --with-user-token
import { getCliClient } from 'sanity/cli';
const token = getCliClient({ apiVersion: '2026-11-05' }).config().token;
if (!token) throw new Error('Zaloguj się do Sanity CLI.');
const response = await fetch('https://dietetykadlasmyka.pl/api/studio/tpay/check', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    Origin: 'https://dietetyka-dla-smyka.sanity.studio',
    'Content-Type': 'application/json',
  },
  body: '{}',
  redirect: 'error',
  signal: AbortSignal.timeout(30000),
});
// Print only the diagnostic allowlist, never arbitrary server response bodies.
const result = await response.json().catch(() => ({}));
console.log(
  JSON.stringify(
    {
      status: response.status,
      ok: result.ok,
      code: result.code,
      environment: result.environment,
      configured: result.configured,
      httpStatus: result.httpStatus,
      readiness: result.readiness,
    },
    null,
    2,
  ),
);
if (!response.ok || !result.ok) process.exitCode = 1;
