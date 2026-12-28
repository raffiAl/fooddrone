// Autentikasi mock Tahap 2 — Kontrak API Bab 2.2.
// Pelanggan dan merchant sama-sama mengirim header x-user-id (UUID tabel users).
// Endpoint merchant tambahan memvalidasi keanggotaan merchant_users (role OWNER)
// untuk meniru kebijakan RLS Supabase milik tim (is_merchant_of).
import { query } from './db.js';
import { ApiError } from './errors.js';

function readUserId(req) {
  const raw = req.get('x-user-id');
  if (!raw) {
    throw new ApiError(
      401,
      'MISSING_AUTH',
      "Header x-user-id wajib diisi (autentikasi mock Tahap 2 — daftar ID seed ada di README)"
    );
  }
  const UUID_RE =
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  if (typeof raw !== 'string' || !UUID_RE.test(raw)) {
    throw new ApiError(401, 'MISSING_AUTH', 'Header x-user-id harus berupa UUID yang sah');
  }
  return raw;
}

export function requireUser(req, _res, next) {
  try {
    req.userId = readUserId(req);
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireMerchantUser(req, _res, next) {
  try {
    const userId = readUserId(req);
    const { rows } = await query(
      'SELECT merchant_id FROM merchant_users WHERE user_id = $1',
      [userId]
    );
    if (rows.length === 0) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'User tidak terdaftar sebagai anggota merchant mana pun (tabel merchant_users)'
      );
    }
    req.userId = userId;
    req.merchantIds = rows.map((r) => r.merchant_id);
    next();
  } catch (err) {
    next(err);
  }
}
