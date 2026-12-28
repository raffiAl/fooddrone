// Layanan transaksi pelanggan — Kontrak API Bab 6.
// Membuat pesanan, riwayat, detail, pembatalan, dan pelacakan.
import { randomBytes } from 'node:crypto';
import { query, withTransaction } from '../lib/db.js';
import { config } from '../lib/config.js';
import { ApiError } from '../lib/errors.js';
import { vUuid, vInt, vString, vLat, vLng } from '../lib/validate.js';
import { ACTIVE_DELIVERY_STATUSES, etaTo } from './dispatch.js';

// ------------------------------------------------------------
// Bentuk respons
// ------------------------------------------------------------

// Bentuk dasar — dipakai respons 201, riwayat (6.2), dan detail (6.3)
function baseShape(t) {
  return {
    id: t.id,
    code: t.code,
    status: t.status,
    payment_status: t.payment_status,
    payment_method: t.payment_method,
    user_id: t.user_id,
    merchant: {
      id: t.merchant_id,
      name: t.merchant_name,
      lat: t.merchant_lat,
      lng: t.merchant_lng,
    },
    subtotal: t.subtotal,
    delivery_fee: t.delivery_fee,
    total: t.total,
    destination: {
      lat: t.destination_lat,
      lng: t.destination_lng,
      address: t.address,
    },
    note: t.note,
    placed_at: t.placed_at,
  };
}

const TXN_SELECT = `
  SELECT t.*, m.name AS merchant_name, m.lat AS merchant_lat, m.lng AS merchant_lng
    FROM transactions t
    JOIN merchants m ON m.id = t.merchant_id
`;

async function fetchTransaction(id, userId) {
  const { rows } = await query(`${TXN_SELECT} WHERE t.id = $1 AND t.user_id = $2`, [id, userId]);
  return rows[0] || null;
}

async function fetchItems(transactionId) {
  const { rows } = await query(
    `SELECT menu_item_id, name, price, qty, subtotal
       FROM transaction_items
      WHERE transaction_id = $1
      ORDER BY name ASC`,
    [transactionId]
  );
  return rows;
}

async function fetchDeliveryBlock(transactionId) {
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

async function fetchPaymentBlock(transactionId) {
  const { rows } = await query(
    `SELECT status, payment_method AS method, paid_at
       FROM payments
      WHERE transaction_id = $1
      ORDER BY created_at DESC
      LIMIT 1`,
    [transactionId]
  );
  return rows[0] || null;
}

// ------------------------------------------------------------
// 6.1 Membuat pesanan (checkout)
// ------------------------------------------------------------

function generateCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let suffix = '';
  for (let i = 0; i < config.transactionCodeLength; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${config.transactionCodePrefix}-${suffix}`;
}

export async function createTransaction(userId, body) {
  // User harus ada di tabel users (autentikasi mock)
  const userCheck = await query('SELECT 1 FROM users WHERE id = $1', [userId]);
  if (userCheck.rowCount === 0) {
    throw new ApiError(401, 'MISSING_AUTH', 'x-user-id tidak dikenal — user tidak ada di tabel users (lihat Data Seed di README)');
  }

  const merchantId = vUuid(body?.merchant_id, 'merchant_id');
  const destinationLat = vLat(body?.destination_lat, 'destination_lat');
  const destinationLng = vLng(body?.destination_lng, 'destination_lng');
  const address = vString(body?.address, 'address', { maxLength: 300 });
  const note = vString(body?.note, 'note', { maxLength: 300 });

  if (!Array.isArray(body?.items) || body.items.length === 0) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'items wajib berupa array berisi minimal satu item');
  }
  if (body.items.length > 50) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'items maksimal 50 baris');
  }

  // Validasi tiap item + gabungkan menu_item_id yang sama
  const qtyByItem = new Map();
  for (const item of body.items) {
    const menuItemId = vUuid(item?.menu_item_id, 'items[].menu_item_id');
    const qty = vInt(item?.qty, 'items[].qty', { min: 1, max: config.maxQtyPerItem });
    const total = (qtyByItem.get(menuItemId) || 0) + qty;
    if (total > config.maxQtyPerItem) {
      throw new ApiError(422, 'VALIDATION_ERROR', `Total qty untuk satu menu_item_id maksimal ${config.maxQtyPerItem}`);
    }
    qtyByItem.set(menuItemId, total);
  }
  const menuItemIds = [...qtyByItem.keys()];

  const created = await withTransaction(async (client) => {
    const merchantRes = await client.query(
      'SELECT id, name, lat, lng, is_active FROM merchants WHERE id = $1',
      [merchantId]
    );
    const merchant = merchantRes.rows[0];
    if (!merchant) throw new ApiError(404, 'NOT_FOUND', 'Merchant tidak ditemukan');
    if (!merchant.is_active) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'Merchant sedang tidak aktif (is_active false)');
    }

    const menuRes = await client.query(
      `SELECT id, name, price, merchant_id, is_available
         FROM menu_items
        WHERE id = ANY($1)`,
      [menuItemIds]
    );
    const menuById = new Map(menuRes.rows.map((r) => [r.id, r]));

    const missing = menuItemIds.filter((id) => !menuById.has(id));
    if (missing.length > 0) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'Ada menu_item_id yang tidak ditemukan', { missing_menu_item_ids: missing });
    }
    const wrongMerchant = menuRes.rows.filter((r) => r.merchant_id !== merchantId);
    if (wrongMerchant.length > 0) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'Ada item yang bukan milik merchant ini', {
        offending_menu_item_ids: wrongMerchant.map((r) => r.id),
      });
    }
    const unavailable = menuRes.rows.filter((r) => !r.is_available);
    if (unavailable.length > 0) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'Ada item yang sedang habis', {
        unavailable_items: unavailable.map((r) => r.name),
      });
    }

    // Harga dihitung sepenuhnya dari database — harga dari klien diabaikan
    let subtotal = 0;
    const itemRows = menuItemIds.map((id) => {
      const menu = menuById.get(id);
      const qty = qtyByItem.get(id);
      const lineSubtotal = menu.price * qty;
      subtotal += lineSubtotal;
      return { menu, qty, lineSubtotal };
    });
    const deliveryFee = config.deliveryFeeFlat;
    const total = subtotal + deliveryFee;

    // Kode transaksi FD-XXXXXX (ulangi bila tabrakan, sangat jarang)
    let transaction = null;
    for (let attempt = 0; attempt < 5 && !transaction; attempt += 1) {
      try {
        const insertRes = await client.query(
          `INSERT INTO transactions
             (code, user_id, merchant_id, status, subtotal, delivery_fee, total,
              payment_method, payment_status, destination_lat, destination_lng,
              address, note, placed_at)
           VALUES ($1, $2, $3, 'PENDING', $4, $5, $6, NULL, 'UNPAID', $7, $8, $9, $10, now())
           RETURNING *`,
          [generateCode(), userId, merchantId, subtotal, deliveryFee, total, destinationLat, destinationLng, address, note]
        );
        transaction = insertRes.rows[0];
      } catch (err) {
        if (err.code === '23505') continue; // kode tabrakan — coba lagi
        throw err;
      }
    }
    if (!transaction) throw new ApiError(500, 'INTERNAL', 'Gagal membuat kode transaksi unik');

    for (const { menu, qty, lineSubtotal } of itemRows) {
      await client.query(
        `INSERT INTO transaction_items
           (transaction_id, menu_item_id, name, price, qty, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [transaction.id, menu.id, menu.name, menu.price, qty, lineSubtotal]
      );
    }

    await client.query(
      `INSERT INTO transaction_status_history
         (transaction_id, old_status, new_status, changed_by, note)
       VALUES ($1, NULL, 'PENDING', $2, 'Pesanan dibuat, menunggu pembayaran')`,
      [transaction.id, userId]
    );

    return { transaction, merchant, itemRows };
  });

  const t = { ...created.transaction, merchant_name: created.merchant.name, merchant_lat: created.merchant.lat, merchant_lng: created.merchant.lng };
  return {
    ...baseShape(t),
    items: created.itemRows.map(({ menu, qty, lineSubtotal }) => ({
      menu_item_id: menu.id,
      name: menu.name,
      price: menu.price,
      qty,
      subtotal: lineSubtotal,
    })),
  };
}

// ------------------------------------------------------------
// 6.2 Riwayat transaksi
// ------------------------------------------------------------

export async function listTransactions(userId, statusFilter) {
  const params = [userId];
  let sql = `${TXN_SELECT} WHERE t.user_id = $1`;
  if (statusFilter) {
    params.push(statusFilter);
    sql += ` AND t.status = $${params.length}`;
  }
  sql += ' ORDER BY t.created_at DESC';
  const { rows } = await query(sql, params);
  return rows.map(baseShape);
}

// ------------------------------------------------------------
// 6.3 Detail transaksi
// ------------------------------------------------------------

export async function getTransactionDetail(userId, id) {
  const t = await fetchTransaction(id, userId);
  if (!t) throw new ApiError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan');
  const [items, delivery, payment] = await Promise.all([
    fetchItems(id),
    fetchDeliveryBlock(id),
    fetchPaymentBlock(id),
  ]);
  return {
    ...baseShape(t),
    preparing_at: t.preparing_at,
    ready_at: t.ready_at,
    pickup_at: t.pickup_at,
    delivering_at: t.delivering_at,
    delivered_at: t.delivered_at,
    cancelled_at: t.cancelled_at,
    cancel_reason: t.cancel_reason,
    items,
    delivery,
    payment,
  };
}

// ------------------------------------------------------------
// 6.4 Membatalkan transaksi
// ------------------------------------------------------------

export async function cancelTransaction(userId, id, body) {
  const reason = vString(body?.reason, 'reason', { maxLength: 300 });

  const result = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `${TXN_SELECT} WHERE t.id = $1 AND t.user_id = $2 FOR UPDATE OF t`,
      [id, userId]
    );
    const t = rows[0];
    if (!t) throw new ApiError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan');

    if (!['PENDING', 'PREPARING', 'READY'].includes(t.status)) {
      throw new ApiError(409, 'INVALID_STATE', `Transaksi tidak dapat dibatalkan karena status sudah ${t.status}`, {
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

    // Tarik pulang drone yang sedang bertugas (bila ada)
    const deliveryRes = await client.query(
      `SELECT id, drone_id FROM deliveries
        WHERE transaction_id = $1 AND delivery_status = ANY($2)`,
      [id, ACTIVE_DELIVERY_STATUSES]
    );
    const delivery = deliveryRes.rows[0];
    if (delivery) {
      await client.query(
        `UPDATE drone_operations
            SET status = 'ABORTED', completed_at = now(),
                notes = COALESCE(notes || ' | ', '') || 'Dibatalkan pelanggan'
          WHERE delivery_id = $1 AND status = 'ACTIVE'`,
        [delivery.id]
      );
      await client.query(
        `UPDATE deliveries
            SET delivery_status = 'ABORTED', drone_id = NULL,
                failure_reason = 'Dibatalkan pelanggan', estimated_arrival = NULL, updated_at = now()
          WHERE id = $1`,
        [delivery.id]
      );
      if (delivery.drone_id) {
        await client.query(
          `UPDATE fleet_drones
              SET status = 'RETURNING_HOME', task_transaction_id = NULL, updated_at = now()
            WHERE id = $1`,
          [delivery.drone_id]
        );
      }
      await client.query('UPDATE transactions SET drone_id = NULL WHERE id = $1', [id]);
    }

    const cancelReason = reason || 'Dibatalkan pelanggan';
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
       VALUES ($1, $2, 'CANCELLED', $3, $4)`,
      [id, t.status, userId, reason ? `Dibatalkan pelanggan: ${reason}` : 'Dibatalkan pelanggan']
    );

    return {
      id,
      status: 'CANCELLED',
      payment_status: paymentStatus,
      cancelled_at: updateRes.rows[0].cancelled_at,
      cancel_reason: cancelReason,
    };
  });

  return result;
}

// ------------------------------------------------------------
// 6.5 Pelacakan (tracking)
// ------------------------------------------------------------

export async function getTracking(userId, id) {
  const t = await fetchTransaction(id, userId);
  if (!t) throw new ApiError(404, 'NOT_FOUND', 'Transaksi tidak ditemukan');

  const deliveryRes = await query(
    `SELECT d.*, f.code AS drone_code, f.status AS drone_status,
            f.battery AS drone_battery, f.lat AS drone_lat, f.lng AS drone_lng
       FROM deliveries d
       LEFT JOIN fleet_drones f ON f.id = d.drone_id
      WHERE d.transaction_id = $1`,
    [id]
  );
  const d = deliveryRes.rows[0];

  let deliveryBlock = null;
  let recentPositions = [];
  if (d) {
    let etaMinutes = null;
    let estimatedArrival = null;
    if (d.drone_code && (d.delivery_status === 'EN_ROUTE_TO_MERCHANT' || d.delivery_status === 'EN_ROUTE_TO_CUSTOMER')) {
      const target =
        d.delivery_status === 'EN_ROUTE_TO_MERCHANT'
          ? { lat: d.pickup_latitude, lng: d.pickup_longitude }
          : { lat: d.destination_latitude, lng: d.destination_longitude };
      const { eta_s } = etaTo(
        { lat: d.drone_lat, lng: d.drone_lng },
        target.lat,
        target.lng
      );
      etaMinutes = Math.ceil(eta_s / 60);
      estimatedArrival = new Date(Date.now() + eta_s * 1000).toISOString();
    }

    deliveryBlock = {
      status: d.delivery_status,
      drone: d.drone_code
        ? {
            code: d.drone_code,
            status: d.drone_status,
            battery: d.drone_battery,
            lat: d.drone_lat,
            lng: d.drone_lng,
          }
        : null,
      pickup: { lat: d.pickup_latitude, lng: d.pickup_longitude },
      destination: { lat: d.destination_latitude, lng: d.destination_longitude },
      estimated_arrival: estimatedArrival,
      eta_minutes: etaMinutes,
    };

    const posRes = await query(
      `SELECT latitude AS lat, longitude AS lng, battery_level AS battery, recorded_at
         FROM delivery_tracking
        WHERE delivery_id = $1
        ORDER BY recorded_at DESC
        LIMIT $2`,
      [d.id, config.recentPositionsLimit]
    );
    recentPositions = posRes.rows.reverse();
  }

  const timelineRes = await query(
    `SELECT new_status AS status, created_at AS at
       FROM transaction_status_history
      WHERE transaction_id = $1
      ORDER BY created_at ASC`,
    [id]
  );

  return {
    transaction_id: t.id,
    code: t.code,
    status: t.status,
    payment_status: t.payment_status,
    merchant_name: t.merchant_name,
    delivery: deliveryBlock,
    recent_positions: recentPositions,
    timeline: timelineRes.rows,
  };
}

// Dipakai services lain (validasi kepemilikan di level pemanggil)
export { fetchTransaction };
