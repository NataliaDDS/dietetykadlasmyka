import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  int,
  json,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

const id = () => char('id', { length: 36 }).primaryKey().$defaultFn(randomUUID);
const created = (name = 'created_at') =>
  timestamp(name, { mode: 'date' }).notNull().defaultNow();
const idRef = (name: string) => char(name, { length: 36 });
const short = (name: string, length = 191) => varchar(name, { length });

export const googleOAuthRecords = mysqlTable('google_oauth_records', {
  id: short('id').primaryKey(),
  revision: char('revision', { length: 36 }).notNull(),
  payload: text('payload').notNull(),
});

export const bookingPaymentLocks = mysqlTable('booking_payment_locks', {
  id: short('id').primaryKey(),
});
export const bookingPayments = mysqlTable('booking_payments', {
  id: id(),
  accessHash: char('access_hash', { length: 64 }).notNull().unique(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  reference: short('reference').notNull().unique(),
  name: short('name').notNull(),
  email: short('email', 254).notNull(),
  service: short('service').notNull(),
  label: text('label').notNull(),
  total: int('total').notNull(),
  date: short('date', 10).notNull(),
  time: short('time', 5).notNull(),
  timeZone: short('time_zone').notNull(),
  startAt: timestamp('start_at', { mode: 'date' }).notNull(),
  endAt: timestamp('end_at', { mode: 'date' }).notNull(),
  bufferMinutes: int('buffer_minutes').notNull(),
  expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
  status: short('status').notNull(),
  paymentTitle: short('payment_title').unique(),
  paymentUrl: text('payment_url'),
  consents: json('consents').notNull(),
  createdAt: created(),
});

export const customers = mysqlTable('customers', {
  id: id(), email: short('email').notNull().unique(), name: short('name').notNull(), createdAt: created(),
});
export const orders = mysqlTable('orders', {
  id: id(), customerId: idRef('customer_id').notNull().references(() => customers.id), email: short('email').notNull(), name: short('name').notNull(), phone: short('phone'), status: short('status').notNull().default('pending'), total: int('total').notNull(), shipping: int('shipping').notNull(), currency: short('currency', 3).notNull().default('PLN'), shippingMethod: short('shipping_method'), address: json('address').$type<Record<string, string>>(), invoice: json('invoice').$type<Record<string, string>>(), consents: json('consents').notNull(), accessHash: char('access_hash', { length: 64 }).notNull(), idempotencyKey: char('idempotency_key', { length: 36 }).notNull().unique(), requestHash: char('request_hash', { length: 64 }).notNull(), createdAt: created(), paidAt: timestamp('paid_at', { mode: 'date' }), updatedAt: created('updated_at'),
}, (table) => [check('order_total_positive', sql`${table.total} > 0`)]);
export const orderItems = mysqlTable('order_items', {
  id: id(), orderId: idRef('order_id').notNull().references(() => orders.id), productId: short('product_id').notNull(), sku: short('sku').notNull(), name: short('name').notNull(), type: short('type').notNull(), quantity: int('quantity').notNull(), unitPrice: int('unit_price').notNull(), taxRate: int('tax_rate').notNull(), assetKey: short('asset_key'),
}, (table) => [check('item_quantity_positive', sql`${table.quantity} > 0`), uniqueIndex('order_product_unique').on(table.orderId, table.productId)]);
export const payments = mysqlTable('payments', {
  id: id(), orderId: idRef('order_id').notNull().unique().references(() => orders.id), sessionId: short('session_id').notNull().unique(), p24OrderId: short('p24_order_id').unique(), token: short('token'), status: short('status').notNull().default('registering'), lastError: text('last_error'), createdAt: created(),
});
export const paymentEvents = mysqlTable('payment_events', {
  id: id(), orderId: idRef('order_id').references(() => orders.id), eventKey: short('event_key').notNull().unique(), kind: short('kind').notNull(), data: json('data'), createdAt: created(),
});
export const shipments = mysqlTable('shipments', {
  id: id(), orderId: idRef('order_id').notNull().unique().references(() => orders.id), status: short('status').notNull().default('preparing'), tracking: short('tracking'), updatedAt: created('updated_at'),
});
export const entitlements = mysqlTable('digital_entitlements', {
  id: id(), orderId: idRef('order_id').notNull().references(() => orders.id), itemId: idRef('item_id').notNull().unique().references(() => orderItems.id), assetKey: short('asset_key').notNull(), active: boolean('active').notNull().default(true), createdAt: created(),
});
export const downloadTokens = mysqlTable('download_tokens', {
  id: id(), entitlementId: idRef('entitlement_id').notNull().references(() => entitlements.id), hash: char('hash', { length: 64 }).notNull().unique(), expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(), createdAt: created(),
});
export const inventory = mysqlTable('inventory', {
  productId: short('product_id').primaryKey(), available: int('available').notNull(), updatedAt: created('updated_at'),
}, (table) => [check('inventory_nonnegative', sql`${table.available} >= 0`)]);
export const inventoryMovements = mysqlTable('inventory_movements', {
  id: id(), productId: short('product_id').notNull().references(() => inventory.productId), orderId: idRef('order_id').references(() => orders.id), quantity: int('quantity').notNull(), kind: short('kind').notNull(), key: short('key').notNull().unique(), createdAt: created(),
});
export const adminUsers = mysqlTable('admin_users', {
  id: id(), email: short('email').notNull().unique(), passwordHash: short('password_hash').notNull(), active: boolean('active').notNull().default(true), createdAt: created(),
});
export const adminSessions = mysqlTable('admin_sessions', {
  id: id(), userId: idRef('user_id').notNull().references(() => adminUsers.id), hash: char('hash', { length: 64 }).notNull().unique(), expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(), createdAt: created(),
});
export const auditLogs = mysqlTable('audit_logs', {
  id: id(), adminId: idRef('admin_id').references(() => adminUsers.id), orderId: idRef('order_id').references(() => orders.id), action: short('action').notNull(), data: json('data'), createdAt: created(),
});
export const emailOutbox = mysqlTable('email_outbox', {
  id: id(), key: short('key').notNull().unique(), to: short('recipient').notNull(), subject: short('subject').notNull(), html: text('html').notNull(), attempts: int('attempts').notNull().default(0), nextAttempt: timestamp('next_attempt', { mode: 'date' }).notNull().defaultNow(), sentAt: timestamp('sent_at', { mode: 'date' }), lastError: text('last_error'), createdAt: created(),
});
export const rateLimits = mysqlTable('rate_limits', {
  key: char('key', { length: 64 }).primaryKey(), count: int('count').notNull(), resetAt: timestamp('reset_at', { mode: 'date' }).notNull(),
});
export const newsletter = mysqlTable('newsletter_subscribers', {
  id: id(), email: short('email').notNull().unique(), name: short('name').notNull(), status: short('status').notNull().default('pending'), confirmHash: char('confirm_hash', { length: 64 }).notNull(), unsubscribeHash: char('unsubscribe_hash', { length: 64 }).notNull(), createdAt: created(),
});
export const bookings = mysqlTable('bookings', {
  id: id(), name: short('name').notNull(), email: short('email').notNull(), startAt: timestamp('start_at', { mode: 'date' }).notNull(), endAt: timestamp('end_at', { mode: 'date' }).notNull(), googleEventId: short('google_event_id').notNull().unique(), status: short('status').notNull().default('confirmed'), createdAt: created(),
}, (table) => [check('booking_end_after_start', sql`${table.endAt} > ${table.startAt}`), uniqueIndex('booking_start_at_unique').on(table.startAt)]);
