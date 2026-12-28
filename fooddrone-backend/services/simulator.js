// Jembatan simulator Webots — Kontrak API Bab 9.
// Endpoint publik tanpa header; drone dikenali lewat drone_code.
// Webots memanggil: poll-task tiap 2 detik, telemetry tiap 1 detik,
// report setiap kali peristiwa misi terjadi.
import { query, withTransaction } from '../lib/db.js';
import { ApiError } from '../lib/errors.js';
import { vString } from '../lib/validate.js';
import { ACTIVE_DELIVERY_STATUSES, etaTo, processQueue } from './dispatch.js';

const DRONE_STATUSES = ['IDLE', 'CHARGING', 'ON_MISSION', 'RETURNING_HOME', 'MAINTENANCE'];
const REPORT_EVENTS = ['ARRIVED_AT_MERCHANT', 'PICKED_UP', 'DEPARTED_TO_CUSTOMER', 'DELIVERED', 'ABORT'];

const PHASE_BY_STATUS = {
  EN_ROUTE_TO_MERCHANT: 'TO_MERCHANT',
  ARRIVED_AT_MERCHANT: 'AT_MERCHANT',
  EN_ROUTE_TO_CUSTOMER: 'TO_CUSTOMER',
};

// Cari drone berdasarkan kode — galat DRONE_NOT_READY bila tidak dikenal
async function findDroneByCode(code) {
  const { rows } = await query('SELECT * FROM fleet_drones WHERE code = $1', [code]);
  if (rows.length === 0) {
    throw new ApiError(409, 'DRONE_NOT_READY', `Drone dengan kode ${code} tidak dikenal`);
  }
  return rows[0];
}

// ------------------------------------------------------------
// 9.1 Daftar armada
// ------------------------------------------------------------

export async function listDrones() {
  const { rows } = await query(
    `SELECT id, code, status, battery, lat, lng, home_lat, home_lng, task_transaction_id
       FROM fleet_drones
      ORDER BY code ASC`
  );
  return rows;
}

// ------------------------------------------------------------
// 9.2 Poll-task
// ------------------------------------------------------------

export async function pollTask(body) {
  const code = vString(body?.drone_code, 'drone_code', { maxLength: 20, required: true });
  const drone = await findDroneByCode(code);

  const { rows } = await query(
    `SELECT d.id AS delivery_id, d.delivery_status,
            d.pickup_latitude, d.pickup_longitude,
            d.destination_latitude, d.destination_longitude,
            t.id AS transaction_id, t.code AS transaction_code, t.ready_at,
            m.name AS merchant_name,
            op.started_at AS assigned_at
       FROM deliveries d
       JOIN transactions t ON t.id = d.transaction_id
       JOIN merchants m ON m.id = t.merchant_id
       LEFT JOIN drone_operations op
              ON op.delivery_id = d.id AND op.drone_id = d.drone_id AND op.status = 'ACTIVE'
      WHERE d.drone_id = $1
        AND d.delivery_status = ANY($2)
      LIMIT 1`,
    [drone.id, ACTIVE_DELIVERY_STATUSES]
  );
  const row = rows[0];
  if (!row) return { task: null };

  return {
    task: {
      transaction_id: row.transaction_id,
      transaction_code: row.transaction_code,
      phase: PHASE_BY_STATUS[row.delivery_status],
      delivery_status: row.delivery_status,
      pickup: {
        lat: row.pickup_latitude,
        lng: row.pickup_longitude,
        name: row.merchant_name,
      },
      dropoff: {
        lat: row.destination_latitude,
        lng: row.destination_longitude,
        name: `Pelanggan ${row.transaction_code}`,
      },
      food_ready: row.ready_at !== null,
      assigned_at: row.assigned_at,
    },
  };
}

// ------------------------------------------------------------
// 9.3 Telemetri
// ------------------------------------------------------------

export async function telemetry(body) {
  const code = vString(body?.drone_code, 'drone_code', { maxLength: 20, required: true });
  const lat = body?.lat;
  const lng = body?.lng;
  if (typeof lat !== 'number' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'lat wajib angka antara -90 dan 90');
  }
  if (typeof lng !== 'number' || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'lng wajib angka antara -180 dan 180');
  }
  const battery = body?.battery;
  if (!Number.isInteger(battery) || battery < 0 || battery > 100) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'battery wajib bilangan bulat 0 sampai 100 (persen)');
  }
  const altitude = body?.altitude !== undefined ? body?.altitude : null;
  const speed = body?.speed !== undefined ? body?.speed : null;
  if (altitude !== null && (typeof altitude !== 'number' || !Number.isFinite(altitude))) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'altitude wajib berupa angka (meter)');
  }
  if (speed !== null && (typeof speed !== 'number' || !Number.isFinite(speed))) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'speed wajib berupa angka (meter per detik)');
  }
  // Status resmi hanya berubah bila nilainya sah (Kontrak 9.3)
  const reportedStatus = body?.status !== undefined ? body?.status : null;
  const officialStatus = typeof reportedStatus === 'string' && DRONE_STATUSES.includes(reportedStatus) ? reportedStatus : null;

  const drone = await findDroneByCode(code);

  const activeDelivery = await withTransaction(async (client) => {
    await client.query(
      `UPDATE fleet_drones
          SET lat = $2, lng = $3, battery = $4,
              status = COALESCE($5, status), updated_at = now()
        WHERE id = $1`,
      [drone.id, lat, lng, battery, officialStatus]
    );

    const deliveryRes = await client.query(
      `SELECT d.id, d.delivery_status, d.pickup_latitude, d.pickup_longitude,
              d.destination_latitude, d.destination_longitude
         FROM deliveries d
        WHERE d.drone_id = $1 AND d.delivery_status = ANY($2)
        LIMIT 1`,
      [drone.id, ACTIVE_DELIVERY_STATUSES]
    );
    const delivery = deliveryRes.rows[0];

    // Tautkan ke operasi aktif untuk jejak audit
    const opRes = await client.query(
      `SELECT id FROM drone_operations
        WHERE drone_id = $1 AND status = 'ACTIVE'
        ORDER BY started_at DESC LIMIT 1`,
      [drone.id]
    );
    const operationId = opRes.rows[0]?.id || null;

    await client.query(
      `INSERT INTO drone_telemetry
         (drone_id, operation_id, latitude, longitude, altitude, speed, battery_level, recorded_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
      [drone.id, operationId, lat, lng, altitude, speed, battery]
    );

    if (delivery) {
      await client.query(
        `INSERT INTO delivery_tracking
           (delivery_id, latitude, longitude, altitude, speed, battery_level, recorded_at)
         VALUES ($1, $2, $3, $4, $5, $6, now())`,
        [delivery.id, lat, lng, altitude, speed, battery]
      );

      // Perbarui estimated_arrival sesuai fase misi (Kontrak 10.3)
      const target =
        delivery.delivery_status === 'EN_ROUTE_TO_MERCHANT'
          ? { lat: delivery.pickup_latitude, lng: delivery.pickup_longitude }
          : delivery.delivery_status === 'EN_ROUTE_TO_CUSTOMER'
            ? { lat: delivery.destination_latitude, lng: delivery.destination_longitude }
            : null;
      if (target) {
        const { eta_s } = etaTo({ lat, lng }, target.lat, target.lng);
        await client.query(
          `UPDATE deliveries
              SET estimated_arrival = now() + make_interval(secs => $2), updated_at = now()
            WHERE id = $1`,
          [delivery.id, eta_s]
        );
      }
    }

    return delivery || null;
  });

  // Trigger dispatch #1: telemetri melaporkan drone kembali IDLE
  if (officialStatus === 'IDLE') {
    await processQueue();
  }

  return {
    ack: true,
    server_time: new Date().toISOString(),
    delivery_id: activeDelivery?.id || null,
  };
}

// ------------------------------------------------------------
// 9.4 Laporan peristiwa misi (report)
// ------------------------------------------------------------

function appendNote(current, note) {
  if (!note) return current;
  return current ? `${current} | ${note}` : note;
}

export async function report(body) {
  const code = vString(body?.drone_code, 'drone_code', { maxLength: 20, required: true });
  const event = body?.event;
  if (!REPORT_EVENTS.includes(event)) {
    throw new ApiError(422, 'VALIDATION_ERROR', `event harus salah satu dari: ${REPORT_EVENTS.join(', ')}`, {
      allowed: REPORT_EVENTS,
    });
  }
  const note = vString(body?.note, 'note', { maxLength: 300 });

  const drone = await findDroneByCode(code);

  const outcome = await withTransaction(async (client) => {
    const deliveryRes = await client.query(
      `SELECT d.*, t.status AS transaction_status, t.ready_at
         FROM deliveries d
         JOIN transactions t ON t.id = d.transaction_id
        WHERE d.drone_id = $1 AND d.delivery_status = ANY($2)
        LIMIT 1
        FOR UPDATE OF d`,
      [drone.id, ACTIVE_DELIVERY_STATUSES]
    );
    const d = deliveryRes.rows[0];
    if (!d) {
      throw new ApiError(409, 'INVALID_STATE', `Drone ${code} tidak sedang bertugas`);
    }

    const closeOperation = async (status) => {
      await client.query(
        `UPDATE drone_operations
            SET status = $2, completed_at = now(),
                notes = CASE
                          WHEN $3::text IS NULL THEN notes
                          WHEN notes IS NULL OR notes = '' THEN $3
                          ELSE notes || ' | ' || $3
                        END
          WHERE delivery_id = $1 AND drone_id = $4 AND status = 'ACTIVE'`,
        [d.id, status, note, drone.id]
      );
    };
    const appendOperationNote = async () => {
      if (!note) return;
      await client.query(
        `UPDATE drone_operations
            SET notes = COALESCE(notes || ' | ', '') || $2
          WHERE delivery_id = $1 AND drone_id = $3 AND status = 'ACTIVE'`,
        [d.id, note, drone.id]
      );
    };

    let transactionStatus = d.transaction_status;
    let deliveryStatus = d.delivery_status;

    if (event === 'ARRIVED_AT_MERCHANT') {
      if (d.delivery_status !== 'EN_ROUTE_TO_MERCHANT') {
        throw new ApiError(409, 'INVALID_STATE', `Laporan tidak sesuai urutan — pengiriman sedang ${d.delivery_status}`, {
          delivery_status: d.delivery_status,
        });
      }
      await client.query(
        `UPDATE deliveries SET delivery_status = 'ARRIVED_AT_MERCHANT', updated_at = now() WHERE id = $1`,
        [d.id]
      );
      deliveryStatus = 'ARRIVED_AT_MERCHANT';
      await appendOperationNote();
    } else if (event === 'PICKED_UP') {
      if (d.delivery_status !== 'ARRIVED_AT_MERCHANT') {
        throw new ApiError(409, 'INVALID_STATE', `Paket belum bisa diambil — drone belum tiba di merchant (pengiriman ${d.delivery_status})`, {
          delivery_status: d.delivery_status,
        });
      }
      if (d.transaction_status !== 'READY') {
        throw new ApiError(409, 'INVALID_STATE', 'Makanan belum siap — merchant belum menandai READY', {
          transaction_status: d.transaction_status,
        });
      }
      await client.query(
        `UPDATE transactions SET status = 'PICKED_UP', pickup_at = now() WHERE id = $1`,
        [d.transaction_id]
      );
      await client.query(
        `UPDATE deliveries SET picked_up_at = now(), updated_at = now() WHERE id = $1`,
        [d.id]
      );
      transactionStatus = 'PICKED_UP';
      await appendOperationNote();
      await client.query(
        `INSERT INTO transaction_status_history
           (transaction_id, old_status, new_status, changed_by, note)
         VALUES ($1, 'READY', 'PICKED_UP', $2, $3)`,
        [d.transaction_id, drone.id, note || 'Paket diambil drone di merchant']
      );
    } else if (event === 'DEPARTED_TO_CUSTOMER') {
      if (d.transaction_status !== 'PICKED_UP' || d.delivery_status !== 'ARRIVED_AT_MERCHANT') {
        throw new ApiError(409, 'INVALID_STATE', `Keberangkatan hanya sah setelah paket diambil (transaksi ${d.transaction_status}, pengiriman ${d.delivery_status})`, {
          transaction_status: d.transaction_status,
          delivery_status: d.delivery_status,
        });
      }
      await client.query(
        `UPDATE transactions SET status = 'DELIVERING', delivering_at = now() WHERE id = $1`,
        [d.transaction_id]
      );
      await client.query(
        `UPDATE deliveries SET delivery_status = 'EN_ROUTE_TO_CUSTOMER', updated_at = now() WHERE id = $1`,
        [d.id]
      );
      transactionStatus = 'DELIVERING';
      deliveryStatus = 'EN_ROUTE_TO_CUSTOMER';
      await appendOperationNote();
      await client.query(
        `INSERT INTO transaction_status_history
           (transaction_id, old_status, new_status, changed_by, note)
         VALUES ($1, 'PICKED_UP', 'DELIVERING', $2, $3)`,
        [d.transaction_id, drone.id, note || 'Drone berangkat menuju pelanggan']
      );
    } else if (event === 'DELIVERED') {
      if (d.transaction_status !== 'DELIVERING' || d.delivery_status !== 'EN_ROUTE_TO_CUSTOMER') {
        throw new ApiError(409, 'INVALID_STATE', `Paket hanya bisa dilaporkan sampai saat sedang diantar (transaksi ${d.transaction_status}, pengiriman ${d.delivery_status})`, {
          transaction_status: d.transaction_status,
          delivery_status: d.delivery_status,
        });
      }
      await client.query(
        `UPDATE transactions SET status = 'DELIVERED', delivered_at = now() WHERE id = $1`,
        [d.transaction_id]
      );
      await client.query(
        `UPDATE deliveries
            SET delivery_status = 'DELIVERED', delivered_at = now(), estimated_arrival = NULL, updated_at = now()
          WHERE id = $1`,
        [d.id]
      );
      await closeOperation('COMPLETED');
      await client.query(
        `UPDATE fleet_drones
            SET status = 'RETURNING_HOME', task_transaction_id = NULL, updated_at = now()
          WHERE id = $1`,
        [drone.id]
      );
      transactionStatus = 'DELIVERED';
      deliveryStatus = 'DELIVERED';
      await client.query(
        `INSERT INTO transaction_status_history
           (transaction_id, old_status, new_status, changed_by, note)
         VALUES ($1, 'DELIVERING', 'DELIVERED', $2, $3)`,
        [d.transaction_id, drone.id, note || 'Paket sampai di pelanggan']
      );
    } else if (event === 'ABORT') {
      // Drone membatalkan diri (mis. baterai kritis): pulang, transaksi mengantre ulang.
      // Bila abort terjadi setelah paket diambil, paket dianggap kembali ke merchant —
      // status transaksi dikembalikan ke READY sehingga drone pengganti bisa
      // mengambilnya lagi (penyederhanaan prototipe, aman untuk demo).
      if (d.transaction_status === 'PICKED_UP') {
        await client.query(
          `UPDATE transactions SET status = 'READY', pickup_at = NULL WHERE id = $1`,
          [d.transaction_id]
        );
        transactionStatus = 'READY';
        await client.query(
          `INSERT INTO transaction_status_history
             (transaction_id, old_status, new_status, changed_by, note)
           VALUES ($1, 'PICKED_UP', 'READY', $2, $3)`,
          [d.transaction_id, drone.id, note || 'Drone membatalkan diri, paket kembali ke merchant']
        );
      }
      await client.query(
        `UPDATE deliveries
            SET delivery_status = 'ABORTED', failure_reason = $2, estimated_arrival = NULL, updated_at = now()
          WHERE id = $1`,
        [d.id, note || 'Drone membatalkan diri']
      );
      await closeOperation('ABORTED');
      await client.query(
        `UPDATE fleet_drones
            SET status = 'RETURNING_HOME', task_transaction_id = NULL, updated_at = now()
          WHERE id = $1`,
        [drone.id]
      );
      await client.query(`UPDATE transactions SET drone_id = NULL WHERE id = $1`, [d.transaction_id]);
    }

    return { transaction_status: transactionStatus, delivery_status: deliveryStatus, transaction_id: d.transaction_id };
  });

  // Trigger dispatch #2: berakhirnya misi melepas drone — antrean dijajaki ulang
  if (event === 'DELIVERED' || event === 'ABORT') {
    await processQueue();
    const fresh = await query(
      `SELECT t.status AS transaction_status, d.delivery_status
         FROM transactions t
         JOIN deliveries d ON d.transaction_id = t.id
        WHERE t.id = $1`,
      [outcome.transaction_id]
    );
    if (fresh.rows[0]) {
      outcome.transaction_status = fresh.rows[0].transaction_status;
      outcome.delivery_status = fresh.rows[0].delivery_status;
    }
  }

  return { transaction_status: outcome.transaction_status, delivery_status: outcome.delivery_status };
}
