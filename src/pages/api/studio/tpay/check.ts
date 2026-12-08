import type { APIRoute } from 'astro';
import { studioAdmin, studioCors, studioOrigin } from '../../../../lib/server/studio-access';
import { HttpError, json, limited } from '../../../../lib/server/security';
import { checkTpayAuthentication } from '../../../../lib/server/tpay-auth-check';
import { env } from '../../../../lib/server/env';
import { onlinePaymentsAvailable } from '../../../../lib/server/payment-readiness';
import { mailConfig, mailConfigured } from '../../../../lib/server/mail-config';
import nodemailer from 'nodemailer';

export const ALL: APIRoute = async ({ request }) => {
  let origin: string;
  try {
    // This project's deployed Studio is fixed in sanity.config.ts. Additional
    // administrator origins still go through the existing explicit allowlist.
    const requested = request.headers.get('origin');
    origin =
      requested === 'https://dietetyka-dla-smyka.sanity.studio' ? requested : studioOrigin(request);
  } catch {
    return json({ error: 'Forbidden' }, 403);
  }
  if (request.method === 'OPTIONS') return studioCors(new Response(null, { status: 204 }), origin);
  if (request.method !== 'POST')
    return studioCors(json({ error: 'Method not allowed' }, 405), origin);
  try {
    const admin = await studioAdmin(request);
    await limited(`tpay-check:${admin.sanityUserId}`, 3, 60);
    let mailConnection = 'not_configured';
    if (mailConfigured()) {
      const transport = nodemailer.createTransport(mailConfig().transport);
      try {
        await transport.verify();
        mailConnection = 'authenticated';
      } catch {
        mailConnection = 'connection_failed';
      } finally {
        transport.close();
      }
    }
    return studioCors(
      json({
        ...(await checkTpayAuthentication()),
        readiness: {
          onlinePaymentsAvailable: onlinePaymentsAvailable(),
          salesEnabled: env('SALES_ENABLED') === 'true',
          merchantIdConfigured: Boolean(env('TPAY_MERCHANT_ID').trim()),
          securityCodeConfigured: Boolean(env('TPAY_SECURITY_CODE')),
          sanityStorage: env('SHOP_STORAGE', 'mariadb') === 'sanity',
          mailConfigured: mailConfigured(),
          mailConnection,
        },
      }),
      origin,
    );
  } catch (error) {
    // Never return an upstream response, credential or arbitrary exception message.
    return studioCors(
      json(
        { error: 'Nie udało się wykonać testu autoryzacji.' },
        error instanceof HttpError ? error.status : 503,
      ),
      origin,
    );
  }
};
