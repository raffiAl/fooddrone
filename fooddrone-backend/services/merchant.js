// Panel merchant — Kontrak API Bab 8.
// Autentikasi: user terdaftar di merchant_users (role OWNER) untuk merchant
// terkait; user biasa mendapat FORBIDDEN 403.
import { query, withTransaction } from '../lib/db.js';
import { ApiError } from '../lib/errors.js';
import { vString } from '../lib/validate.js';
import { processQueue } from './dispatch.js';

// Ambil transaksi milik salah satu merchant user (atau null)
async function fetchMerchantTransaction(client, id, merchantIds) {
  const { rows } = await client.query(
    `SELECT t.*, m.lat AS merchant_lat, m.lng AS merchant_lng
       FROM transactions t
       JOIN merchants m ON m.id = t.merchant_id
      WHERE t.id = $1 AND t.merchant_id = ANY($2)
      FOR UPDATE OF t`,
    [id, merchantIds]
  );
  return rows[0] || null;
}

async function getDeliverySummary(transactionId) {
  const { rows } = await query(
    `SELECT d.id, d.delivery_status, f.code AS drone_code, f.battery AS drone_battery
       FROM deliveries d
       LEFT JOIN fleet_drones f ON f.id = d.drone_id
      WHERE d.transaction_id = $1`,
    [transactionId]
  );
  const d = rows[0];
  if (!d) return null;
  return {
    id: d.id,
    delivery_status: d.delivery_status,
    drone: d.drone_code ? { code: d.drone_code, battery: d.drone_battery } : null,
  };
}

// ------------------------------------------------------------
// 8.1 Daftar pesanan merchant
// ------------------------------------------------------------

export async function listMerchantTransactions(merchantIds, statusFilter) {
  const params = [merchantIds];
  let sql = `
    SELECT t.id, t.code, t.status, t.payment_status, t.total,
           u.full_name AS customer_name,
           (SELECT count(*)::int4 FROM transaction_items ti WHERE ti.transaction_id = t.id) AS items_count,
           t.destination_lat, t.destination_lng, t.note, t.placed_at
      FROM transactions t
      JOIN users u ON u.id = t.user_id
     WHERE t.merchant_id = ANY($1)`;
  if (statusFilter) {
    params.push(statusFilter);
    sql += ` AND t.status = $${params.length}`;
  }
  sql += ' ORDER BY t.created_at DESC';

  const { rows } = await query(sql, params);
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    status: r.status,
    payment_status: r.payment_status,
    total: r.total,
    customer_name: r.customer_name,
    items_count: r.items_count,
    destination: { lat: r.destination_lat, lng: r.destination_lng },
    note: r.note,
    placed_at: r.placed_at,
  }));
}

// ------------------------------------------------------------
// 8.2 Menerima pesanan
// ------------------------------------------------------------

export async function acceptTransaction(userId, merchantIds, id) {
  const txResult = await withTransaction(async (client) => {
    const t = await fetchMerchantTransaction(client, id, merchantIds);
    if (!t) throw new ApiError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan');

    if (t.status !== 'PENDING') {
      throw new ApiError(409, 'INVALID_STATE', `Pesanan hanya bisa diterima saat status PENDING (saat ini ${t.status})`, {
        current_status: t.status,
      });
    }
    if (t.payment_status !== 'PAID') {
      throw new ApiError(409, 'INVALID_STATE', 'Pesanan belum lunas — merchant hanya bisa menerima pesanan yang sudah dibayar', {
        payment_status: t.payment_status,
      });
    }

    const updateRes = await client.query(
      `UPDATE transactions SET status = 'PREPARING', preparing_at = now()
        WHERE id = $1 RETURNING preparing_at`,
      [id]
    );

    // Baris deliveries dibuat di sini; dispatch (Bab 10.2) dijalankan setelah commit.
    await client.query(
      `INSERT INTO deliveries
         (transaction_id, delivery_status, pickup_latitude, pickup_longitude,
          destination_latitude, destination_longitude)
       VALUES ($1, 'PENDING_ASSIGNMENT', $2, $3, $4, $5)`,
      [id, t.merchant_lat, t.merchant_lng, t.destination_lat, t.destination_lng]
    );

    await client.query(
      `INSERT INTO transaction_status_history
         (transaction_id, old_status, new_status, changed_by, note)
       VALUES ($1, 'PENDING', 'PREPARING', $2, 'Diterima merchant, makanan dimasak')`,
      [id, userId]
    );

    return { preparing_at: updateRes.rows[0].preparing_at };
  });

  // Trigger dispatch #3: pesanan baru diterima merchant
  await processQueue();

  const delivery = await getDeliverySummary(id);
  return {
    transaction: { id, status: 'PREPARING', preparing_at: txResult.preparing_at },
    delivery,
  };
}

// ------------------------------------------------------------
// 8.3 Menolak pesanan
// ------------------------------------------------------------

export async function rejectTransaction(userId, merchantIds, id, body) {
  const reason = vString(body?.reason, 'reason', { maxLength: 300 });

  return withTransaction(async (client) => {
    const t = await fetchMerchantTransaction(client, id, merchantIds);
    if (!t) throw new ApiError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan');

    if (t.status !== 'PENDING') {
      throw new ApiError(409, 'INVALID_STATE', `Pesanan hanya bisa ditolak saat status PENDING (saat ini ${t.status})`, {
        current_status: t.status,
      });
    }

    let paymentStatus = t.payment_status;
    if (t.payment_status === 'PAID') {
      await client.query(
        `UPDATE payments SET status = 'REFUNDED', updated_at = now()
          WHERE transaction_id = $1 AND status = 'PAID'`,
        [id]
      );
      paymentStatus = 'REFUNDED';
    }

    const cancelReason = `Ditolak merchant: ${reason || 'tanpa alasan'}`;
    const updateRes = await client.query(
      `UPDATE transactions
          SET status = 'CANCELLED', payment_status = $2,
              cancelled_at = now(), cancel_reason = $3
        WHERE id = $1
        RETURNING cancelled_at`,
      [id, paymentStatus, cancelReason]
    );

    await client.query(
      `INSERT INTO transaction_status_history
         (transaction_id, old_status, new_status, changed_by, note)
       VALUES ($1, 'PENDING', 'CANCELLED', $2, $3)`,
      [id, userId, reason ? `Ditolak merchant: ${reason}` : 'Ditolak merchant']
    );

    return {
      id,
      status: 'CANCELLED',
      payment_status: paymentStatus,
      cancelled_at: updateRes.rows[0].cancelled_at,
      cancel_reason: cancelReason,
    };
  });
}

// ------------------------------------------------------------
// 8.4 Menandai makanan siap
// ------------------------------------------------------------

export async function readyTransaction(userId, merchantIds, id) {
  return withTransaction(async (client) => {
    const t = await fetchMerchantTransaction(client, id, merchantIds);
    if (!t) throw new ApiError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan');

    if (t.status !== 'PREPARING') {
      throw new ApiError(409, 'INVALID_STATE', `Makanan hanya bisa ditandai siap saat status PREPARING (saat ini ${t.status})`, {
        current_status: t.status,
      });
    }

    const updateRes = await client.query(
      `UPDATE transactions SET status = 'READY', ready_at = now()
        WHERE id = $1 RETURNING ready_at`,
      [id]
    );

    await client.query(
      `INSERT INTO transaction_status_history
         (transaction_id, old_status, new_status, changed_by, note)
       VALUES ($1, 'PREPARING', 'READY', $2, 'Makanan siap diambil drone')`,
      [id, userId]
    );

    return { id, status: 'READY', ready_at: updateRes.rows[0].ready_at };
  });
}
