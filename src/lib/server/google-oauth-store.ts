import { randomUUID, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from './db';
import { googleOAuthRecords } from './schema';
import { env } from './env';

function key() {
  const value = env('GOOGLE_OAUTH_ENCRYPTION_KEY') || env('SANITY_ORDERS_ENCRYPTION_KEY');
  if (!/^[a-f\d]{64}$/i.test(value)) throw new Error('Configure GOOGLE_OAUTH_ENCRYPTION_KEY (64 hex characters).');
  return Buffer.from(value, 'hex');
}
export function seal(value: unknown, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64')).join('.');
}
export function unseal(value: string, context: string) {
  const [iv, tag, encrypted] = value.split('.').map(part => Buffer.from(part, 'base64'));
  const cipher = createDecipheriv('aes-256-gcm', key(), iv!);
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(tag!);
  return JSON.parse(Buffer.concat([cipher.update(encrypted!), cipher.final()]).toString('utf8'));
}
export async function readRecord(id: string) {
  const [record] = await db().select().from(googleOAuthRecords).where(eq(googleOAuthRecords.id, id));
  return record;
}
export async function saveRecord(id: string, payload: string) {
  const record = { id, payload, revision: randomUUID() };
  await db().insert(googleOAuthRecords).values(record).onDuplicateKeyUpdate({ set: record });
}
export async function consumeRecord(id: string, revision: string) {
  // Compare-and-delete: concurrent callbacks and replaced attempts cannot both succeed.
  const [result] = await db().delete(googleOAuthRecords).where(and(
    eq(googleOAuthRecords.id, id), eq(googleOAuthRecords.revision, revision),
  ));
  if (result.affectedRows !== 1) throw new Error('OAuth attempt already consumed or replaced.');
}
