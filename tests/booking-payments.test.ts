import { beforeAll, beforeEach, afterAll, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import * as schema from './booking-payment-schema';
import { emailOutbox } from './schema.pg';
const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock('../src/lib/server/db', () => ({ db: () => state.db }));
vi.mock('../src/lib/server/schema', async () => ({
  ...(await import('./schema.pg')),
  ...(await import('./booking-payment-schema')),
}));
vi.mock('../src/lib/server/booking-config-store', () => ({
  readBookingConfiguration: async () => null,
}));
vi.mock('../src/lib/server/google-calendar', () => ({
  getGoogleBusy: vi.fn(async () => []),
  getGoogleEvent: vi.fn(async () => null),
  createGoogleEvent: vi.fn(async () => undefined),
}));
vi.mock('../src/lib/server/tpay', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/server/tpay')>()),
  createTpayTransaction: vi.fn(),
}));
import { createTpayTransaction } from '../src/lib/server/tpay';
import { createGoogleEvent, getGoogleEvent } from '../src/lib/server/google-calendar';
import {
  bookingCheckoutSchema,
  startBookingCheckout,
  confirmBookingTpay,
  bookingPaymentStatus,
  bookingPaymentBusy,
  processBookingPayments,
} from '../src/lib/server/booking-payments';
let engine: PGlite;
let database: ReturnType<typeof drizzle>;
beforeAll(async () => {
  engine = new PGlite();
  database = drizzle(engine);
  state.db = database;
  await engine.exec(await readFile('drizzle/0000_initial.sql', 'utf8'));
  await engine.exec(`CREATE TABLE booking_payment_locks (id text PRIMARY KEY);
    CREATE TABLE booking_payments (id text PRIMARY KEY, access_hash text UNIQUE NOT NULL, request_hash text NOT NULL, reference text UNIQUE NOT NULL, name text NOT NULL, email text NOT NULL, service text NOT NULL, label text NOT NULL, total integer NOT NULL, date text NOT NULL, time text NOT NULL, time_zone text NOT NULL, start_at timestamp NOT NULL, end_at timestamp NOT NULL, buffer_minutes integer NOT NULL, expires_at timestamp NOT NULL, status text NOT NULL, payment_title text UNIQUE, payment_url text, consents jsonb NOT NULL, created_at timestamp NOT NULL DEFAULT now());`);
});
beforeEach(async () => {
  vi.resetAllMocks();
  await engine.exec('TRUNCATE booking_payments, booking_payment_locks, email_outbox');
  for (const [key, value] of Object.entries({
    BOOKING_PAYMENTS_ENABLED: 'true',
    SALES_ENABLED: 'true',
    DEMO_CATALOG: 'false',
    PAYMENT_PROVIDER: 'tpay',
    TPAY_ENVIRONMENT: 'production',
    TPAY_CLIENT_ID: 'test',
    TPAY_CLIENT_SECRET: 'test',
    TPAY_MERCHANT_ID: 'test',
    BOOKING_DAYS: '1,2,3,4,5,6,7',
    BOOKING_START: '09:00',
    BOOKING_END: '17:00',
    BOOKING_NOTICE_HOURS: '24',
    BOOKING_HORIZON_DAYS: '60',
    GOOGLE_OAUTH_OWNER_EMAIL: 'owner@example.test',
  }))
    vi.stubEnv(key, value);
  vi.mocked(createTpayTransaction).mockResolvedValue({
    transactionId: 'test',
    title: 'TR-1',
    url: 'https://secure.tpay.com/test',
  });
});
afterAll(async () => {
  await engine.close();
  vi.unstubAllEnvs();
});
const input = (service = 'parents') =>
  bookingCheckoutSchema.parse({
    date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    time: '09:00',
    name: 'Anna',
    email: 'anna@example.test',
    privacyAccepted: true,
    termsAccepted: true,
    service,
    accessToken: randomBytes(32).toString('hex'),
  });
async function notification(overrides = {}) {
  const [row] = await database.select().from(schema.bookingPayments);
  return {
    orderId: row!.reference,
    title: 'TR-1',
    amount: row!.total,
    paid: row!.total,
    status: 'true',
    environment: 'production',
    ...overrides,
  };
}
it('prices on the server, holds the slot and creates only one transaction on retry', async () => {
  const request = input();
  await startBookingCheckout(request);
  await startBookingCheckout(request);
  expect(createTpayTransaction).toHaveBeenCalledTimes(1);
  expect(createTpayTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ total: 20000, purpose: 'booking' }),
  );
  expect(createGoogleEvent).not.toHaveBeenCalled();
  expect(await bookingPaymentBusy()).toHaveLength(1);
  await expect(startBookingCheckout(input('intro'))).rejects.toMatchObject({ status: 409 });
  await expect(startBookingCheckout({ ...input('intro'), time: '09:15' })).rejects.toMatchObject({
    status: 409,
  });
  await expect(startBookingCheckout({ ...request, service: 'adults' })).rejects.toMatchObject({
    status: 409,
  });
});
it('confirms only after notification, survives Google failure and deduplicates event and email', async () => {
  const request = input();
  await startBookingCheckout(request);
  await expect(confirmBookingTpay(await notification({ amount: 1 }))).rejects.toMatchObject({
    status: 400,
  });
  await expect(confirmBookingTpay(await notification({ title: 'wrong' }))).rejects.toMatchObject({
    status: 400,
  });
  await confirmBookingTpay(await notification());
  vi.mocked(createGoogleEvent).mockRejectedValueOnce(new Error('Google timeout'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await processBookingPayments();
  expect((await bookingPaymentStatus(request.accessToken)).status).toBe('paid');
  // Google succeeded despite the timeout: recover the matching event by stable ID.
  const [row] = await database.select().from(schema.bookingPayments);
  vi.mocked(getGoogleEvent).mockResolvedValue({
    description: `Rezerwacja konsultacji online.\nKontakt: ${row!.email}`,
    start: { dateTime: row!.startAt.toISOString() },
    end: { dateTime: row!.endAt.toISOString() },
  });
  await processBookingPayments();
  await confirmBookingTpay(await notification());
  await processBookingPayments();
  expect((await bookingPaymentStatus(request.accessToken)).status).toBe('confirmed');
  expect(createGoogleEvent).toHaveBeenCalledTimes(1);
  expect(await database.select().from(emailOutbox)).toHaveLength(1);
  log.mockRestore();
});
it('releases expired holds and does not book a late payment', async () => {
  const request = input();
  await startBookingCheckout(request);
  await database.update(schema.bookingPayments).set({ expiresAt: new Date(Date.now() - 1000) });
  expect(await bookingPaymentBusy()).toHaveLength(0);
  expect((await bookingPaymentStatus(request.accessToken)).status).toBe('expired');
  expect((await bookingPaymentStatus(request.accessToken)).paymentUrl).toBeNull();
  await confirmBookingTpay(await notification());
  await processBookingPayments();
  expect((await bookingPaymentStatus(request.accessToken)).status).toBe('review');
  expect(createGoogleEvent).not.toHaveBeenCalled();
  expect(await database.select().from(emailOutbox)).toHaveLength(2);
});
it('recovers uncertain transaction registration from the authenticated notification', async () => {
  vi.mocked(createTpayTransaction).mockRejectedValueOnce(new Error('timeout'));
  const request = input();
  await startBookingCheckout(request);
  await startBookingCheckout(request);
  expect(createTpayTransaction).toHaveBeenCalledTimes(1);
  expect((await bookingPaymentStatus(request.accessToken)).status).toBe('registration_unknown');
  await confirmBookingTpay(await notification());
  await processBookingPayments();
  expect((await bookingPaymentStatus(request.accessToken)).status).toBe('confirmed');
});
it('does not send free introductions to Tpay and blocks paid checkout without terms', async () => {
  expect(bookingCheckoutSchema.safeParse({ ...input(), termsAccepted: false }).success).toBe(false);
  const request = input('intro');
  await startBookingCheckout(request);
  expect(createTpayTransaction).not.toHaveBeenCalled();
  expect(createGoogleEvent).toHaveBeenCalledTimes(1);
  expect((await bookingPaymentStatus(request.accessToken)).status).toBe('confirmed');
});
it('keeps underpayments and refunds out of automatic confirmation', async () => {
  const request = input();
  await startBookingCheckout(request);
  await confirmBookingTpay(await notification({ paid: 100 }));
  await processBookingPayments();
  expect((await bookingPaymentStatus(request.accessToken)).status).toBe('review');
  await confirmBookingTpay(await notification({ status: 'chargeback' }));
  await confirmBookingTpay(await notification());
  expect((await bookingPaymentStatus(request.accessToken)).status).toBe('refunded');
  expect(createGoogleEvent).not.toHaveBeenCalled();
});
