import 'dotenv/config';
import mysql from 'mysql2/promise';

if (!process.env.DATABASE_URL) throw new Error('Missing DATABASE_URL.');
const connection = await mysql.createConnection(process.env.DATABASE_URL);
try {
  // Only this new table; safe for databases previously imported manually.
  await connection.execute(`CREATE TABLE IF NOT EXISTS google_oauth_records (
    id varchar(191) NOT NULL PRIMARY KEY,
    revision char(36) NOT NULL,
    payload text NOT NULL
  )`);
  await connection.execute('SELECT id, revision, payload FROM google_oauth_records LIMIT 0');
  console.log('Google OAuth MariaDB table ready.');
} finally {
  await connection.end();
}
