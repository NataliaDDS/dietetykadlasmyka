import mysql from 'mysql2/promise';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.MARIADB_TEST_URL;
const suite = url ? describe : describe.skip;

suite('MariaDB — równoczesna rezerwacja ostatniej sztuki', () => {
  let pool: mysql.Pool;

  beforeAll(async () => {
    pool = mysql.createPool(url!);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS inventory_concurrency_test (
        product_id varchar(191) PRIMARY KEY,
        available int NOT NULL
      ) ENGINE=InnoDB
    `);
    await pool.query(
      'INSERT INTO inventory_concurrency_test (product_id, available) VALUES (?, 1) ON DUPLICATE KEY UPDATE available = 1',
      ['last-item'],
    );
  });

  afterAll(async () => {
    await pool.query('DROP TABLE IF EXISTS inventory_concurrency_test');
    await pool.end();
  });

  it('blokuje drugi checkout i nie pozwala zejść poniżej zera', async () => {
    const first = await pool.getConnection();
    const second = await pool.getConnection();
    try {
      await first.beginTransaction();
      await second.beginTransaction();
      const [[locked]] = await first.query<mysql.RowDataPacket[]>(
        'SELECT available FROM inventory_concurrency_test WHERE product_id = ? FOR UPDATE',
        ['last-item'],
      );
      expect(locked.available).toBe(1);

      const waiting = second.query<mysql.RowDataPacket[]>(
        'SELECT available FROM inventory_concurrency_test WHERE product_id = ? FOR UPDATE',
        ['last-item'],
      );
      await first.query(
        'UPDATE inventory_concurrency_test SET available = available - 1 WHERE product_id = ? AND available >= 1',
        ['last-item'],
      );
      await first.commit();

      const [[afterWait]] = await waiting;
      expect(afterWait.available).toBe(0);
      await second.rollback();
    } finally {
      first.release();
      second.release();
    }
  });
});
