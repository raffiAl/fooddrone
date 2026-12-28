// Mesin dispatch otomatis dan antrean drone — Kontrak API Bab 10.2.
//
// Dispatch dijalankan setiap kali peluangnya muncul (event-driven):
//   1. merchant menerima pesanan (accept),
//   2. misi lain berakhir (report DELIVERED / ABORT melepas drone),
//   3. telemetri melaporkan drone kembali IDLE.
// Kandidat: status IDLE dan baterai >= MIN_BATTERY_PERCENT;
// terpilih kandidat dengan baterai tertinggi. Baris drone dikunci dengan
// FOR UPDATE SKIP LOCKED agar dua request bersamaan tidak memilih drone sama.
import { withTransaction } from '../lib/db.js';
import { config } from '../lib/config.js';
import { haversineMeters, etaSeconds } from '../lib/geo.js';

export const ACTIVE_DELIVERY_STATUSES = [
  'EN_ROUTE_TO_MERCHANT',
  'ARRIVED_AT_MERCHANT',
  'EN_ROUTE_TO_CUSTOMER',
];

export const QUEUED_DELIVERY_STATUSES = ['PENDING_ASSIGNMENT', 'ABORTED'];

// ETA dari posisi drone ke satu titik koordinat
export function etaTo(drone, targetLat, targetLng) {
  const distanceMeters = haversineMeters(drone.lat, drone.lng, targetLat, targetLng);
  return { distance_m: Math.round(distanceMeters), eta_s: etaSeconds(distanceMeters, config.droneSpeedMps) };
}

// Pilih drone IDLE dengan baterai tertinggi lalu kunci barisnya.
async function pickBestDrone(client) {
  const { rows } = await client.query(
    `SELECT id, code, battery, lat, lng
       FROM fleet_drones
      WHERE status = 'IDLE' AND battery >= $1
      ORDER BY battery DESC, code ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED`,
    [config.minBatteryPercent]
  );
  return rows[0] || null;
}

// Isi satu baris deliveries yang mengantre dengan drone terpilih.
async function assignDroneToDelivery(client, delivery, drone) {
  const { rows } = await client.query(
    `SELECT m.lat, m.lng
       FROM merchants m
       JOIN transactions t ON t.merchant_id = m.id
      WHERE t.id = $1`,
    [delivery.transaction_id]
  );
  const merchant = rows[0];
  const eta = etaTo(drone, merchant.lat, merchant.lng);

  await client.query(
    `UPDATE fleet_drones
        SET status = 'ON_MISSION', task_transaction_id = $2, updated_at = now()
      WHERE id = $1`,
    [drone.id, delivery.transaction_id]
  );

  await client.query(
    `UPDATE deliveries
        SET drone_id = $2,
            delivery_status = 'EN_ROUTE_TO_MERCHANT',
            pickup_latitude = $3,
            pickup_longitude = $4,
            failure_reason = NULL,
            estimated_arrival = now() + make_interval(secs => $5),
            updated_at = now()
      WHERE id = $1`,
    [delivery.id, drone.id, merchant.lat, merchant.lng, eta.eta_s]
  );

  await client.query(
    `UPDATE transactions SET drone_id = $2 WHERE id = $1`,
    [delivery.transaction_id, drone.id]
  );

  await client.query(
    `INSERT INTO drone_operations
       (drone_id, transaction_id, delivery_id, operation_type, status, started_at, notes)
     VALUES ($1, $2, $3, 'DELIVERY', 'ACTIVE', now(), $4)`,
    [drone.id, delivery.transaction_id, delivery.id, `Dispatch otomatis oleh ${drone.code} (baterai ${drone.battery}%)`]
  );

  return { drone, eta };
}

// Proses antrean (FIFO berdasarkan waktu masuk antrean).
// Mengembalikan jumlah delivery yang berhasil diisi drone.
export async function processQueue() {
  let assignedCount = 0;
  for (;;) {
    const outcome = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT d.id, d.transaction_id, d.delivery_status
           FROM deliveries d
           JOIN transactions t ON t.id = d.transaction_id
          WHERE d.delivery_status IN ('PENDING_ASSIGNMENT', 'ABORTED')
            AND t.status IN ('PREPARING', 'READY')
          ORDER BY d.created_at ASC
          LIMIT 1
          FOR UPDATE OF d SKIP LOCKED`
      );
      const delivery = rows[0];
      if (!delivery) return 'EMPTY';

      const drone = await pickBestDrone(client);
      if (!drone) {
        // Tidak ada drone layak — pastikan status antrean normal lalu berhenti;
        // pesanan setelahnya juga tidak akan kebagian.
        if (delivery.delivery_status !== 'PENDING_ASSIGNMENT') {
          await client.query(
            `UPDATE deliveries
                SET delivery_status = 'PENDING_ASSIGNMENT', drone_id = NULL, updated_at = now()
              WHERE id = $1`,
            [delivery.id]
          );
        }
        return 'NO_DRONE';
      }

      await assignDroneToDelivery(client, delivery, drone);
      return 'ASSIGNED';
    });

    if (outcome === 'ASSIGNED') {
      assignedCount += 1;
      continue; // coba isi antrean berikutnya
    }
    break;
  }
  return assignedCount;
}
