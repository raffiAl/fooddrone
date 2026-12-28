// Entry point lokal — menjalankan HTTP server biasa (bukan serverless).
// Untuk Vercel, entry point-nya adalah api/index.js.
import app from './app.js';
import { config } from './lib/config.js';
import { testConnection } from './lib/db.js';

async function main() {
  try {
    await testConnection();
  } catch (err) {
    console.error('[fooddrone] Gagal terhubung ke database:', err.message);
    console.error('[fooddrone] Periksa DATABASE_URL di file .env — lihat README.md bagian "Menjalankan di Lokal".');
    process.exit(1);
  }

  app.listen(config.port, () => {
    console.log(`[fooddrone] Backend berjalan di http://localhost:${config.port}/api`);
    console.log(`[fooddrone] Health check: http://localhost:${config.port}/api/health`);
  });
}

main();
