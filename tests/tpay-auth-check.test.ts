import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {checkTpayAuthentication} from '../src/lib/server/tpay-auth-check';
import {ALL} from '../src/pages/api/studio/tpay/check';
import type {APIContext} from 'astro';
const admin = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/server/studio-access', () => ({studioOrigin: () => 'https://studio.example', studioCors: (r: Response) => r, studioAdmin: admin}));
vi.mock('../src/lib/server/security', async original => ({...await original<typeof import('../src/lib/server/security')>(), limited: vi.fn()}));
beforeEach(() => {
  vi.stubEnv('TPAY_CLIENT_ID', 'test-client'); vi.stubEnv('TPAY_CLIENT_SECRET', '1234567890'); vi.stubEnv('TPAY_ENVIRONMENT', 'production');
});
afterEach(() => {vi.unstubAllEnvs();vi.unstubAllGlobals();vi.clearAllMocks();});
it('accepts a ten-character secret when OAuth succeeds and never exposes credentials or token', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({access_token: 'private-access-token', token_type: 'Bearer'})));
  vi.stubGlobal('fetch', fetcher);
  const result = await checkTpayAuthentication();
  expect(result).toMatchObject({ok: true, code: 'authenticated', environment: 'production'});
  expect(fetcher.mock.calls[0][0]).toBe('https://api.tpay.com/oauth/auth');
  const output = JSON.stringify(result);
  for (const secret of ['test-client','1234567890','private-access-token']) expect(output).not.toContain(secret);
});
it('does not contact Tpay with missing configuration', async () => {
  vi.stubEnv('TPAY_CLIENT_SECRET', '');const f=vi.fn();vi.stubGlobal('fetch',f);
  expect(await checkTpayAuthentication()).toMatchObject({ok:false,code:'missing_credentials'});
  expect(f).not.toHaveBeenCalled();
});
it('uses the sandbox endpoint only when configured and redacts provider errors', async () => {
  vi.stubEnv('TPAY_ENVIRONMENT','sandbox');const f=vi.fn().mockResolvedValue(new Response('secret details',{status:401}));vi.stubGlobal('fetch',f);
  expect(await checkTpayAuthentication()).toMatchObject({ok:false,code:'credentials_rejected',httpStatus:401});
  expect(f.mock.calls[0][0]).toBe('https://openapi.sandbox.tpay.com/oauth/auth');
});
it('does not call Tpay when administrator authentication fails', async () => {
  admin.mockRejectedValue(new Error('private-error'));const f=vi.fn();vi.stubGlobal('fetch',f);
  const r=await ALL({request:new Request('https://example.test/api/studio/tpay/check',{method:'POST'})} as APIContext);
  expect(r.status).toBe(503);expect(await r.text()).not.toContain('private-error');expect(f).not.toHaveBeenCalled();
});
