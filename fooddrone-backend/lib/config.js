// Konfigurasi terpusat — Kontrak API Bab 10.6.
// Seluruh angka perilaku backend hidup di file ini; nilai bisa dioverride
// lewat environment variable tanpa mengubah kode.
import 'dotenv/config';

const toInt = (value, fallback) => {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) ? Math.trunc(n) : fallback;
};

const databaseUrl = process.env.DATABASE_URL || '';

export const config = {
  port: toInt(process.env.PORT, 3000),
  databaseUrl,

  // SSL: eksplisit lewat DATABASE_SSL, atau otomatis aktif bila host-nya
  // bukan localhost/127.0.0.1 (mis. pooler Supabase).
  databaseSsl:
    process.env.DATABASE_SSL !== undefined
      ? process.env.DATABASE_SSL === 'true'
      : !/(localhost|127\.0\.0\.1)/.test(databaseUrl),

  // Konstanta bisnis (Kontrak API Bab 10.6)
  deliveryFeeFlat: toInt(process.env.DELIVERY_FEE_FLAT, 5000),
  minBatteryPercent: toInt(process.env.MIN_BATTERY_PERCENT, 30),
  droneSpeedMps: toInt(process.env.DRONE_SPEED_MPS, 10),
  transactionCodePrefix: process.env.TRANSACTION_CODE_PREFIX || 'FD',
  transactionCodeLength: 6,
  maxQtyPerItem: toInt(process.env.MAX_QTY_PER_ITEM, 50),
  recentPositionsLimit: toInt(process.env.RECENT_POSITIONS_LIMIT, 20),
};

if (!config.databaseUrl) {
  console.error('[fooddrone] DATABASE_URL belum diatur.');
  console.error('[fooddrone] Salin .env.example menjadi .env lalu isi string koneksi — lihat README.md.');
  process.exit(1);
}
