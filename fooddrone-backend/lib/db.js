// Lapisan akses database — node-postgres (pg) dengan connection pool.
// Bekerja dengan PostgreSQL lokal maupun Supabase (cukup ganti DATABASE_URL).
//
// Catatan penting: pool sengaja TIDAK memakai prepared statement bernama,
// sehingga aman dipakai lewat connection pooler Supabase (mode transaction).
import pg from 'pg';
import { config } from './config.js';

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 30_000,
});

export function query(text, params) {
  return pool.query(text, params);
}

// Jalankan fn di dalam satu transaksi: BEGIN ... COMMIT, ROLLBACK bila error.
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // abaikan kegagalan rollback
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function testConnection() {
  await pool.query('SELECT 1');
}
