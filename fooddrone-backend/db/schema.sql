-- ============================================================
-- FoodDrone — schema database (sumber kebenaran struktur)
-- Mengikuti schema database tim (25 tabel, gaya Supabase).
--
-- PERINGATAN: file ini MENGHAPUS dan membuat ulang seluruh tabel
-- (DROP ... CASCADE). Jangan dijalankan di database yang sudah
-- berisi data produksi tanpa cadangan.
--
-- Pemakaian:  npm run db:migrate
-- ============================================================

DROP TABLE IF EXISTS
  system_incidents, system_audit_logs, route_corridors, drone_routes, air_corridors,
  drone_maintenance, drone_telemetry, drone_operations, delivery_tracking, deliveries,
  payments, transaction_status_history, transaction_items, transactions, fleet_drones,
  drone_docks, user_vouchers, vouchers, user_addresses, user_profiles, menu_items,
  merchant_users, merchants, super_admins, users
CASCADE;

-- ------------------------------------------------------------
-- Identitas
-- ------------------------------------------------------------

CREATE TABLE users (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name   text,
  phone       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE super_admins (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Katalog merchant
-- ------------------------------------------------------------

CREATE TABLE merchants (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  description text,
  address     text,
  lat         float8 NOT NULL,
  lng         float8 NOT NULL,
  emoji       text,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  logo_url    text,
  cover_url   text,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE merchant_users (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES merchants(id),
  user_id     uuid NOT NULL REFERENCES users(id),
  role        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE menu_items (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id             uuid NOT NULL REFERENCES merchants(id),
  name                    text NOT NULL,
  description             text,
  price                   int4 NOT NULL CHECK (price > 0),
  category                text,
  emoji                   text,
  is_available            boolean NOT NULL DEFAULT true,
  created_at              timestamptz NOT NULL DEFAULT now(),
  image_url               text,
  preparation_time_minutes int4,
  updated_at              timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Profil & alamat pelanggan
-- ------------------------------------------------------------

CREATE TABLE user_profiles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL UNIQUE REFERENCES users(id),
  birth_date  date,
  gender      text,
  avatar_url  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_addresses (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES users(id),
  label            text NOT NULL,
  recipient_name   text NOT NULL,
  recipient_phone  text NOT NULL,
  address          text NOT NULL,
  address_detail   text,
  latitude         float8 NOT NULL,
  longitude        float8 NOT NULL,
  is_default       boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Voucher (Tahap 3 — struktur disiapkan, belum diekspos API)
-- ------------------------------------------------------------

CREATE TABLE vouchers (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code             text NOT NULL UNIQUE,
  name             text NOT NULL,
  description      text,
  discount_type    text NOT NULL,
  discount_value   numeric NOT NULL,
  minimum_purchase numeric NOT NULL,
  maximum_discount numeric,
  usage_limit      int4,
  usage_per_user   int4,
  starts_at        timestamptz,
  expires_at       timestamptz,
  is_active        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_vouchers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id),
  voucher_id  uuid NOT NULL REFERENCES vouchers(id),
  is_used     boolean NOT NULL DEFAULT false,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Dock & armada drone
-- (dibuat sebelum transactions karena transactions.drone_id
--  mereferensikan fleet_drones; relasi balik task_transaction_id
--  ditambahkan lewat ALTER setelah transactions ada)
-- ------------------------------------------------------------

CREATE TABLE drone_docks (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code             text NOT NULL UNIQUE,
  name             text NOT NULL,
  address          text,
  latitude         float8 NOT NULL,
  longitude        float8 NOT NULL,
  capacity         int4 NOT NULL DEFAULT 1,
  status           text NOT NULL DEFAULT 'ACTIVE',
  battery_station  boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE fleet_drones (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                 text NOT NULL UNIQUE,
  status               text NOT NULL DEFAULT 'IDLE',
  lat                  float8 NOT NULL,
  lng                  float8 NOT NULL,
  battery              int4 NOT NULL CHECK (battery BETWEEN 0 AND 100),
  home_lat             float8 NOT NULL,
  home_lng             float8 NOT NULL,
  task_transaction_id  uuid,
  updated_at           timestamptz NOT NULL DEFAULT now(),
  created_at           timestamptz NOT NULL DEFAULT now(),
  model                text,
  serial_number        text,
  max_payload_kg       numeric,
  home_dock_id         uuid REFERENCES drone_docks(id)
);

-- ------------------------------------------------------------
-- Transaksi (pesanan)
-- ------------------------------------------------------------

CREATE TABLE transactions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code            text NOT NULL UNIQUE,
  user_id         uuid NOT NULL REFERENCES users(id),
  merchant_id     uuid NOT NULL REFERENCES merchants(id),
  drone_id        uuid REFERENCES fleet_drones(id),
  status          text NOT NULL,
  subtotal        int4 NOT NULL,
  delivery_fee    int4 NOT NULL,
  total           int4 NOT NULL,
  payment_method  text,
  payment_status  text NOT NULL,
  destination_lat float8 NOT NULL,
  destination_lng float8 NOT NULL,
  address         text,
  note            text,
  placed_at       timestamptz,
  preparing_at    timestamptz,
  ready_at        timestamptz,
  pickup_at       timestamptz,
  delivering_at   timestamptz,
  delivered_at    timestamptz,
  cancelled_at    timestamptz,
  cancel_reason   text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Relasi melingkar transactions.drone_id <-> fleet_drones.task_transaction_id
ALTER TABLE fleet_drones
  ADD CONSTRAINT fk_fleet_drones_task_transaction
  FOREIGN KEY (task_transaction_id) REFERENCES transactions(id);

CREATE TABLE transaction_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id  uuid NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  menu_item_id    uuid NOT NULL REFERENCES menu_items(id),
  name            text NOT NULL,
  price           int4 NOT NULL,
  qty             int4 NOT NULL CHECK (qty > 0),
  subtotal        int4 NOT NULL
);

CREATE TABLE transaction_status_history (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id  uuid NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  old_status      text,
  new_status      text NOT NULL,
  changed_by      uuid,
  note            text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id      uuid NOT NULL REFERENCES transactions(id),
  user_id             uuid NOT NULL REFERENCES users(id),
  payment_method      text NOT NULL,
  payment_provider    text,
  provider_reference  text,
  amount              numeric NOT NULL,
  status              text NOT NULL,
  paid_at             timestamptz,
  expired_at          timestamptz,
  metadata            jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Infrastruktur drone: maintenance, koridor, rute
-- ------------------------------------------------------------

CREATE TABLE drone_maintenance (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drone_id         uuid NOT NULL REFERENCES fleet_drones(id),
  maintenance_type text NOT NULL,
  description      text,
  status           text NOT NULL DEFAULT 'SCHEDULED',
  scheduled_at     timestamptz,
  started_at       timestamptz,
  completed_at     timestamptz,
  technician_name  text,
  cost             numeric,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE air_corridors (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code           text NOT NULL UNIQUE,
  name           text NOT NULL,
  description    text,
  corridor_data  jsonb NOT NULL DEFAULT '{}'::jsonb,
  min_altitude   float8,
  max_altitude   float8,
  status         text NOT NULL DEFAULT 'ACTIVE',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE drone_routes (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                        text NOT NULL UNIQUE,
  name                        text NOT NULL,
  description                 text,
  origin_latitude             float8 NOT NULL,
  origin_longitude            float8 NOT NULL,
  destination_latitude        float8 NOT NULL,
  destination_longitude       float8 NOT NULL,
  waypoints                   jsonb NOT NULL DEFAULT '[]'::jsonb,
  estimated_distance_km       float8,
  estimated_duration_minutes  int4,
  status                      text NOT NULL DEFAULT 'ACTIVE',
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE route_corridors (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id        uuid NOT NULL REFERENCES drone_routes(id),
  corridor_id     uuid NOT NULL REFERENCES air_corridors(id),
  sequence_number int4 NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Pengiriman
-- ------------------------------------------------------------

CREATE TABLE deliveries (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id        uuid NOT NULL UNIQUE REFERENCES transactions(id),
  drone_id              uuid REFERENCES fleet_drones(id),
  pickup_dock_id        uuid REFERENCES drone_docks(id),
  delivery_status       text NOT NULL,
  pickup_latitude       float8,
  pickup_longitude      float8,
  destination_latitude  float8 NOT NULL,
  destination_longitude float8 NOT NULL,
  estimated_arrival     timestamptz,
  picked_up_at          timestamptz,
  delivered_at          timestamptz,
  failure_reason        text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE delivery_tracking (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id   uuid NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
  latitude      float8 NOT NULL,
  longitude     float8 NOT NULL,
  altitude      float8,
  speed         float8,
  battery_level int4,
  recorded_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE drone_operations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drone_id        uuid NOT NULL REFERENCES fleet_drones(id),
  transaction_id  uuid REFERENCES transactions(id),
  delivery_id     uuid REFERENCES deliveries(id),
  operation_type  text NOT NULL,
  status          text NOT NULL,
  started_at      timestamptz,
  completed_at    timestamptz,
  notes           text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE drone_telemetry (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drone_id      uuid NOT NULL REFERENCES fleet_drones(id) ON DELETE CASCADE,
  operation_id  uuid REFERENCES drone_operations(id),
  latitude      float8,
  longitude     float8,
  altitude      float8,
  speed         float8,
  battery_level int4,
  temperature   float8,
  recorded_at   timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Audit & insiden
-- ------------------------------------------------------------

CREATE TABLE system_audit_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id    uuid,
  action      text NOT NULL,
  entity_type text,
  entity_id   uuid,
  old_values  jsonb,
  new_values  jsonb,
  ip_address  inet,
  user_agent  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE system_incidents (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drone_id         uuid REFERENCES fleet_drones(id),
  delivery_id      uuid REFERENCES deliveries(id),
  incident_type    text NOT NULL,
  severity         text NOT NULL,
  title            text NOT NULL,
  description      text,
  status           text NOT NULL DEFAULT 'OPEN',
  reported_at      timestamptz NOT NULL DEFAULT now(),
  resolved_at      timestamptz,
  resolution_notes text,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Index untuk alur inti Tahap 2
-- ------------------------------------------------------------

CREATE INDEX idx_merchant_users_user        ON merchant_users(user_id);
CREATE INDEX idx_menu_items_merchant        ON menu_items(merchant_id);
CREATE INDEX idx_transactions_user          ON transactions(user_id, created_at DESC);
CREATE INDEX idx_transactions_merchant      ON transactions(merchant_id, created_at DESC);
CREATE INDEX idx_transactions_status        ON transactions(status);
CREATE INDEX idx_transaction_items_txn      ON transaction_items(transaction_id);
CREATE INDEX idx_tsh_transaction            ON transaction_status_history(transaction_id, created_at);
CREATE INDEX idx_payments_transaction       ON payments(transaction_id, created_at DESC);
CREATE INDEX idx_fleet_drones_status        ON fleet_drones(status);
CREATE INDEX idx_deliveries_drone_active    ON deliveries(drone_id)
  WHERE delivery_status IN ('EN_ROUTE_TO_MERCHANT', 'ARRIVED_AT_MERCHANT', 'EN_ROUTE_TO_CUSTOMER');
CREATE INDEX idx_deliveries_queue           ON deliveries(created_at)
  WHERE delivery_status IN ('PENDING_ASSIGNMENT', 'ABORTED');
CREATE INDEX idx_delivery_tracking_delivery ON delivery_tracking(delivery_id, recorded_at DESC);
CREATE INDEX idx_drone_operations_drone     ON drone_operations(drone_id, status);
CREATE INDEX idx_drone_telemetry_drone      ON drone_telemetry(drone_id, recorded_at DESC);
