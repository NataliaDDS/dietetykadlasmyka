import { pgTable, text, integer, timestamp, jsonb } from 'drizzle-orm/pg-core';
export const bookingPaymentLocks = pgTable('booking_payment_locks', {
  id: text('id').primaryKey(),
});
export const bookingPayments = pgTable('booking_payments', {
  id: text('id').primaryKey(),
  accessHash: text('access_hash').notNull().unique(),
  requestHash: text('request_hash').notNull(),
  reference: text('reference').notNull().unique(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  service: text('service').notNull(),
  label: text('label').notNull(),
  total: integer('total').notNull(),
  date: text('date').notNull(),
  time: text('time').notNull(),
  timeZone: text('time_zone').notNull(),
  startAt: timestamp('start_at').notNull(),
  endAt: timestamp('end_at').notNull(),
  bufferMinutes: integer('buffer_minutes').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  status: text('status').notNull(),
  paymentTitle: text('payment_title').unique(),
  paymentUrl: text('payment_url'),
  consents: jsonb('consents').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
