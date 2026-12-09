import 'dotenv/config';
import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';

if (!process.env.DATABASE_URL) throw new Error('Missing DATABASE_URL.');
const connection = await mysql.createConnection(process.env.DATABASE_URL);
try {
  const migration = await readFile(new URL('../drizzle-mariadb/0002_real_trauma.sql', import.meta.url), 'utf8');
  for (const statement of migration.split('--> statement-breakpoint')) {
    await connection.execute(statement.trim().replace(/^CREATE TABLE /, 'CREATE TABLE IF NOT EXISTS ').replace(/;$/, ' ENGINE=InnoDB;'));
  }
  await connection.execute('SELECT id, access_hash, reference, status, expires_at, consents FROM booking_payments LIMIT 0');
  const [tables] = await connection.execute("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('booking_payments', 'booking_payment_locks')");
  if (tables.length !== 2 || tables.some(table => table.ENGINE !== 'InnoDB')) throw new Error('Booking tables must use InnoDB.');
  console.log('Booking payments MariaDB tables ready.');
} finally {
  await connection.end();
}
