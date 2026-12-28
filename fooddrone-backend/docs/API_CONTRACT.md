# Kontrak API Backend — Tahap 2 (v1.0)

> Dokumen ini adalah salinan Markdown dari **FoodDrone — Kontrak API Backend Tahap 2 v1.0** (17 Desember 2026, penyusun: Raffi). Versi PDF adalah dokumen referensi; bila ada perbedaan, versi yang disepakati di grup tim yang menang.

## Daftar Isi

1. [Ringkasan Kontrak](#1-ringkasan-kontrak)
2. [Konvensi Umum](#2-konvensi-umum)
3. [Model Data dan Status Pesanan](#3-model-data-dan-status-pesanan)
4. [Alur End-to-End](#4-alur-end-to-end)
5. [Endpoint Katalog](#5-endpoint-katalog)
6. [Endpoint Transaksi Pelanggan](#6-endpoint-transaksi-pelanggan)
7. [Endpoint Simulasi Pembayaran](#7-endpoint-simulasi-pembayaran)
8. [Endpoint Merchant](#8-endpoint-merchant)
9. [Endpoint Simulator Webots](#9-endpoint-simulator-webots)
10. [Aturan Bisnis dan Konfigurasi](#10-aturan-bisnis-dan-konfigurasi)
11. [Data Seed untuk Pengujian](#11-data-seed-untuk-pengujian)
12. [Riwayat Perubahan](#12-riwayat-perubahan)

---

## 1. Ringkasan Kontrak

Kontrak API untuk backend FoodDrone Tahap 2 yang mencakup seluruh alur inti produk: penjelajahan katalog, pemesanan, pembayaran simulasi, konfirmasi merchant, dispatch drone otomatis, dan pengiriman sampai pesanan tercatat `DELIVERED`. Tujuannya agar tiga arah pekerjaan — aplikasi pelanggan, panel merchant, dan simulator Webots — dapat dikerjakan paralel tanpa menunggu backend selesai.

Seluruh nama tabel dan kolom mengikuti schema database tim (Supabase PostgreSQL, 25 tabel) secara persis: `transactions` + `transaction_items`, `fleet_drones`, `deliveries`, `delivery_tracking`, `drone_telemetry`, `drone_operations`, `transaction_status_history`. Respons API dipetakan langsung dari kolom-kolom tersebut.

Tabel `vouchers`, `drone_docks`, `air_corridors`, `drone_routes`, dan modul admin di luar cakupan Tahap 2 (dijadwalkan Tahap 3 — struktur tabel tidak berubah, hanya belum diekspos).

**Cakupan Tahap 2:** katalog, pemesanan langsung, pembayaran simulasi, panel merchant, dispatch otomatis + antrean, jembatan simulator Webots, pelacakan (poll 3 detik).

## 2. Konvensi Umum

### 2.1 URL Dasar dan Format Data

- Prefiks `/api`; produksi `https://fooddrone-backend.vercel.app/api` (dikonfirmasi ulang saat deploy), lokal `http://localhost:3000/api`.
- JSON UTF-8; stempel waktu ISO 8601 UTC (akhiran `Z`); koordinat derajat desimal WGS-84 (`lat`, `lng`) — sama dengan proyeksi OSM dunia Webots; uang rupiah bilangan bulat.

### 2.2 Autentikasi Mock

Header `x-user-id` berisi UUID dari tabel `users`. Endpoint merchant hanya menerima user yang terdaftar di `merchant_users` (role `OWNER`) — meniru kebijakan RLS `is_merchant_of`. Endpoint simulator tanpa header; drone diidentifikasi lewat `drone_code`.

- Pelanggan — `00000000-0000-4000-8000-000000000101` (Dewi Lestari)
- Merchant (owner Warung Bu Sari) — `00000000-0000-4000-8000-000000000201` (Sari Wulandani)
- Simulator — tanpa header; `drone_code` mis. `DRN-001`

### 2.3 Amplop Respons dan Galat

Sukses: `{ "success": true, "data": ... }`. Gagal: `{ "success": false, "error": { "code", "message", "details?" } }`.

| Kode | HTTP | Kapan muncul |
| --- | --- | --- |
| `MISSING_AUTH` | 401 | Header `x-user-id` tidak ada/bukan UUID sah/user tidak dikenal |
| `MALFORMED_BODY` | 400 | Body bukan JSON valid |
| `VALIDATION_ERROR` | 422 | Field hilang/invalid, qty 0, item bukan milik merchant, koordinat kosong |
| `NOT_FOUND` | 404 | Resource tidak ada, atau ada tapi bukan milik pemanggil (tidak dibocorkan) |
| `FORBIDDEN` | 403 | User sah tapi tidak berhak (user biasa memanggil endpoint merchant) |
| `INVALID_STATE` | 409 | Aksi bertabrakan dengan status saat ini |
| `DRONE_NOT_READY` | 409 | Khusus simulator: `drone_code` tidak dikenal |
| `INTERNAL` | 500 | Kegagalan tak terduga |

### 2.4 Interval Polling

| Fitur | Endpoint | Interval |
| --- | --- | --- |
| Pelacakan pelanggan | `GET /transactions/:id/tracking` | 3 detik |
| Ambil tugas Webots | `POST /simulator/poll-task` | 2 detik |
| Telemetri drone | `POST /simulator/telemetry` | 1 detik |

### 2.5 Peta Endpoint Tahap 2

| Method | Path | Untuk | Autentikasi |
| --- | --- | --- | --- |
| GET | `/merchants` | Pelanggan | publik |
| GET | `/merchants/:id` | Pelanggan | publik |
| POST | `/transactions` | Pelanggan | `x-user-id` |
| GET | `/transactions` | Pelanggan | `x-user-id` |
| GET | `/transactions/:id` | Pelanggan | `x-user-id` (pemilik) |
| POST | `/transactions/:id/cancel` | Pelanggan | `x-user-id` (pemilik) |
| GET | `/transactions/:id/tracking` | Pelanggan | `x-user-id` (pemilik) |
| POST | `/payments/:transactionId/simulate` | Pelanggan | `x-user-id` (pemilik) |
| GET | `/merchant/transactions` | Merchant | `x-user-id` + merchant_users |
| POST | `/merchant/transactions/:id/accept` | Merchant | `x-user-id` + merchant_users |
| POST | `/merchant/transactions/:id/reject` | Merchant | `x-user-id` + merchant_users |
| POST | `/merchant/transactions/:id/ready` | Merchant | `x-user-id` + merchant_users |
| GET | `/simulator/drones` | Webots | publik |
| POST | `/simulator/poll-task` | Webots | publik |
| POST | `/simulator/telemetry` | Webots | publik |
| POST | `/simulator/report` | Webots | publik |

## 3. Model Data dan Status Pesanan

Status berada di dua lapis: **status transaksi** (`transactions.status`) untuk nasib makanan/pembayaran dari sudut pelanggan, dan **status pengiriman** (`deliveries.delivery_status`) untuk detail pergerakan drone. Frontend membaca lapis pertama untuk badge status dan lapis kedua untuk animasi peta; Webots bekerja pada lapis kedua.

### 3.1 Status Transaksi

```
PENDING → PREPARING → READY → PICKED_UP → DELIVERING → DELIVERED
```

`CANCELLED` dapat dicapai dari `PENDING`, `PREPARING`, atau `READY` (sebelum paket diambil drone).

| Dari | Ke | Pemicu (aktor — endpoint) | Efek samping |
| --- | --- | --- | --- |
| (baru) | PENDING | Pelanggan — POST /transactions | Kode `FD-XXXXXX`; item di-snapshot; `placed_at` |
| PENDING | PREPARING | Merchant — accept (syarat `payment_status` PAID) | `preparing_at`; baris `deliveries` dibuat; auto-dispatch |
| PENDING | CANCELLED | Merchant — reject, atau Pelanggan — cancel | `cancelled_at`, `cancel_reason`; PAID → REFUNDED |
| PREPARING | READY | Merchant — ready | `ready_at`; paket mulai boleh diambil drone |
| PREPARING / READY | CANCELLED | Pelanggan — cancel | Drone bertugas dilepas; PAID → REFUNDED |
| READY | PICKED_UP | Simulator — report PICKED_UP | `pickup_at` |
| PICKED_UP | DELIVERING | Simulator — report DEPARTED_TO_CUSTOMER | `delivering_at` |
| DELIVERING | DELIVERED | Simulator — report DELIVERED | `delivered_at`; drone RETURNING_HOME, tugas dilepas |

### 3.2 Status Pembayaran

- `transactions.payment_status`: `UNPAID` (belum lunas, termasuk setelah percobaan gagal — boleh mengulang simulate), `PAID` (lunas; syarat merchant accept), `REFUNDED` (ditolak/dibatalkan setelah lunas).
- `payments.status` (satu baris per percobaan): `PAID`, `FAILED` (jejak audit), `REFUNDED`.

### 3.3 Status Pengiriman (`deliveries.delivery_status`)

Satu transaksi maksimal satu baris `deliveries` (`transaction_id` unik).

| Nilai | Makna | Ditulis oleh |
| --- | --- | --- |
| `PENDING_ASSIGNMENT` | Belum ada drone memenuhi syarat; menunggu antrean dispatch | backend |
| `EN_ROUTE_TO_MERCHANT` | Drone terbang menuju merchant | backend (saat dispatch) |
| `ARRIVED_AT_MERCHANT` | Drone menunggu di merchant | simulator |
| `EN_ROUTE_TO_CUSTOMER` | Paket di drone, terbang ke pelanggan | simulator |
| `DELIVERED` | Pengiriman tuntas; drone pulang | simulator |
| `ABORTED` | Drone membatalkan diri (mis. baterai kritis); transaksi diantrekan ulang | simulator |

### 3.4 Status Drone (`fleet_drones.status`)

| Nilai | Makna |
| --- | --- |
| `IDLE` | Siap menerima tugas; kandidat dispatch bila `battery >= 30` |
| `CHARGING` | Mengisi daya; bukan kandidat |
| `ON_MISSION` | Bertugas; `task_transaction_id` terisi |
| `RETURNING_HOME` | Pulang setelah DELIVERED/ABORT; kembali IDLE setelah mendarat |
| `MAINTENANCE` | Ditarik dari rotasi |

### 3.5 Tabel Inti dan Relasinya

`users` (identitas) · `merchants` + `menu_items` (katalog) · `merchant_users` (pemetaan user→merchant) · `transactions` + `transaction_items` (pesanan + snapshot) · `payments` (jejak percobaan) · `fleet_drones` (armada) · `deliveries` (pengiriman 1:1 ke transaksi) · `delivery_tracking` (titik jejak) · `drone_telemetry` (telemetri audit) · `drone_operations` (satu baris per misi) · `transaction_status_history` (linimasa).

## 4. Alur End-to-End

| # | Aktor | Aksi | Endpoint | Status transaksi | Status delivery |
| --- | --- | --- | --- | --- | --- |
| 1 | Pelanggan | Membuat pesanan | POST /transactions | PENDING | (belum ada) |
| 2 | Pelanggan | Membayar simulasi sukses | POST /payments/:id/simulate | PENDING · PAID | (belum ada) |
| 3 | Merchant | Melihat pesanan masuk | GET /merchant/transactions | PENDING · PAID | (belum ada) |
| 4 | Merchant | Menerima pesanan | POST .../accept | PREPARING | EN_ROUTE_TO_MERCHANT |
| 5 | Webots | Mengambil tugas (poll) | POST /simulator/poll-task | PREPARING | EN_ROUTE_TO_MERCHANT |
| 6 | Webots | Telemetri tiap 1 detik | POST /simulator/telemetry | PREPARING | EN_ROUTE_TO_MERCHANT |
| 7 | Merchant | Menandai makanan siap | POST .../ready | READY | EN_ROUTE_TO_MERCHANT |
| 8 | Webots | Lapor tiba di merchant | POST /simulator/report | READY | ARRIVED_AT_MERCHANT |
| 9 | Webots | Lapor paket diambil | POST /simulator/report | PICKED_UP | ARRIVED_AT_MERCHANT |
| 10 | Webots | Terbang ke pelanggan | POST /simulator/report | DELIVERING | EN_ROUTE_TO_CUSTOMER |
| 11 | Webots | Lapor paket sampai | POST /simulator/report | DELIVERED | DELIVERED |
| 12 | Pelanggan | Melacak (poll 3 detik) | GET /transactions/:id/tracking | mengikuti | mengikuti |

**Jalur tepi yang wajib ditangani klien:** (1) antrean drone — `PENDING_ASSIGNMENT`, `drone` null, UI menampilkan "sedang mencari drone", terisi otomatis saat drone tersedia; (2) pembayaran gagal — transaksi tetap hidup di PENDING UNPAID, tombol coba lagi cukup memanggil ulang simulate; (3) merchant menolak — lunas yang ditolak menjadi CANCELLED + REFUNDED; (4) pembatalan pelanggan — hanya sebelum paket diambil, drone ditarik pulang; (5) drone abort — pesanan kembali mengantre, tidak otomatis batal.

## 5. Endpoint Katalog

### 5.1 Daftar Merchant

`GET /merchants` — publik · query opsional `q` (cari nama, case-insensitive).

Seluruh merchant `is_active = true`, urut nama.

```json
{
  "success": true,
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000301",
      "name": "Warung Bu Sari",
      "description": "Masakan rumahan khas Sukabumi",
      "address": "Jl. R. E. Martadinata No. 45, Sukabumi",
      "lat": -6.92201,
      "lng": 106.92685,
      "emoji": null,
      "logo_url": null,
      "cover_url": null,
      "is_active": true
    }
  ]
}
```

### 5.2 Detail Merchant Beserta Menu

`GET /merchants/:id` — publik. Item habis tetap dikirim dengan `is_available: false`. Galat `NOT_FOUND 404` bila tidak ditemukan.

```json
{
  "success": true,
  "data": {
    "id": "00000000-0000-4000-8000-000000000301",
    "name": "Warung Bu Sari",
    "menu_items": [
      {
        "id": "00000000-0000-4000-8000-000000000401",
        "name": "Nasi Goreng Spesial",
        "description": "Nasi goreng telur, ayam, dan kerupuk",
        "price": 18000,
        "category": "Makanan",
        "emoji": null,
        "is_available": true,
        "image_url": null,
        "preparation_time_minutes": 15
      }
    ]
  }
}
```

## 6. Endpoint Transaksi Pelanggan

Semua butuh `x-user-id` dan hanya berlaku untuk transaksi milik pemanggil — transaksi orang lain diperlakukan seperti tidak ada (`NOT_FOUND`), bukan `FORBIDDEN`.

### 6.1 Membuat Pesanan (Checkout)

`POST /transactions` — header `x-user-id`.

Request:

```json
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

Respons `201` (dipotong):

```json
{
  "success": true,
  "data": {
    "id": "3f2a9c1e-7b44-4d8a-9f6e-2c81d5b7a610",
    "code": "FD-8F3K2A",
    "status": "PENDING",
    "payment_status": "UNPAID",
    "payment_method": null,
    "user_id": "00000000-0000-4000-8000-000000000101",
    "merchant": { "id": "00000000-0000-4000-8000-000000000301", "name": "Warung Bu Sari", "lat": -6.92201, "lng": 106.92685 },
    "items": [
      { "menu_item_id": "...0401", "name": "Nasi Goreng Spesial", "price": 18000, "qty": 2, "subtotal": 36000 },
      { "menu_item_id": "...0402", "name": "Es Teh Manis", "price": 5000, "qty": 1, "subtotal": 5000 }
    ],
    "subtotal": 41000,
    "delivery_fee": 5000,
    "total": 46000,
    "destination": { "lat": -6.9312, "lng": 106.9187, "address": "Jl. Cibadak No. 12, Sukabumi" },
    "note": "Pedas sedang",
    "placed_at": "2026-12-17T09:41:12Z"
  }
}
```

Aturan validasi:

- Merchant harus aktif; semua `menu_item_id` milik merchant yang sama dan `is_available true`.
- `qty` bilangan bulat 1–50; `destination_lat`/`destination_lng` wajib; `address`/`note` opsional.
- Subtotal dihitung dari harga menu di database (harga klien diabaikan); ongkir tetap Rp 5.000; total = subtotal + ongkir.
- Kode transaksi `FD-` + 6 karakter alfanumerik huruf besar.
- Nama & harga item di-snapshot ke `transaction_items`.

### 6.2 Riwayat Transaksi

`GET /transactions` — query opsional `status`. Terbaru dahulu, bentuk ringkas (sama dengan detail tanpa blok `items`, `delivery`, `payment`).

### 6.3 Detail Transaksi

`GET /transactions/:id` — bentuk dasar sama dengan respons 201, ditambah `items`, `delivery` (id, `delivery_status`, `drone {code, battery}` atau null), `payment` (`status`, `method`, `paid_at`), serta stempel waktu seluruh tahap.

### 6.4 Membatalkan Transaksi

`POST /transactions/:id/cancel` — body `{ "reason": "..." }` opsional. Sah selama `PENDING`/`PREPARING`/`READY`; selain itu `INVALID_STATE 409`. Efek: `cancelled_at` + `cancel_reason`, PAID → REFUNDED, drone bertugas dilepas (RETURNING_HOME).

### 6.5 Pelacakan (Tracking)

`GET /transactions/:id/tracking` — poll tiap 3 detik. Respons ringan: status transaksi + payment, `delivery` (status, drone + posisi + baterai, `pickup`, `destination`, `estimated_arrival`, `eta_minutes`), `recent_positions` (maks. 20 titik, lama→baru), `timeline` dari `transaction_status_history`.

```json
{
  "success": true,
  "data": {
    "transaction_id": "3f2a9c1e-...",
    "code": "FD-8F3K2A",
    "status": "DELIVERING",
    "payment_status": "PAID",
    "merchant_name": "Warung Bu Sari",
    "delivery": {
      "status": "EN_ROUTE_TO_CUSTOMER",
      "drone": { "code": "DRN-001", "status": "ON_MISSION", "battery": 72, "lat": -6.92561, "lng": 106.92214 },
      "pickup": { "lat": -6.92201, "lng": 106.92685 },
      "destination": { "lat": -6.9312, "lng": 106.9187 },
      "estimated_arrival": "2026-12-17T09:58:40Z",
      "eta_minutes": 3
    },
    "recent_positions": [
      { "lat": -6.92561, "lng": 106.92214, "battery": 72, "recorded_at": "2026-12-17T09:55:12Z" }
    ],
    "timeline": [
      { "status": "PENDING", "at": "2026-12-17T09:41:12Z" },
      { "status": "PREPARING", "at": "2026-12-17T09:43:02Z" },
      { "status": "READY", "at": "2026-12-17T09:52:30Z" },
      { "status": "PICKED_UP", "at": "2026-12-17T09:53:41Z" },
      { "status": "DELIVERING", "at": "2026-12-17T09:53:52Z" }
    ]
  }
}
```

`delivery` null atau `delivery.drone` null berarti masih mengantre — tampilkan "menunggu drone". `eta_minutes`/`estimated_arrival` = sisa jarak haversine ÷ 10 m/dtk ke tujuan berikutnya, diperbarui tiap telemetri.

## 7. Endpoint Simulasi Pembayaran

### 7.1 Simulasi Pembayaran

`POST /payments/:transactionId/simulate` — header `x-user-id` (pemilik). Body `{ "result": "success" }`.

- `result` menerima `success`/`fail`, tidak peka huruf besar-kecil; lainnya `VALIDATION_ERROR 422`.
- Sukses: `payments.status = PAID` + `paid_at`; `transactions.payment_status = PAID`.
- Gagal: `payments.status = FAILED`; transaksi tetap PENDING UNPAID — coba lagi cukup panggil ulang.
- Hanya untuk transaksi PENDING milik pemanggil dan belum lunas (`INVALID_STATE 409` bila sudah PAID).

```json
{
  "success": true,
  "data": {
    "payment": {
      "id": "9d4b2f0a-...",
      "status": "PAID",
      "amount": 46000,
      "payment_method": "MOCK",
      "payment_provider": "fooddrone-simulator",
      "paid_at": "2026-12-17T09:42:50Z"
    },
    "transaction": { "id": "3f2a9c1e-...", "status": "PENDING", "payment_status": "PAID" }
  }
}
```

## 8. Endpoint Merchant

Header `x-user-id` milik user terdaftar di `merchant_users`; user biasa mendapat `FORBIDDEN 403`. Respons hanya memuat transaksi milik merchant pemanggil.

### 8.1 Daftar Pesanan Merchant

`GET /merchant/transactions` — query opsional `status` (mis. `?status=PENDING`).

```json
{
  "success": true,
  "data": [
    {
      "id": "3f2a9c1e-...",
      "code": "FD-8F3K2A",
      "status": "PENDING",
      "payment_status": "PAID",
      "total": 46000,
      "customer_name": "Dewi Lestari",
      "items_count": 3,
      "destination": { "lat": -6.9312, "lng": 106.9187 },
      "note": "Pedas sedang",
      "placed_at": "2026-12-17T09:41:12Z"
    }
  ]
}
```

### 8.2 Menerima Pesanan

`POST /merchant/transactions/:id/accept` — syarat `PENDING` + `PAID`, selain itu `INVALID_STATE 409`. Setelah accept backend langsung menjalankan dispatch otomatis. Respons selalu menyertakan kondisi pengiriman:

```json
{
  "success": true,
  "data": {
    "transaction": { "id": "3f2a9c1e-...", "status": "PREPARING", "preparing_at": "2026-12-17T09:43:02Z" },
    "delivery": {
      "id": "6e1fb3c2-...",
      "delivery_status": "EN_ROUTE_TO_MERCHANT",
      "drone": { "code": "DRN-001", "battery": 100 }
    }
  }
}
```

Bentuk armada penuh: `"delivery_status": "PENDING_ASSIGNMENT", "drone": null`.

### 8.3 Menolak Pesanan

`POST /merchant/transactions/:id/reject` — hanya untuk PENDING. Body `{ "reason": "Bahan habis" }` opsional. Efek: CANCELLED + `cancel_reason` "Ditolak merchant: ..." + PAID → REFUNDED.

### 8.4 Menandai Makanan Siap

`POST /merchant/transactions/:id/ready` — status harus PREPARING. Efek: `READY` + `ready_at`. Simulator hanya boleh melaporkan PICKED_UP setelah status READY; `food_ready` pada poll-task menjadi `true` setelah endpoint ini dipanggil.

## 9. Endpoint Simulator Webots

Seluruh endpoint publik; drone dikenali lewat `drone_code` — Webots tidak perlu mengurus UUID. Pola: `GET /simulator/drones` sekali saat inisialisasi, lalu tiga loop (poll-task 2 dtk, telemetry 1 dtk, report saat peristiwa).

### 9.1 Daftar Armada

`GET /simulator/drones` — seluruh drone + status, baterai, posisi, home (untuk spawn armada).

```json
{
  "success": true,
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000501",
      "code": "DRN-001",
      "status": "IDLE",
      "battery": 100,
      "lat": -6.92688,
      "lng": 106.9285,
      "home_lat": -6.92688,
      "home_lng": 106.9285,
      "task_transaction_id": null
    }
  ]
}
```

### 9.2 Mengambil Tugas (Poll-Task)

`POST /simulator/poll-task` — body `{ "drone_code": "DRN-001" }`. Tidak ada tugas → `{ "task": null }`. Tugas aktif terus dikirim ulang sampai selesai (stateless, tahan crash).

```json
{
  "success": true,
  "data": {
    "task": {
      "transaction_id": "3f2a9c1e-...",
      "transaction_code": "FD-8F3K2A",
      "phase": "TO_MERCHANT",
      "delivery_status": "EN_ROUTE_TO_MERCHANT",
      "pickup": { "lat": -6.92201, "lng": 106.92685, "name": "Warung Bu Sari" },
      "dropoff": { "lat": -6.9312, "lng": 106.9187, "name": "Pelanggan FD-8F3K2A" },
      "food_ready": false,
      "assigned_at": "2026-12-17T09:43:05Z"
    }
  }
}
```

Perilaku per fase: `TO_MERCHANT` — terbang ke pickup, lalu laporkan `ARRIVED_AT_MERCHANT`; `AT_MERCHANT` — tunggu `food_ready` true lalu laporkan `PICKED_UP`; `TO_CUSTOMER` — terbang ke dropoff, tiba lapor `DELIVERED`, lalu pulang ke home.

### 9.3 Telemetri

`POST /simulator/telemetry` — tiap 1 detik. Backend mencatat ke `drone_telemetry`, menambah titik ke `delivery_tracking` bila ON_MISSION, memperbarui `fleet_drones` (lat/lng/battery/status), dan memperbarui `estimated_arrival`.

```json
{
  "drone_code": "DRN-001",
  "lat": -6.92561,
  "lng": 106.92214,
  "altitude": 40.0,
  "speed": 8.5,
  "battery": 72,
  "status": "ON_MISSION"
}
```

`altitude`/`speed` opsional; `status` boleh dikirim hanya saat berubah; nilai status tidak sah diterima sebagai catatan tetapi tidak mengubah status resmi.

### 9.4 Laporan Peristiwa Misi (Report)

`POST /simulator/report` — body `{ "drone_code", "event", "note?" }`. Backend memvalidasi urutan; laporan yang melompat ditolak `INVALID_STATE 409`.

| Event | Prasyarat | Efek transaksi | Efek delivery / drone |
| --- | --- | --- | --- |
| `ARRIVED_AT_MERCHANT` | Drone bertugas, fase terbang ke merchant selesai | Tidak berubah | `ARRIVED_AT_MERCHANT` |
| `PICKED_UP` | Transaksi READY dan drone sudah tiba di merchant | `PICKED_UP`, `pickup_at` | Menunggu keberangkatan |
| `DEPARTED_TO_CUSTOMER` | Transaksi PICKED_UP | `DELIVERING`, `delivering_at` | `EN_ROUTE_TO_CUSTOMER` |
| `DELIVERED` | Transaksi DELIVERING dan drone tiba di pelanggan | `DELIVERED`, `delivered_at` | `DELIVERED`; drone RETURNING_HOME, tugas dilepas |
| `ABORT` | Drone sedang bertugas | Tidak berubah (tetap PREPARING/READY) | `ABORTED`; drone dilepas; transaksi diantrekan ulang |

`note` opsional dan tercatat pada `drone_operations`. Event di luar daftar → `VALIDATION_ERROR 422`; `drone_code` tak dikenal → `DRONE_NOT_READY 409`.

## 10. Aturan Bisnis dan Konfigurasi

### 10.1 Perhitungan Harga

Seluruh perhitungan harga terjadi di server. Subtotal = Σ harga menu di DB × qty (di-snapshot ke `transaction_items`). Ongkir tetap Rp 5.000 (`DELIVERY_FEE_FLAT`). Contoh seed: 2× Nasi Goreng Spesial (36.000) + 1× Es Teh Manis (5.000) = subtotal 41.000, ongkir 5.000, total 46.000.

### 10.2 Dispatch Otomatis dan Antrean

Dispatch berjalan saat merchant accept dan diulang setiap peluang muncul. Kandidat: `IDLE` + baterai ≥ 30, dipilih baterai tertinggi, lalu drone dikunci (`task_transaction_id` terisi, status `ON_MISSION`, baris `drone_operations` dibuat, delivery → `EN_ROUTE_TO_MERCHANT`). Bila tidak ada kandidat: `PENDING_ASSIGNMENT` + `drone` null.

Antrean dibangunkan oleh **tiga pemicu event-driven** (bukan cron — paket Vercel Hobby hanya menyediakan cron 1×/hari): (1) telemetri melaporkan drone kembali IDLE dengan baterai memadai; (2) berakhirnya misi lain lewat DELIVERED/ABORT; (3) diterimanya pesanan baru oleh merchant.

### 10.3 Estimasi Kedatangan (ETA)

Sisa jarak haversine antara posisi drone terakhir dan tujuan berikutnya ÷ 10 m/dtk (`DRONE_SPEED_MPS`). Muncul sebagai `estimated_arrival` dan `eta_minutes` (dibulatkan ke atas), diperbarui tiap telemetri. Estimasi untuk UI, bukan jaminan.

### 10.4 Pembatalan, Abort, dan Uang

Cancel pelanggan hanya sebelum paket diambil (PENDING/PREPARING/READY). Setiap transaksi lunas yang berakhir CANCELLED otomatis REFUNDED. ABORT tidak membatalkan transaksi — hanya mengantrekan ulang; keputusan tetap di tangan pelanggan dan merchant. Tidak ada biaya pembatalan pada Tahap 2.

### 10.5 Keamanan dan RLS

RLS aktif di Supabase. Backend memvalidasi kepemilikan secara manual di setiap endpoint (meniru kebijakan RLS): pelanggan hanya melihat transaksinya, merchant hanya tokonya, simulator hanya mengubah transaksi milik drone bertugas.

### 10.6 Konstanta Terpusat

| Konstanta | Nilai | Keterangan |
| --- | --- | --- |
| `DELIVERY_FEE_FLAT` | 5000 | Ongkir tetap per transaksi |
| `MIN_BATTERY_PERCENT` | 30 | Ambang baterai kandidat dispatch |
| `DRONE_SPEED_MPS` | 10 | Kecepatan asumsi untuk ETA |
| `TRANSACTION_CODE_PREFIX` | FD | Awalan kode + 6 karakter alfanumerik |
| `MAX_QTY_PER_ITEM` | 50 | Batas qty per baris item |
| `RECENT_POSITIONS_LIMIT` | 20 | Titik jejak terakhir di tracking |

## 11. Data Seed untuk Pengujian

`db/seed.sql` adalah sumber data pengujian bersama. Semua UUID entitas seed deterministik `00000000-0000-4000-8000-000000000XXX`; transaksi dan pembayaran runtime memakai UUID acak. Koordinat contoh area Sukabumi — akan disesuaikan dengan dunia OSM yang diekspor Bintang (nilai boleh bergeser, struktur tidak).

### 11.1 Pengguna

| ID (akhiran) | Nama | Peran |
| --- | --- | --- |
| `...0101` | Dewi Lestari | Pelanggan — happy path |
| `...0102` | Budi Santoso | Pelanggan — dua pesanan bersamaan |
| `...0201` | Sari Wulandani | Owner Warung Bu Sari |
| `...0202` | Andi Pratama | Owner Kopi Nusantara |
| `...0203` | Yunus Hidayat | Owner Martabak Bang Yunus |

### 11.2 Merchant dan Menu

| ID (akhiran) | Merchant | lat | lng |
| --- | --- | --- | --- |
| `...0301` | Warung Bu Sari | -6.92201 | 106.92685 |
| `...0302` | Kopi Nusantara | -6.92750 | 106.93210 |
| `...0303` | Martabak Bang Yunus | -6.91810 | 106.92140 |

| ID (akhiran) | Merchant | Item | Harga |
| --- | --- | --- | --- |
| `...0401` | Warung Bu Sari | Nasi Goreng Spesial | 18.000 |
| `...0402` | Warung Bu Sari | Es Teh Manis | 5.000 |
| `...0403` | Kopi Nusantara | Kopi Susu Gula Aren | 22.000 |
| `...0404` | Kopi Nusantara | Croissant Butter | 25.000 |
| `...0405` | Martabak Bang Yunus | Martabak Manis Cokelat | 30.000 |
| `...0406` | Martabak Bang Yunus | Martabak Telur Spesial | 28.000 |

### 11.3 Armada Drone

Semua parkir di home `(-6.92688, 106.92850)`.

| Kode | ID (akhiran) | Baterai | Status | Catatan |
| --- | --- | --- | --- | --- |
| DRN-001 | `...0501` | 100% | IDLE | Drone utama |
| DRN-002 | `...0502` | 85% | IDLE | Cadangan pertama |
| DRN-003 | `...0503` | 60% | IDLE | Cadangan kedua |
| DRN-004 | `...0504` | 20% | CHARGING | Di bawah ambang — tak pernah terpilih |

### 11.4 Skenario Uji yang Harus Lulus

1. **Jalur bahagia penuh** — Dewi memesan di Warung Bu Sari, bayar sukses, Sari accept + ready, DRN-001 mengantar sampai DELIVERED.
2. **Antrean drone** — dua pesanan bersamaan dengan hanya DRN-001 layak; kedua menunggu di PENDING_ASSIGNMENT lalu otomatis terisi begitu DRN-001 selesai.
3. **Baterai rendah** — hanya DRN-004 (20%) tersedia → pesanan tetap mengantre, tidak pernah didispatch.
4. **Pembayaran gagal lalu sukses** — simulate fail dua kali, coba lagi tetap hidup, lalu sukses melanjutkan alur.
5. **Merchant menolak** — pesanan lunas ditolak → CANCELLED + REFUNDED.
6. **Pembatalan saat PREPARING** — drone terbang ditarik pulang (RETURNING_HOME) + uang kembali.
7. **Urutan salah** — PICKED_UP sebelum ready ditolak 409, lalu berhasil setelah ready.

> Catatan integrasi Webots: backend hanya memahami koordinat derajat desimal; pemetaan ke koordinat lokal dunia Webots adalah tanggung jawab simulator, dikalibrasi sekali terhadap dunia OSM yang sama dengan seed.

## 12. Riwayat Perubahan

| Versi | Tanggal | Perubahan | Penyusun |
| --- | --- | --- | --- |
| 1.0 | 17 Des 2026 | Draf awal kontrak Tahap 2: 16 endpoint, model status dua lapis, aturan dispatch dan antrean, data seed | Raffi |

Usulan perubahan dikirim lewat grup tim; bila disetujui, backend mengubah implementasi, versi dokumen naik, dan tabel ini menjadi catatan keputusan. Perubahan breaking (mengganti nama field, mengubah bentuk respons, menghapus status) wajib diumumkan sebelum digabung.

Artefak pendamping di repo: `docs/API_CONTRACT.md` (dokumen ini) dan `docs/fooddrone.postman_collection.json` (koleksi request siap pakai, dapat diimpor ke Postman/Thunder Client).
