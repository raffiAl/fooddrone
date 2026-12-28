# FoodDrone Frontend — Tahap 2

Frontend FoodDrone Tahap 2 (Universitas Nusa Putra): **aplikasi pelanggan** (mobile-first, tampil
seperti aplikasi ponsel) dan **panel merchant** (desktop/tablet) yang terhubung ke satu backend
Express yang sama di `http://localhost:3000/api`.

Desain mengikuti Figma **"FoodDrone (SkyBite)"** oleh Rayhan Sandika — palet biru langit,
aksen deep blue `#006398`, CTA hitam, font Plus Jakarta Sans + Inter, kartu radius 12.
Data 100% hidup dari API kontrak Tahap 2 (tidak ada mock/hardcode data di frontend).

---

## Tech stack (versi stabil terbaru, Des 2026)

| Kebutuhan | Paket | Versi |
| --- | --- | --- |
| Build tool | Vite | 8.4.6 |
| UI library | React | 19.3.1 |
| Bahasa | TypeScript (strict) | 7.1.2 |
| Styling | Tailwind CSS | 4.3.5 |
| Server state + polling | @tanstack/react-query | 5.109.0 |
| Routing | react-router | 8.5.5 |
| Peta tracking | leaflet + react-leaflet | 1.9.4 + 5.0.0 |
| Ikon | lucide-react | 1.96.0 |
| HTTP client | fetch bawaan | — |

## Cara menjalankan

Prasyarat: **backend FoodDrone sudah jalan** di `http://localhost:3000/api` (repo
`fooddrone-backend`, branch `dev-backend`, jalankan sesuai README backend).

```bash
npm install

# (opsional) salin env — default sudah http://localhost:3000/api
cp .env.example .env

npm run dev
```

Buka `http://localhost:5173` — akan muncul **pemilih akun** (login mock Tahap 2).

Perintah lain:

```bash
npm run typecheck   # tsc --noEmit (strict)
npm run build       # typecheck + build produksi ke dist/
npm run preview     # cek hasil build produksi
```

> Peta memuat tile OpenStreetMap, jadi butuh koneksi internet untuk layer peta.
> Set `VITE_API_URL` bila backend jalan di host lain (mis. deploy Vercel).

## Dua mode dalam satu repo

- **Aplikasi pelanggan** → route `/app/**` — mobile-first (target 375–430px; di desktop tampil
  sebagai bingkai ponsel terpusat), bottom navigation: Beranda, Pesanan, Promo, Akun Saya.
- **Panel merchant** → route `/merchant` — desktop/tablet (≥1024px): tabel pesanan, aksi
  terima/tolak/siap, monitor pesanan berjalan, notifikasi pesanan baru (suara + sorotan).

**Keputusan:** satu entry point (`index.html`) dengan react-router (mode *library routing*),
karena paling sederhana — tanpa konfigurasi multi-entry di Vite, guard role cukup lewat
komponen `<CustomerGuard />`, dan dua aplikasi tetap bisa dibuka di tab berbeda.

## Akun seed (login mock — header `x-user-id`)

| Pilih sebagai | Nama | UUID |
| --- | --- | --- |
| Pelanggan | Dewi Lestari | `00000000-0000-4000-8000-000000000101` |
| Pelanggan | Budi Santoso | `00000000-0000-4000-8000-000000000102` |
| Owner Warung Bu Sari | Sari Wulandani | `00000000-0000-4000-8000-000000000201` |
| Owner Kopi Nusantara | Andi Pratama | `00000000-0000-4000-8000-000000000202` |
| Owner Martabak Bang Yunus | Yunus Hidayat | `00000000-0000-4000-8000-000000000203` |

Pilihan akun disimpan di `localStorage` (`fooddrone.session.userId`); keranjang per akun
disimpan di `sessionStorage`. Galat `MISSING_AUTH`/`FORBIDDEN` otomatis mengembalikan pengguna
ke pemilih akun.

## Alur demo end-to-end (Bagian 9 kontrak)

1. Masuk sebagai **Dewi** → Warung Bu Sari → Nasi Goreng ×2 + Es Teh ×1 → pilih titik antar di
   peta → **Buat Pesanan** (muncul kode `FD-XXXXXX`, total Rp46.000 dari server).
2. Di halaman pembayaran: klik **Simulasikan Gagal** dulu (transaksi tetap aman, bisa coba
   lagi) → lalu **Bayar Berhasil** → status `PAID`.
3. Buka `/merchant`, pilih owner **Sari** → pesanan muncul di tabel → **Terima** → status
   `PREPARING`, drone ditugaskan otomatis oleh backend (tampil di toast + monitor).
4. **Tandai Siap** saat makanan selesai dimasak.
5. Kembali sebagai pelanggan → buka **Lacak** (`/app/tracking/:id`) → drone bergerak di peta
   (marker + polyline `recent_positions`, ETA, baterai; auto-update tiap 3 detik) sampai
   `DELIVERED`.
6. Skenario tepi: pesanan baru lalu owner **Tolak** (otomatis `REFUNDED`), atau pelanggan
   **Batalkan** saat `PENDING/PREPARING/READY` (dialog alasan, uang kembali bila lunas).

## Struktur proyek

```
src/
├── api/          # client fetch (amplop respons, ApiError, x-user-id) + hooks React Query
├── components/
│   ├── layout/   # AppScreen (bingkai ponsel), ScreenHeader, BottomNav
│   ├── map/      # DestinationPicker (checkout), TrackingMap (marker drone + polyline)
│   └── ui/       # Chip, Modal, Skeleton/Empty/Error state
├── hooks/        # useSession, useCart, useToast
├── lib/          # config env, format rupiah/waktu, label & warna status, geo Sukabumi
├── pages/
│   ├── app/      # Beranda, DetailMerchant, Checkout, Pembayaran, Pesanan, Detail, Tracking
│   └── merchant/ # Panel merchant (pemilih owner + tabel + monitor)
└── types/        # tipe kontrak API (Bagian 5 prompt) — tanpa `any`
```

## Aturan integrasi yang dipatuhi

- Amplop respons `{success, data}` / `{success, error:{code, message}}` — `error.message`
  (bahasa Indonesia) langsung ditampilkan ke toast/inline; branching pakai `error.code`.
- Harga **selalu** dari server: layar keranjang hanya menampilkan harga per item (data menu);
  subtotal/ongkir/total baru dirender dari respons `POST /transactions` (tidak ada perhitungan
  harga di klien).
- Status hanya dirender dari `data.status` terbaru; tidak ada asumsi transisi di UI.
- Polling pakai React Query `refetchInterval`: tracking pelanggan **3 detik**, daftar pesanan
  merchant **5 detik** (+ tombol muat ulang manual).
- `delivery === null` atau `delivery.drone === null` → tampil “menunggu drone ditugaskan”
  (bukan error); `ABORTED` → “mencari drone pengganti”.
- `409 INVALID_STATE` → toast pesan server + refresh data otomatis.

## Asumsi & keputusan yang diambil

1. **`GET /health`** dipanggil sebagai `{VITE_API_URL}/health` (yaitu `/api/health`), mengikuti
   prefiks `/api` semua endpoint pada kontrak.
2. **Layar Figma tanpa endpoint** tidak dibuat-buat datanya: tab **Promo** = placeholder
   voucher Tahap 3; **Akun Saya** = kartu info sesi + ganti akun (profil lengkap Tahap 3).
   Halaman SkyWallet/chat/ATC dsb. tidak diimplementasian karena di luar kontrak.
3. **Panel merchant dibuat desktop-first** sesuai prompt (orientasi ≥1024px); referensi Figma
   admin versi mobile (bagian super admin di luar scope). Notifikasi pesanan baru: beep
   WebAudio (bisa dimatikan) + sorotan baris “BARU” 60 detik.
4. **Monitor pesanan berjalan** di panel merchant menampilkan info drone dari respons `accept`
   pada sesi itu (kontrak Tahap 2 tidak menyediakan endpoint detail transaksi merchant).
5. **Font** mengikuti Figma: Plus Jakarta Sans (heading) + Inter (body), dimuat dari Google
   Fonts.
6. **Marker peta** memakai `divIcon` SVG kustom (drone, merchant, rumah, pin) — tanpa aset
   gambar; marker drone diberi transisi CSS agar pergerakan antar poll terlihat mulus.
7. **Menambah menu dari merchant berbeda** akan meminta konfirmasi untuk mengganti isi
   keranjang (keranjang Tahap 2 milik satu merchant).
8. Timestamp API (UTC) ditampilkan dalam waktu `Asia/Jakarta` (WIB).

---

FoodDrone — proyek mata kuliah Universitas Nusa Putra, Sukabumi. Demo Tahap 2.
