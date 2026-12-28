// Endpoint katalog — Kontrak API Bab 5 (publik, tanpa header).
import { Router } from 'express';
import { query } from '../lib/db.js';
import { ApiError } from '../lib/errors.js';
import { vString } from '../lib/validate.js';

const router = Router();

// 5.1 Daftar merchant aktif — query opsional: q (cari nama, case-insensitive)
router.get('/', async (req, res) => {
  const q = vString(req.query.q, 'q', { maxLength: 100 });
  const params = [];
  let sql = `
    SELECT id, name, description, address, lat, lng, emoji, logo_url, cover_url, is_active
      FROM merchants
     WHERE is_active = true`;
  if (q) {
    params.push(`%${q}%`);
    sql += ` AND name ILIKE $1`;
  }
  sql += ' ORDER BY name ASC';

  const { rows } = await query(sql, params);
  res.json({ success: true, data: rows });
});

// 5.2 Detail merchant beserta menu
router.get('/:id', async (req, res) => {
  const merchantRes = await query(
    `SELECT id, name, description, address, lat, lng, emoji, logo_url, cover_url, is_active
       FROM merchants
      WHERE id = $1`,
    [req.params.id]
  );
  const merchant = merchantRes.rows[0];
  if (!merchant) throw new ApiError(404, 'NOT_FOUND', 'Merchant tidak ditemukan');

  const menuRes = await query(
    `SELECT id, name, description, price, category, emoji, is_available, image_url, preparation_time_minutes
       FROM menu_items
      WHERE merchant_id = $1
      ORDER BY category ASC NULLS LAST, name ASC`,
    [merchant.id]
  );

  res.json({ success: true, data: { ...merchant, menu_items: menuRes.rows } });
});

export default router;
