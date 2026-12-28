// Menjalankan file SQL ke database lewat node-postgres (tanpa perlu psql).
// Pemakaian:  node scripts/run-sql.js db/schema.sql
import { readFileSync } from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import pg from 'pg';

const fileArg = process.argv[2];
if (!fileArg) {
  console.error('Pemakaian: node scripts/run-sql.js <file.sql>');
  process.exit(1);
}

const filePath = path.resolve(process.cwd(), fileArg);
const sql = readFileSync(filePath, 'utf8');

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL belum diatur — salin .env.example menjadi .env lalu isi nilainya.');
  process.exit(1);
}

// SSL otomatis untuk host non-lokal (mis. pooler Supabase)
const autoSsl = !/(localhost|127\.0\.0\.1)/.test(databaseUrl);
const useSsl =
  process.env.DATABASE_SSL === 'true' ||
  (process.env.DATABASE_SSL === undefined && autoSsl);

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: useSsl ? { rejectUnauthorized: false } : undefined,
});

try {
  await client.connect();
  await client.query(sql); // simple query protocol — multi-statement diperbolehkan
  console.log(`OK: ${fileArg} berhasil dijalankan ke database.`);
} catch (err) {
  console.error(`GAGAL menjalankan ${fileArg}:`);
  console.error(err.message);
  process.exit(1);
} finally {
  await client.end();
}
