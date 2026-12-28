-- ============================================================
-- FoodDrone — data seed untuk pengujian (Kontrak API Bab 11)
--
-- Semua UUID entitas seed deterministik dengan pola
--   00000000-0000-4000-8000-000000000XXX
-- sehingga mudah diketik dan stabil antar-pengujian.
--
-- Pemakaian:  npm run db:reset   (migrate + seed)
-- PERINGATAN: seed mengosongkan seluruh tabel terlebih dahulu.
-- ============================================================

TRUNCATE TABLE
  system_incidents, system_audit_logs, route_corridors, drone_routes, air_corridors,
  drone_maintenance, drone_telemetry, drone_operations, delivery_tracking, deliveries,
  payments, transaction_status_history, transaction_items, transactions, fleet_drones,
  user_vouchers, vouchers, user_addresses, user_profiles, menu_items, merchant_users,
  merchants, super_admins, users
RESTART IDENTITY CASCADE;

-- ------------------------------------------------------------
-- Pengguna (Bab 11.1)
-- ------------------------------------------------------------

INSERT INTO users (id, full_name, phone) VALUES
  ('00000000-0000-4000-8000-000000000101', 'Dewi Lestari',   '081200000101'),
  ('00000000-0000-4000-8000-000000000102', 'Budi Santoso',   '081200000102'),
  ('00000000-0000-4000-8000-000000000201', 'Sari Wulandani', '081200000201'),
  ('00000000-0000-4000-8000-000000000202', 'Andi Pratama',   '081200000202'),
  ('00000000-0000-4000-8000-000000000203', 'Yunus Hidayat',  '081200000203');

-- ------------------------------------------------------------
-- Merchant & menu (Bab 11.2)
-- ------------------------------------------------------------

INSERT INTO merchants (id, name, description, address, lat, lng, is_active) VALUES
  ('00000000-0000-4000-8000-000000000301',
   'Warung Bu Sari', 'Masakan rumahan khas Sukabumi',
   'Jl. R. E. Martadinata No. 45, Sukabumi', -6.92201, 106.92685, true),
  ('00000000-0000-4000-8000-000000000302',
   'Kopi Nusantara', 'Kopi susu, roti, dan caman sore',
   'Jl. Suryakencana No. 21, Sukabumi', -6.92750, 106.93210, true),
  ('00000000-0000-4000-8000-000000000303',
   'Martabak Bang Yunus', 'Martabak manis dan telur',
   'Jl. Baru No. 8, Sukabumi', -6.91810, 106.92140, true);

INSERT INTO merchant_users (id, merchant_id, user_id, role) VALUES
  ('00000000-0000-4000-8000-000000000601',
   '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000201', 'OWNER'),
  ('00000000-0000-4000-8000-000000000602',
   '00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000202', 'OWNER'),
  ('00000000-0000-4000-8000-000000000603',
   '00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000203', 'OWNER');

INSERT INTO menu_items (id, merchant_id, name, description, price, category, is_available, preparation_time_minutes) VALUES
  ('00000000-0000-4000-8000-000000000401',
   '00000000-0000-4000-8000-000000000301',
   'Nasi Goreng Spesial', 'Nasi goreng telur, ayam, dan kerupuk', 18000, 'Makanan', true, 15),
  ('00000000-0000-4000-8000-000000000402',
   '00000000-0000-4000-8000-000000000301',
   'Es Teh Manis', 'Teh manis dingin', 5000, 'Minuman', true, 5),
  ('00000000-0000-4000-8000-000000000403',
   '00000000-0000-4000-8000-000000000302',
   'Kopi Susu Gula Aren', 'Espresso, susu segar, gula aren', 22000, 'Minuman', true, 8),
  ('00000000-0000-4000-8000-000000000404',
   '00000000-0000-4000-8000-000000000302',
   'Croissant Butter', 'Croissant mentai dipanggang', 25000, 'Makanan', true, 10),
  ('00000000-0000-4000-8000-000000000405',
   '00000000-0000-4000-8000-000000000303',
   'Martabak Manis Cokelat', 'Martabak manis isi cokelat dan kacang', 30000, 'Makanan', true, 20),
  ('00000000-0000-4000-8000-000000000406',
   '00000000-0000-4000-8000-000000000303',
   'Martabak Telur Spesial', 'Martabak telur daging spesial', 28000, 'Makanan', true, 20);

-- ------------------------------------------------------------
-- Armada drone (Bab 11.3) — semua parkir di titik home
-- ------------------------------------------------------------

INSERT INTO fleet_drones (id, code, status, battery, lat, lng, home_lat, home_lng, model) VALUES
  ('00000000-0000-4000-8000-000000000501', 'DRN-001', 'IDLE',     100, -6.92688, 106.92850, -6.92688, 106.92850, 'FoodDrone P-1'),
  ('00000000-0000-4000-8000-000000000502', 'DRN-002', 'IDLE',      85, -6.92688, 106.92850, -6.92688, 106.92850, 'FoodDrone P-1'),
  ('00000000-0000-4000-8000-000000000503', 'DRN-003', 'IDLE',      60, -6.92688, 106.92850, -6.92688, 106.92850, 'FoodDrone P-1'),
  ('00000000-0000-4000-8000-000000000504', 'DRN-004', 'CHARGING',  20, -6.92688, 106.92850, -6.92688, 106.92850, 'FoodDrone P-1');
