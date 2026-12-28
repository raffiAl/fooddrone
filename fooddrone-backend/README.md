# FoodDrone Backend — Tahap 2

Backend API untuk prototipe **FoodDrone** (Universitas Nusa Putra): pemesanan makanan, pembayaran simulasi, panel merchant, dispatch drone otomatis, dan jembatan simulator Webots. Implementasi penuh **Kontrak API Tahap 2 v1.0** (`docs/API_CONTRACT.md`) di atas schema database tim (25 tabel Supabase PostgreSQL).

```
Pelanggan ──┐                       ┌── Aplikasi pelanggan (Fatir & Rayhan)
            ├─>  Backend API  <─────┼── Panel merchant    (Fatir & Rayhan)
Merchant ───┘       │               └── Simulator Webots (Bintang)
                    └──> PostgreSQL (Supabase / lokal)
```

## Daftar Isi

1. [Teknologi dan Versi](#teknologi-dan-versi)
2. [Struktur Proyek](#struktur-proyek)
3. [Menjalankan di Lokal](#menjalankan-di-lokal)
4. [Variabel Environment](#variabel-environment)
5. [Autentikasi Mock dan Data Seed](#autentikasi-mock-dan-data-seed)
6. [Format Respons dan Galat](#format-respons-dan-galat)
7. [Model Status](#model-status)
8. [Dokumentasi Endpoint](#dokumentasi-endpoint)
9. [Alur End-to-End](#alur-end-to-end)
10. [Integrasi Webots](#integrasi-webots)
11. [Aturan Bisnis](#aturan-bisnis)
12. [Pengujian](#pengujian)
13. [Menguji dengan Thunder Client](#menguji-dengan-thunder-client)
14. [Deploy ke Vercel](#deploy-ke-vercel)
15. [Troubleshooting](#troubleshooting)

---

## Teknologi dan Versi

Semua dependensi versi stabil terbaru (bukan beta/eksperimental):

| Teknologi | Versi | Peran |
| --- | --- | --- |
| Node.js | 22 LTS atau 24 LTS (`engines >= 22`) | Runtime |
| Express | 5.3.x | Framework HTTP (Express 5 menangani async error otomatis) |
| node-postgres (`pg`) | 8.23.x | Klien PostgreSQL + connection pool + transaksi |
| dotenv | 16.x | Pembaca file `.env` |
| cors | 2.8.x | CORS untuk frontend |
| PostgreSQL | 15+ (diuji di 17.12) | Database — kompatibel penuh dengan Supabase |

**Kenapa `pg`, bukan `supabase-js`?** Backend butuh **transaksi SQL multi-pernyataan** (dispatch drone atomik: pilih drone → kunci → update armada → tulis deliveries dalam satu `BEGIN/COMMIT`) supaya aman dari race condition saat dua pesanan diterima bersamaan. `pg` terhubung langsung ke PostgreSQL Supabase lewat connection string — cukup ganti `DATABASE_URL`, tanpa service role key, dan RLS tetap tidak menghalangi karena koneksi memakai role `postgres` (pemilik tabel). Struktur tabel 100% mengikuti schema tim.

---

## Struktur Proyek

```
fooddrone-backend/
├── server.js               # Entry point lokal (node server.js)
├── app.js                  # Aplikasi Express (dipakai lokal & Vercel)
├── api/
│   └── index.js            # Entry point Vercel (serverless)
├── lib/
│   ├── config.js           # Konstanta bisnis (Kontrak Bab 10.6)
│   ├── db.js               # Pool + helper transaksi
│   ├── errors.js           # ApiError + format galat seragam
│   ├── geo.js              # Haversine + ETA
│   ├── validate.js         # Validator input (VALIDATION_ERROR 422)
│   └── auth.js             # Mock auth: x-user-id + merchant_users
├── routes/                 # Definisi endpoint (tipis)
│   ├── index.js            #   /api + health
│   ├── catalog.js          #   /api/merchants
│   ├── transactions.js     #   /api/transactions (pelanggan)
│   ├── payments.js         #   /api/payments/:id/simulate
│   ├── merchant.js         #   /api/merchant/...
│   └── simulator.js        #   /api/simulator/...
├── services/               # Logika bisnis
│   ├── dispatch.js         #   Dispatch otomatis + antrean FIFO
│   ├── transactions.js     #   Checkout, riwayat, detail, cancel, tracking
│   ├── payments.js         #   Simulasi pembayaran
│   ├── merchant.js         #   Accept / reject / ready
│   └── simulator.js        #   Poll-task, telemetry, report
├── db/
│   ├── schema.sql          # 25 tabel schema tim (sumber kebenaran struktur)
│   └── seed.sql            # Data uji deterministik (Kontrak Bab 11)
├── scripts/
│   ├── run-sql.js          # Menjalankan file SQL (tanpa psql)
│   └── test-flow.mjs       # Uji e2e 77 assertion
├── docs/
│   ├── API_CONTRACT.md     # Salinan kontrak API v1.0
│   └── fooddrone.postman_collection.json  # Importable ke Thunder Client/Postman
├── vercel.json             # Rewrite semua path ke fungsi /api
├── .env.example            # Contoh environment
└── package.json
```

---

## Menjalankan di Lokal

### Prasyarat

- **Node.js 22 LTS atau yang lebih baru** — cek dengan `node -v`
- Akses ke salah satu PostgreSQL:
  - **Opsi A** — proyek **Supabase** tim (tanpa install apa pun), atau
  - **Opsi B** — PostgreSQL lokal terinstall, atau
  - **Opsi C** — **Docker** (paling ringan kalau tidak mau install apa pun)

### Opsi A — Supabase (direkomendasikan, DB tim)

1. Ambil connection string: **Supabase Dashboard → proyek tim → Project Settings → Database → Connection string → URI**. Bentuknya:
   ```
   postgresql://postgres.abcdefghij:PASSWORD@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres
   ```

2. Ikuti langkah 1–5 di bawah. Nilai `.env`:
   ```
   DATABASE_URL=postgresql://postgres.abcdefghij:PASSWORD@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres
   DATABASE_SSL=true
   ```
   > `npm run db:migrate` menjalankan `db/schema.sql` langsung ke Supabase lewat Node — **tidak perlu copy-paste ke SQL Editor**. Bila lebih nyaman lewat dashboard, buka **SQL Editor**, tempel isi `db/schema.sql`, jalankan, lalu `db/seed.sql`.

### Opsi B/C — PostgreSQL lokal / Docker

**Docker (sekali jalan):**
```bash
docker run --name fooddrone-pg -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=fooddrone -p 5432:5432 -d postgres:17
```

**PostgreSQL terinstall** — buat database kosong:
```bash
createdb fooddrone        # atau: psql -c "CREATE DATABASE fooddrone"
```

Nilai `.env`:
```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/fooddrone
DATABASE_SSL=false
```

### Langkah 1–5 (berlaku untuk semua opsi)

```bash
# 1. Masuk folder proyek dan install dependensi
npm install

# 2. Salin environment dan isi DATABASE_URL (lihat opsi di atas)
cp .env.example .env

# 3. Buat 25 tabel sesuai schema tim
npm run db:migrate

# 4. Isi data uji (5 user, 3 merchant, 6 menu, 4 drone)
npm run db:seed

# 5. Jalankan server (mode watch — restart otomatis saat kode berubah)
npm run dev
```

Cek keberhasilan:
```bash
curl http://localhost:3000/api/health
# {"success":true,"data":{"status":"ok","database":"connected","time":"..."}}

curl http://localhost:3000/api/merchants
# {"success":true,"data":[ ... 3 merchant ... ]}
```

Perintah lengkap:

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server mode development (auto-restart) |
| `npm start` | Server mode produksi |
| `npm run db:migrate` | Hapus & buat ulang seluruh tabel (`db/schema.sql`) — **destruktif** |
| `npm run db:seed` | Kosongkan tabel & isi data uji (`db/seed.sql`) — **destruktif** |
| `npm run db:reset` | migrate + seed sekaligus |
| `npm run test:e2e` | Uji end-to-end 77 assertion (server harus sedang berjalan) |

> **PERINGATAN:** `db:migrate`/`db:seed`/**`db:reset`** menghapus data. Jalankan sekali untuk setup, dan hanya ulangi saat ingin kembali ke data awal.

---

## Variabel Environment

| Variabel | Wajib | Default | Keterangan |
| --- | --- | --- | --- |
| `DATABASE_URL` | ya | — | String koneksi PostgreSQL (Supabase / lokal / Docker) |
| `DATABASE_SSL` | tidak | otomatis | `true`/`false`; otomatis `true` bila host bukan localhost |
| `PORT` | tidak | `3000` | Port server lokal |
| `DELIVERY_FEE_FLAT` | tidak | `5000` | Ongkir tetap per transaksi (rupiah) |
| `MIN_BATTERY_PERCENT` | tidak | `30` | Ambang baterai minimum kandidat dispatch |
| `DRONE_SPEED_MPS` | tidak | `10` | Kecepatan asumsi drone untuk ETA |
| `TRANSACTION_CODE_PREFIX` | tidak | `FD` | Awalan kode transaksi |
| `MAX_QTY_PER_ITEM` | tidak | `50` | Batas qty per item checkout |
| `RECENT_POSITIONS_LIMIT` | tidak | `20` | Jumlah titik jejak pada tracking |

---

## Autentikasi Mock dan Data Seed

Tahap 2 memakai **mock auth**: klien mengirim header `x-user-id` berisi UUID user dari tabel `users` (tanpa password). Endpoint merchant memvalidasi keanggotaan `merchant_users` (meniru RLS `is_merchant_of`). Endpoint simulator **tanpa header** — drone dikenali lewat `drone_code`.

### User seed (semua UUID pola `00000000-0000-4000-8000-000000000XXX`)

| UUID | Nama | Peran |
| --- | --- | --- |
| `00000000-0000-4000-8000-000000000101` | Dewi Lestari | Pelanggan (happy path) |
| `00000000-0000-4000-8000-000000000102` | Budi Santoso | Pelanggan (pesanan paralel) |
| `00000000-0000-4000-8000-000000000201` | Sari Wulandani | Owner **Warung Bu Sari** |
| `00000000-0000-4000-8000-000000000202` | Andi Pratama | Owner **Kopi Nusantara** |
| `00000000-0000-4000-8000-000000000203` | Yunus Hidayat | Owner **Martabak Bang Yunus** |

### Merchant & menu seed

| Merchant | UUID (akhiran) | Menu | Harga |
| --- | --- | --- | --- |
| Warung Bu Sari | `...0301` | Nasi Goreng Spesial `...0401` | 18.000 |
| | | Es Teh Manis `...0402` | 5.000 |
| Kopi Nusantara | `...0302` | Kopi Susu Gula Aren `...0403` | 22.000 |
| | | Croissant Butter `...0404` | 25.000 |
| Martabak Bang Yunus | `...0303` | Martabak Manis Cokelat `...0405` | 30.000 |
| | | Martabak Telur Spesial `...0406` | 28.000 |

### Armada drone seed (semua parkir di titik home `-6.92688, 106.92850`)

| Kode | UUID (akhiran) | Baterai | Status | Catatan uji |
| --- | --- | --- | --- | --- |
| DRN-001 | `...0501` | 100% | IDLE | Drone utama jalur bahagia |
| DRN-002 | `...0502` | 85% | IDLE | Cadangan pertama |
| DRN-003 | `...0503` | 60% | IDLE | Cadangan kedua |
| DRN-004 | `...0504` | 20% | CHARGING | Di bawah ambang 30% — sengaja tak pernah terpilih |

---

## Format Respons dan Galat

Sukses selalu membawa `success: true` + `data`:

```json
{ "success": true, "data": { "...": "..." } }
```

Gagal selalu membawa `success: false` + `error` berisi `code` (stabil untuk percabangan kode), `message` (bahasa Indonesia, siap ditampilkan), dan `details` opsional:

```json
{
  "success": false,
  "error": {
    "code": "INVALID_STATE",
    "message": "Transaksi tidak dapat dibatalkan karena status sudah DELIVERING",
    "details": { "current_status": "DELIVERING" }
  }
}
```

| Kode | HTTP | Kapan muncul |
| --- | --- | --- |
| `MISSING_AUTH` | 401 | Header `x-user-id` tidak ada / bukan UUID / user tidak dikenal |
| `MALFORMED_BODY` | 400 | Body bukan JSON valid |
| `VALIDATION_ERROR` | 422 | Field hilang/invalid, qty 0, item bukan milik merchant, dll. |
| `NOT_FOUND` | 404 | Resource tidak ada **atau bukan milik pemanggil** (tidak dibocorkan) |
| `FORBIDDEN` | 403 | User sah tapi bukan anggota merchant |
| `INVALID_STATE` | 409 | Aksi bertabrakan dengan status saat ini |
| `DRONE_NOT_READY` | 409 | Khusus simulator: `drone_code` tidak dikenal |
| `INTERNAL` | 500 | Kegagalan tak terduga (cek log server) |

---

## Model Status

### Status transaksi (`transactions.status`)

```
PENDING → PREPARING → READY → PICKED_UP → DELIVERING → DELIVERED
   │          │          │
   └──────────┴──────────┴──────→ CANCELLED  (sebelum paket diambil drone)
```

Setiap transisi punya stempel waktu sendiri: `placed_at`, `preparing_at`, `ready_at`, `pickup_at`, `delivering_at`, `delivered_at`, `cancelled_at` — linimasa UI dirender langsung dari `transaction_status_history`.

### Status pembayaran

- `transactions.payment_status`: `UNPAID` → `PAID` → (`REFUNDED` bila ditolak/dibatalkan setelah lunas)
- `payments.status`: satu baris per percobaan — `PAID` / `FAILED` / `REFUNDED`

### Status pengiriman (`deliveries.delivery_status`)

`PENDING_ASSIGNMENT` (antrean) → `EN_ROUTE_TO_MERCHANT` → `ARRIVED_AT_MERCHANT` → `EN_ROUTE_TO_CUSTOMER` → `DELIVERED`; `ABORTED` saat drone membatalkan diri atau pelanggan membatalkan saat drone terbang.

### Status drone (`fleet_drones.status`)

`IDLE` (kandidat dispatch, baterai ≥ 30%) · `CHARGING` · `ON_MISSION` · `RETURNING_HOME` · `MAINTENANCE`

---

## Dokumentasi Endpoint

Base URL lokal: `http://localhost:3000/api`. Versi lengkap dengan seluruh contoh ada di `docs/API_CONTRACT.md`. Ringkasan:

| Method | Path | Aktor | Auth |
| --- | --- | --- | --- |
| GET | `/health` | — | publik *(utilitas, bukan bagian kontrak)* |
| GET | `/merchants` `?q=` | Pelanggan | publik |
| GET | `/merchants/:id` | Pelanggan | publik |
| POST | `/transactions` | Pelanggan | `x-user-id` |
| GET | `/transactions` `?status=` | Pelanggan | `x-user-id` |
| GET | `/transactions/:id` | Pelanggan | `x-user-id` (pemilik) |
| POST | `/transactions/:id/cancel` | Pelanggan | `x-user-id` (pemilik) |
| GET | `/transactions/:id/tracking` | Pelanggan | `x-user-id` (pemilik) |
| POST | `/payments/:transactionId/simulate` | Pelanggan | `x-user-id` (pemilik) |
| GET | `/merchant/transactions` `?status=` | Merchant | `x-user-id` owner |
| POST | `/merchant/transactions/:id/accept` | Merchant | `x-user-id` owner |
| POST | `/merchant/transactions/:id/reject` | Merchant | `x-user-id` owner |
| POST | `/merchant/transactions/:id/ready` | Merchant | `x-user-id` owner |
| GET | `/simulator/drones` | Webots | publik |
| POST | `/simulator/poll-task` | Webots | publik |
| POST | `/simulator/telemetry` | Webots | publik |
| POST | `/simulator/report` | Webots | publik |

### Contoh: checkout

```http
POST /api/transactions
x-user-id: 00000000-0000-4000-8000-000000000101
Content-Type: application/json

{
  "merchant_id": "00000000-0000-4000-8000-000000000301",
  "items": [
    { "menu_item_id": "00000000-0000-4000-8000-000000000401", "qty": 2 },
    { "menu_item_id": "00000000-0000-4000-8000-000000000402", "qty": 1 }
  ],
  "destination_lat": -6.9312,
  "destination_lng": 106.9187,
  "address": "Jl. Cibadak No. 12, Sukabumi",
  "note": "Pedas sedang"
}
```

Respons `201` (dipotong — harga dihitung server dari database, harga dari klien diabaikan):

```json
{
  "success": true,
  "data": {
    "id": "3f2a9c1e-7b44-4d8a-9f6e-2c81d5b7a610",
    "code": "FD-8F3K2A",
    "status": "PENDING",
    "payment_status": "UNPAID",
    "subtotal": 41000,
    "delivery_fee": 5000,
    "total": 46000,
    "items": [
      { "menu_item_id": "...0401", "name": "Nasi Goreng Spesial", "price": 18000, "qty": 2, "subtotal": 36000 },
      { "menu_item_id": "...0402", "name": "Es Teh Manis", "price": 5000, "qty": 1, "subtotal": 5000 }
    ],
    "destination": { "lat": -6.9312, "lng": 106.9187, "address": "Jl. Cibadak No. 12, Sukabumi" },
    "placed_at": "2026-12-17T09:41:12.000Z"
  }
}
```

### Contoh: simulasi pembayaran

```http
POST /api/payments/3f2a9c1e-7b44-4d8a-9f6e-2c81d5b7a610/simulate
x-user-id: 00000000-0000-4000-8000-000000000101

{ "result": "success" }
```

`result` menerima `success` atau `fail` (tidak peka huruf besar-kecil). Percobaan gagal **tidak mematikan transaksi** — panggil ulang sampai berhasil.

### Contoh: tracking (poll tiap 3 detik)

```http
GET /api/transactions/3f2a9c1e-7b44-4d8a-9f6e-2c81d5b7a610/tracking
x-user-id: 00000000-0000-4000-8000-000000000101
```

Respons memuat `delivery` (status, drone + posisi + baterai, `eta_minutes`, `estimated_arrival`), `recent_positions` (maks. 20 titik, urut lama→baru, siap polyline), dan `timeline`. `delivery.drone` bernilai `null` selama pesanan masih mengantre drone.

### Contoh: report simulator

```http
POST /api/simulator/report

{ "drone_code": "DRN-001", "event": "PICKED_UP", "note": "Paket diterima dari merchant" }
```

Event sah: `ARRIVED_AT_MERCHANT`, `PICKED_UP`, `DEPARTED_TO_CUSTOMER`, `DELIVERED`, `ABORT`. Laporan yang melompat urutan ditolak `INVALID_STATE 409`.

---

## Alur End-to-End

| # | Aktor | Aksi | Endpoint | Transaksi | Delivery |
| --- | --- | --- | --- | --- | --- |
| 1 | Pelanggan | Buat pesanan | `POST /transactions` | PENDING | — |
| 2 | Pelanggan | Bayar (simulasi) | `POST /payments/:id/simulate` | PENDING · PAID | — |
| 3 | Merchant | Lihat pesanan masuk | `GET /merchant/transactions` | PENDING · PAID | — |
| 4 | Merchant | Terima pesanan | `POST .../accept` | PREPARING | EN_ROUTE_TO_MERCHANT |
| 5 | Webots | Ambil tugas | `POST /simulator/poll-task` | PREPARING | EN_ROUTE_TO_MERCHANT |
| 6 | Webots | Telemetri tiap 1 dtk | `POST /simulator/telemetry` | PREPARING | EN_ROUTE_TO_MERCHANT |
| 7 | Merchant | Tandai siap | `POST .../ready` | READY | EN_ROUTE_TO_MERCHANT |
| 8 | Webots | Lapor tiba di merchant | `POST /simulator/report` | READY | ARRIVED_AT_MERCHANT |
| 9 | Webots | Paket diambil | `POST /simulator/report` | PICKED_UP | ARRIVED_AT_MERCHANT |
| 10 | Webots | Terbang ke pelanggan | `POST /simulator/report` | DELIVERING | EN_ROUTE_TO_CUSTOMER |
| 11 | Webots | Paket sampai | `POST /simulator/report` | DELIVERED | DELIVERED |
| 12 | Pelanggan | Melacak | `GET /transactions/:id/tracking` | mengikuti | mengikuti |

---

## Integrasi Webots

Pola panggilan per drone (tanpa header, drone dikenali `drone_code`):

1. **Sekali saat dunia dimuat** — `GET /simulator/drones` untuk spawn armada di posisi benar.
2. **Loop poll-task (tiap 2 detik)** — `POST /simulator/poll-task` `{ "drone_code": "DRN-001" }`. Respons `task: null` berarti tidak ada tugas; tugas aktif terus dikirim ulang (stateless, tahan crash).
3. **Loop telemetry (tiap 1 detik)** — `POST /simulator/telemetry` `{ drone_code, lat, lng, battery, status?, altitude?, speed? }`.
4. **Saat peristiwa** — `POST /simulator/report` `{ drone_code, event, note? }`.

Fase pada `task.phase` dan aksi yang diharapkan simulator:

| phase | Perilaku simulator |
| --- | --- |
| `TO_MERCHANT` | Terbang ke `task.pickup`; setelah tiba laporkan `ARRIVED_AT_MERCHANT` |
| `AT_MERCHANT` | Tunggu sampai `task.food_ready === true`, lalu laporkan `PICKED_UP` |
| `TO_CUSTOMER` | Terbang ke `task.dropoff`; setelah tiba laporkan `DELIVERED`, lalu pulang ke home |

Koordinat backend adalah derajat desimal WGS-84 (lat, lng) — pemetaan ke koordinat lokal dunia Webots (meter) adalah tanggung jawab simulator, dikalibrasi sekali terhadap dunia OSM yang sama dengan seed.

---

## Aturan Bisnis

- **Harga dihitung server** dari database; nama + harga item di-snapshot ke `transaction_items` saat checkout.
- **Ongkir flat Rp 5.000** (`DELIVERY_FEE_FLAT`), total = subtotal + ongkir.
- **Dispatch otomatis** saat merchant accept; kandidat = `IDLE` + baterai ≥ 30%, terpilih **baterai tertinggi**; antrean FIFO.
- **Antrean dibangunkan** oleh tiga pemicu (event-driven, tanpa cron): telemetri drone kembali `IDLE`, misi lain berakhir (`DELIVERED`/`ABORT`), merchant menerima pesanan baru.
- **Merchant hanya bisa accept** transaksi `PENDING` + `payment_status PAID`.
- **PICKED_UP hanya sah** bila transaksi `READY` dan drone sudah `ARRIVED_AT_MERCHANT`.
- **Cancel pelanggan** hanya sebelum paket diambil (`PENDING`/`PREPARING`/`READY`); drone bertugas ditarik pulang (`RETURNING_HOME`), uang lunas otomatis `REFUNDED`.
- **ABORT drone** tidak membatalkan transaksi — pesanan mengantre ulang dan otomatis diambil alih drone lain. Bila abort terjadi setelah paket diambil, paket dianggap kembali ke merchant (transaksi kembali `READY`) — penyederhanaan prototipe.
- **ETA** = sisa jarak haversine ÷ 10 m/dtk ke tujuan berikutnya (`eta_minutes` dibulatkan ke atas), diperbarui tiap telemetri.

---

## Pengujian

Backend sudah diuji **77 assertion end-to-end** yang mencakup seluruh 7 skenario wajib Kontrak Bab 11.4 plus kasus tepi (validasi, kepemilikan, urutan salah, body rusak):

1. Jalur bahagia penuh sampai DELIVERED
2. Antrean drone + pengisian otomatis saat drone lepas
3. Baterai rendah (DRN-004 20%) tidak pernah dipilih
4. Pembayaran gagal 2× lalu sukses
5. Merchant menolak → CANCELLED + REFUNDED
6. Pembatalan saat PREPARING → drone ditarik + refund
7. Urutan laporan salah ditolak 409 lalu diterima setelah prasyarat terpenuhi
8. ABORT drone → diambil alih drone lain sampai DELIVERED
9. Galat-galat simulator & validasi umum

Cara menjalankan ulang (server harus hidup):

```bash
npm run db:reset     # kembalikan data ke kondisi awal (wajib sebelum uji)
npm run dev          # terminal terpisah
npm run test:e2e     # terminal lain
```

Hasil di mesin pengembang (2 siklus penuh):

```
HASIL: 77 PASS, 0 FAIL (total 77)
Semua skenario uji Kontrak API Tahap 2 LULUS.
```

---

## Menguji dengan Thunder Client

1. Buka VS Code → Thunder Client → **Collections → Import** → pilih `docs/fooddrone.postman_collection.json` (format Postman v2.1, kompatibel).
2. Set **Environment / base URL**: `http://localhost:3000/api`. Koleksi memakai variabel `{{base_url}}`.
3. Header otentikasi sudah terisi contoh di tiap request (ganti sesuai skenario):
   - Pelanggan: `x-user-id: 00000000-0000-4000-8000-000000000101` (Dewi)
   - Merchant Warung Bu Sari: `x-user-id: 00000000-0000-4000-8000-000000000201` (Sari)
4. Alur cepat yang bisa diikuti manual:
   `POST /transactions` → `POST /payments/{id}/simulate` → `POST /merchant/transactions/{id}/accept` → `GET /transactions/{id}/tracking` → `POST /simulator/poll-task` → `POST /simulator/report` (ARRIVED_AT_MERCHANT) → `POST /merchant/transactions/{id}/ready` → `POST /simulator/report` (PICKED_UP → DEPARTED_TO_CUSTOMER → DELIVERED).

---

## Deploy ke Vercel

Struktur deploy sudah siap (`api/index.js` + `vercel.json` me-rewrite semua path ke fungsi `/api`, routing Express tidak berubah):

1. Push branch `dev-backend` ke GitHub.
2. Vercel → project `fooddrone-backend` (sudah terhubung repo) → **Settings → Environment Variables**:
   - `DATABASE_URL` = connection string Supabase (pooler port 6543)
   - `DATABASE_SSL` = `true`
3. Deploy. Base URL produksi: `https://fooddrone-backend.vercel.app/api`.

> Paket Hobby Vercel hanya punya cron 1×/hari — itulah sebabnya antrean dispatch dirancang **event-driven** (Bab 10.2 kontrak), bukan cron.

---

## Troubleshooting

| Gejala | Penyebab & solusi |
| --- | --- |
| `Gagal terhubung ke database: ECONNREFUSED` | PostgreSQL belum jalan / `DATABASE_URL` salah. Tes: `psql "$DATABASE_URL" -c "SELECT 1"` |
| `empty password returned by client` / SSL error ke Supabase | Set `DATABASE_SSL=true` (koneksi cloud wajib SSL) |
| `database "fooddrone" does not exist` | Buat dulu: `createdb fooddrone` atau lewat SQL Editor Supabase |
| `401 MISSING_AUTH` | Header `x-user-id` kosong/bukan UUID/user tidak ada di tabel users — lihat [Data Seed](#autentikasi-mock-dan-data-seed) |
| `403 FORBIDDEN` di endpoint merchant | User belum terdaftar di `merchant_users` — pakai UUID owner |
| `409 INVALID_STATE` terus-menerus | Baca `error.details.current_status` — biasanya urutan alur (mis. accept sebelum bayar) |
| Port 3000 terpakai | `PORT=3001 npm run dev` |
| `npm run test:e2e` banyak FAIL | Data seed sudah berubah — jalankan `npm run db:reset` dulu, ulangi uji |

---

## Catatan Implementasi

- Seluruh nama tabel/kolom mengikuti schema tim; `db/schema.sql` membuat **25 tabel lengkap** (termasuk voucher, dock, koridor, rute, audit untuk Tahap 3).
- `payment_method` dibuat nullable karena Kontrak menampilkan `null` sebelum transaksi dibayar (schema.md menandainya non-null — satu penyesuaian kecil yang dicatat di sini).
- RLS & policy Supabase tetap dikelola di dashboard Supabase; backend terhubung sebagai role `postgres` (pemilik tabel) dan tetap memvalidasi kepemilikan secara manual di setiap endpoint.
- Endpoint `/api/health` adalah utilitas tambahan di luar kontrak untuk cek server + database.

## Roadmap Tahap 3

- Voucher & promo (tabel sudah tersedia), alamat tersimpan, autentikasi sungguhan (JWT/Supabase Auth), gateway pembayaran asli menggantikan simulate, dashboard admin, rute & koridor udara.
