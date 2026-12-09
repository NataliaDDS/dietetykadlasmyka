import type { APIRoute } from 'astro';
import { verifyTpaySignature, parseTpayNotification } from '../../../lib/server/tpay';
import { sanityConfirmTpay } from '../../../lib/server/sanity-orders';
import { confirmTpay } from '../../../lib/server/orders';
import { processSanityOutbox } from '../../../lib/server/sanity-shop-jobs';
import { processOutbox } from '../../../lib/server/email';
import { HttpError } from '../../../lib/server/security';
import { usesSanityOrders } from '../../../lib/server/shop-storage';
import { confirmBookingTpay } from '../../../lib/server/booking-payments';

export const POST: APIRoute = async ({ request }) => {
  const reply = (text: string, status: number) =>
    new Response(text, {
      status,
      headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
    });
  try {
    if (
      !request.headers
        .get('content-type')
        ?.toLowerCase()
        .startsWith('application/x-www-form-urlencoded')
    )
      return reply('FALSE', 400);
    const reader = request.body?.getReader();
    if (!reader) return reply('FALSE', 400);
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 32768) {
        await reader.cancel();
        return reply('FALSE', 413);
      }
      chunks.push(value);
    }
    const body = Buffer.concat(chunks).toString('utf8');
    await verifyTpaySignature(body, request.headers.get('x-jws-signature'));
    const notification = parseTpayNotification(body);
    if (notification.orderId.startsWith('booking.')) {
      await confirmBookingTpay(notification);
      // Acknowledge the durable payment state promptly; the worker handles Google and SMTP.
      return reply('TRUE', 200);
    }
    if (usesSanityOrders()) await sanityConfirmTpay(notification);
    else await confirmTpay(notification);
    // Durable outbox remains retryable by the worker if SMTP is temporarily unavailable.
    await (usesSanityOrders() ? processSanityOutbox() : processOutbox()).catch(() => undefined);
    return reply('TRUE', 200);
  } catch (error) {
    // Never 404: Tpay stops retries on that status. Never return credentials or upstream bodies.
    return reply('FALSE', error instanceof HttpError && error.status === 400 ? 400 : 503);
  }
};
