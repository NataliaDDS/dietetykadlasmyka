import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, type Tx } from './db';
import { bookingPayments as records, bookingPaymentLocks } from './schema';
import {
  bookingInputSchema,
  bookingDuration,
  configuredBookingServices,
  candidateSlots,
  loadBookingSettings,
} from './bookings';
import { createGoogleEvent, getGoogleEvent, getGoogleBusy } from './google-calendar';
import { createTpayTransaction, type TpayNotification, validTpayPaymentUrl } from './tpay';
import { onlinePaymentsAvailable } from './payment-readiness';
import { hash, HttpError } from './security';
import { env } from './env';
import { enqueue, escapeHtml } from './email';

export const bookingCheckoutSchema = bookingInputSchema
  .extend({
    accessToken: z.string().regex(/^[a-f0-9]{64}$/),
    termsAccepted: z.boolean().optional(),
  })
  .superRefine((input, ctx) => {
    if (input.service === 'consultation')
      ctx.addIssue({ code: 'custom', message: 'Wybierz usługę z cennika.', path: ['service'] });
    if (input.service !== 'intro' && input.termsAccepted !== true)
      ctx.addIssue({ code: 'custom', message: 'Zaakceptuj regulamin.', path: ['termsAccepted'] });
  });

type Reservation = typeof records.$inferSelect;
export const HOLD_MINUTES = 20;
const pending = ['registering', 'pending', 'registration_unknown'];
export function blocksBooking(row: Pick<Reservation, 'status' | 'expiresAt'>, now = Date.now()) {
  return (
    ['paid', 'confirmed'].includes(row.status) ||
    (pending.includes(row.status) && row.expiresAt.getTime() > now)
  );
}
const eventId = (id: string) => hash(`paid-booking:${id}`);

// Every booking writer takes the same lock, including free introductions. This protects
// overlapping intervals and buffers, not just identical start times, across Node workers.
async function lock(tx: Tx) {
  const insert = tx.insert(bookingPaymentLocks).values({ id: 'calendar' }) as any;
  if (typeof insert.onDuplicateKeyUpdate === 'function')
    await insert.onDuplicateKeyUpdate({ set: { id: 'calendar' } });
  else await insert.onConflictDoNothing();
  await tx
    .select()
    .from(bookingPaymentLocks)
    .where(eq(bookingPaymentLocks.id, 'calendar'))
    .for('update');
}

export async function bookingPaymentBusy() {
  const rows = await db()
    .select()
    .from(records)
    .where(inArray(records.status, [...pending, 'paid', 'confirmed']));
  return rows
    .filter((row) => blocksBooking(row))
    .map((row) => ({ start: row.startAt.getTime(), end: row.endAt.getTime() }));
}

const statusPath = (access: string) => `/rezerwacja/status?token=${encodeURIComponent(access)}`;

export async function startBookingCheckout(input: z.infer<typeof bookingCheckoutSchema>) {
  if (env('BOOKING_PAYMENTS_ENABLED') !== 'true')
    throw new HttpError(503, 'Rezerwacje z płatnością nie są jeszcze dostępne.');
  const settings = await loadBookingSettings();
  const service = configuredBookingServices(settings)[input.service];
  if (!service) throw new HttpError(400, 'Wybrana usługa nie jest już dostępna.');
  const total = 'price' in service ? service.price * 100 : 0;
  if (input.service === 'consultation') throw new HttpError(400, 'Wybierz usługę z cennika.');
  if (total && !onlinePaymentsAvailable())
    throw new HttpError(503, 'Płatności online są chwilowo niedostępne.');
  const accessHash = hash(input.accessToken);
  const requestHash = hash(
    JSON.stringify({
      date: input.date,
      time: input.time,
      service: input.service,
      name: input.name,
      email: input.email,
      terms: input.termsAccepted === true,
    }),
  );
  let created = false;
  const row = await db().transaction(async (tx) => {
    await lock(tx);
    const [existing] = await tx
      .select()
      .from(records)
      .where(eq(records.accessHash, accessHash))
      .for('update');
    if (existing) {
      if (existing.requestHash !== requestHash)
        throw new HttpError(
          409,
          'Ta próba rezerwacji dotyczy innych danych. Sprawdź poprzednią rezerwację.',
        );
      return existing;
    }
    const duration = bookingDuration(input.service, settings);
    const slot = candidateSlots(input.date, settings, duration).find(
      (item) => item.time === input.time,
    );
    if (!slot) throw new HttpError(409, 'Wybrany termin nie jest już dostępny.');
    const bufferMinutes = settings.bufferMinutes || 0;
    const buffer = bufferMinutes * 60000;
    const held = await tx
      .select()
      .from(records)
      .where(inArray(records.status, [...pending, 'paid', 'confirmed']))
      .for('update');
    if (
      held.some(
        (other) =>
          blocksBooking(other) &&
          slot.start.getTime() <
            other.endAt.getTime() + Math.max(bufferMinutes, other.bufferMinutes) * 60000 &&
          slot.end.getTime() + Math.max(bufferMinutes, other.bufferMinutes) * 60000 >
            other.startAt.getTime(),
      )
    ) {
      throw new HttpError(
        409,
        'Ten termin jest już zarezerwowany lub oczekuje na płatność. Wybierz inny.',
      );
    }
    const busy = await getGoogleBusy(
      new Date(slot.start.getTime() - buffer),
      new Date(slot.end.getTime() + buffer),
    );
    if (
      busy.some(
        (other) =>
          slot.start.getTime() < other.end + buffer && slot.end.getTime() + buffer > other.start,
      )
    )
      throw new HttpError(409, 'Ten termin nie jest już dostępny.');
    const id = randomUUID();
    await tx.insert(records).values({
      id,
      accessHash,
      requestHash,
      reference: `booking.${hash(id)}`,
      name: input.name,
      email: input.email,
      service: input.service,
      label: service.label,
      total,
      date: input.date,
      time: input.time,
      timeZone: settings.timeZone,
      startAt: slot.start,
      endAt: slot.end,
      bufferMinutes,
      expiresAt: new Date(Date.now() + HOLD_MINUTES * 60000),
      status: total ? 'registering' : 'paid',
      consents: {
        privacy: true,
        terms: input.termsAccepted === true,
        at: new Date().toISOString(),
        version: env('LEGAL_VERSION', '1'),
      },
    });
    created = true;
    const [saved] = await tx.select().from(records).where(eq(records.id, id));
    return saved!;
  });
  if (!created)
    return {
      redirect:
        row.status === 'pending' && blocksBooking(row) && validTpayPaymentUrl(row.paymentUrl)
          ? row.paymentUrl
          : statusPath(input.accessToken),
    };
  if (!total) {
    // The durable paid state is retried by the worker if Google is temporarily unavailable.
    await finalizeBookingPayment(row.id).catch(() => undefined);
    return { redirect: statusPath(input.accessToken) };
  }
  try {
    const payment = await createTpayTransaction({
      orderId: row.reference,
      total,
      name: row.name,
      email: row.email,
      accessToken: input.accessToken,
      purpose: 'booking',
    });
    await db()
      .update(records)
      .set({ status: 'pending', paymentTitle: payment.title, paymentUrl: payment.url })
      .where(and(eq(records.id, row.id), eq(records.status, 'registering')));
    return { redirect: payment.url };
  } catch {
    // Do not retry an uncertain transaction-creation POST.
    await db()
      .update(records)
      .set({ status: 'registration_unknown' })
      .where(and(eq(records.id, row.id), eq(records.status, 'registering')));
    return { redirect: statusPath(input.accessToken) };
  }
}

async function reviewEmail(tx: Tx, row: Reservation, reason: string) {
  const html = `<p>Rezerwacja ${escapeHtml(row.id)}: ${escapeHtml(row.label)}, ${escapeHtml(row.date)} ${escapeHtml(row.time)}.</p><p>${escapeHtml(reason)} Skontaktuj się z nami przez stronę kontaktową. Nie opłacaj ponownie tej rezerwacji.</p>`;
  await enqueue(tx, `booking-review:${row.id}`, row.email, 'Rezerwacja wymaga wyjaśnienia', html);
  const owner = env('GOOGLE_OAUTH_OWNER_EMAIL');
  if (owner)
    await enqueue(
      tx,
      `booking-owner-review:${row.id}`,
      owner,
      'Płatność za wizytę wymaga sprawdzenia',
      html,
    );
}

export async function confirmBookingTpay(notification: TpayNotification) {
  await db().transaction(async (tx) => {
    await lock(tx);
    const [row] = await tx
      .select()
      .from(records)
      .where(eq(records.reference, notification.orderId))
      .for('update');
    if (!row) throw new HttpError(400, 'Nieznana rezerwacja.');
    if (
      (row.paymentTitle && row.paymentTitle !== notification.title) ||
      row.total !== notification.amount ||
      row.total <= 0
    )
      throw new HttpError(400, 'Niezgodne dane płatności.');
    // Signed notification binds an uncertain registration using its unguessable reference.
    if (!row.paymentTitle)
      await tx
        .update(records)
        .set({ paymentTitle: notification.title })
        .where(eq(records.id, row.id));
    if (row.status === 'refunded') return;
    if (notification.status === 'chargeback') {
      await tx.update(records).set({ status: 'refunded' }).where(eq(records.id, row.id));
      await reviewEmail(
        tx,
        row,
        'TPay potwierdził zwrot. Status wizyty wymaga uzgodnienia z dietetykiem.',
      );
      return;
    }
    if (['paid', 'confirmed', 'review'].includes(row.status)) return;
    if (notification.paid !== row.total || row.expiresAt.getTime() <= Date.now()) {
      await tx.update(records).set({ status: 'review' }).where(eq(records.id, row.id));
      await reviewEmail(
        tx,
        row,
        'Płatność dotarła po wygaśnięciu blokady terminu lub jej kwota wymaga sprawdzenia. Wizyta nie jest potwierdzona.',
      );
      return;
    }
    await tx.update(records).set({ status: 'paid' }).where(eq(records.id, row.id));
  });
}

export async function finalizeBookingPayment(id: string) {
  await db().transaction(async (tx) => {
    await lock(tx);
    const [row] = await tx.select().from(records).where(eq(records.id, id)).for('update');
    if (!row || row.status !== 'paid') return;
    const googleId = eventId(row.id);
    const existing = await getGoogleEvent(googleId);
    if (existing) {
      if (
        existing.status === 'cancelled' ||
        existing.description !== `Rezerwacja konsultacji online.\nKontakt: ${row.email}` ||
        Date.parse(existing.start?.dateTime) !== row.startAt.getTime() ||
        Date.parse(existing.end?.dateTime) !== row.endAt.getTime()
      ) {
        await tx.update(records).set({ status: 'review' }).where(eq(records.id, id));
        await reviewEmail(
          tx,
          row,
          'Wydarzenie w kalendarzu zostało zmienione. Sprawdzamy termin wizyty.',
        );
        return;
      }
    } else {
      const buffer = row.bufferMinutes * 60000;
      const busy = await getGoogleBusy(
        new Date(row.startAt.getTime() - buffer),
        new Date(row.endAt.getTime() + buffer),
      );
      if (
        row.startAt.getTime() <= Date.now() ||
        busy.some(
          (other) =>
            row.startAt.getTime() < other.end + buffer &&
            row.endAt.getTime() + buffer > other.start,
        )
      ) {
        await tx.update(records).set({ status: 'review' }).where(eq(records.id, id));
        await reviewEmail(
          tx,
          row,
          'Termin przestał być dostępny w kalendarzu. Uzgodnimy inny termin lub zwrot.',
        );
        return;
      }
      // Stable event ID allows recovery after a timeout or a DB rollback after Google succeeded.
      await createGoogleEvent({
        id: googleId,
        name: row.name,
        email: row.email,
        start: row.startAt.toISOString(),
        end: row.endAt.toISOString(),
        timeZone: row.timeZone,
        summary: row.label,
      });
    }
    await tx.update(records).set({ status: 'confirmed' }).where(eq(records.id, id));
    await enqueue(
      tx,
      `booking-confirmed:${id}`,
      row.email,
      'Potwierdzenie rezerwacji konsultacji',
      `<p>Cześć ${escapeHtml(row.name)}!</p><p>Potwierdzamy rezerwację: ${escapeHtml(row.label)}.</p><p>${escapeHtml(row.date)}, godz. ${escapeHtml(row.time)} (${escapeHtml(row.timeZone)}).</p><p>${row.total ? `Płatność ${(row.total / 100).toFixed(2)} zł została potwierdzona.` : 'Rozmowa jest bezpłatna.'}</p>`,
    );
  });
}

export async function processBookingPayments() {
  if (env('BOOKING_PAYMENTS_ENABLED') !== 'true') return;
  const rows = await db()
    .select({ id: records.id })
    .from(records)
    .where(eq(records.status, 'paid'))
    .limit(20);
  for (const row of rows) {
    try {
      await finalizeBookingPayment(row.id);
    } catch {
      console.error('Booking calendar finalization pending', { bookingId: row.id });
    }
  }
}

export async function bookingPaymentStatus(access: string) {
  const [row] = await db()
    .select()
    .from(records)
    .where(eq(records.accessHash, hash(access)));
  if (!row) throw new HttpError(404, 'Nie znaleziono rezerwacji.');
  const expired = pending.includes(row.status) && !blocksBooking(row);
  return {
    id: row.id,
    status: expired ? 'expired' : row.status,
    label: row.label,
    total: row.total,
    date: row.date,
    time: row.time,
    timeZone: row.timeZone,
    expiresAt: row.expiresAt.toISOString(),
    paymentUrl:
      !expired && row.status === 'pending' && validTpayPaymentUrl(row.paymentUrl)
        ? row.paymentUrl
        : null,
  };
}
