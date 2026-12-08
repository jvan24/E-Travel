# E-Travel

Website e-travel untuk **mencari, memilih, dan memesan** tiket pesawat dan hotel secara online, dengan konsep seperti Traveloka. Proyek tugas kelompok yang dikembangkan dengan model SDLC **Waterfall**.

> **Status:** aplikasi sudah berjalan dari ujung ke ujung: daftar/login, cari pesawat dan hotel, pilih kursi, voucher, pemesanan, pembayaran simulasi dengan batas 15 menit, e-tiket, riwayat, simpanan, notifikasi, dan panel admin.

## Fitur

| Fitur | Pesawat | Hotel |
|-------|:-------:|:-----:|
| Cari dan urutkan hasil (harga, waktu, bintang) | Ya | Ya |
| Voucher diskon (persen/nominal, kuota, masa berlaku) | Ya | Ya |
| Pilih kursi | Ya | - |
| Simpan penerbangan / hotel favorit | Ya | Ya |
| Pembayaran simulasi (batas 15 menit) + notifikasi status | Ya | Ya |
| E-tiket (bisa dicetak) dan riwayat pesanan | Ya | Ya |
| Panel admin (kelola data, voucher, pesanan, statistik) | Ya | Ya |

Semua halaman user memerlukan login. Pembayaran hanya simulasi (tidak terhubung ke payment gateway).

## Teknologi

| Lapisan | Teknologi |
|---------|-----------|
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express |
| Database | MySQL 8 |
| Keamanan | bcrypt (hash password), express-session (cookie httpOnly) |

## Struktur Folder

```
E-Travel/
├── Admin/
│   ├── Admindashboard.html   # panel admin (statistik, penerbangan, hotel, voucher, pesanan)
│   ├── admin-app.js          # logika panel admin
│   └── admin.js              # konfigurasi Tailwind
├── User/
│   ├── Userdashboard.html    # beranda: cari pesawat/hotel, voucher
│   ├── Transaksi.html        # checkout, pembayaran, e-tiket
│   ├── Riwayat.html          # riwayat pesanan
│   ├── Tersimpan.html        # penerbangan/hotel tersimpan
│   ├── app.js                # fungsi bersama (API, format, modal, notifikasi)
│   ├── home.js, transaksi.js, riwayat.js, tersimpan.js
│   ├── config.js
│   └── tran.js
├── backend/
│   ├── config/db.js        # koneksi MySQL
│   ├── lib/                # util validasi/transaksi, logika pesanan & voucher
│   ├── middleware/auth.js  # penjaga halaman dan API (login / admin)
│   ├── routes/             # auth, katalog, bookings, saved, notifications, admin
│   ├── server.js
│   └── .env.example        # contoh konfigurasi
├── database/
│   ├── schema.sql      # struktur database (12 tabel)
│   └── seed.sql        # data dummy untuk demo
├── formlogin.html      # halaman login user
├── loginadmin.html     # halaman login admin
├── register.html       # halaman daftar akun
├── auth.js             # tombol Keluar + cek sesi di dashboard
├── login.js
├── script.js
└── README.md
```

## Prasyarat

- [MySQL](https://dev.mysql.com/downloads/mysql/) 8.0.16 atau lebih baru
- Klien SQL, misalnya DBeaver atau MySQL Workbench (opsional jika memakai CLI)
- Browser modern (untuk membuka frontend)

## Menjalankan Database

Jalankan **schema.sql lebih dulu**, lalu seed.sql.

**Lewat DBeaver / Workbench:** buka masing-masing file di editor SQL, pastikan koneksi MySQL aktif, lalu jalankan seluruh script (DBeaver: `Alt+X`).

**Lewat terminal:**
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p travel_db < database/seed.sql
```

> **Perhatian:** `schema.sql` diawali `DROP DATABASE IF EXISTS travel_db`, sehingga menjalankannya akan **menghapus seluruh data lama**. Aman untuk development, tetapi jangan dijalankan ulang jika ada data yang ingin dipertahankan.

## Menjalankan Backend

Jalankan database dulu (bagian di atas), lalu:

```bash
cd backend
cp .env.example .env     # Windows: copy .env.example .env
# isi DB_PASSWORD dan SESSION_SECRET di file .env
npm install
npm start
```

Buka **http://localhost:3000**. Server berhenti dengan pesan jelas jika `.env` belum lengkap, dan menampilkan peringatan jika MySQL belum bisa dihubungi.

Agar bisa diakses dari HP/laptop teman di Wi-Fi yang sama, buka `http://IP-LAPTOP:3000` (cek IP dengan `ipconfig`) dan izinkan port 3000 di firewall.

| Endpoint | Fungsi | Akses |
|----------|--------|-------|
| `POST /api/auth/register`, `/login`, `/logout`; `GET /api/auth/me` | Akun dan sesi | Publik / login |
| `GET /api/airports` | Daftar bandara | Publik |
| `GET /api/flights?asal&tujuan&tanggal&penumpang&urut` | Cari penerbangan | Publik |
| `GET /api/flights/:id`, `/api/flights/:id/seats` | Detail dan peta kursi | Publik |
| `GET /api/hotels?q&urut`, `/api/hotels/kota`, `/api/hotels/:id` | Cari hotel dan kamar | Publik |
| `GET /api/vouchers/aktif` | Voucher yang masih berlaku | Publik |
| `POST /api/vouchers/check` | Hitung diskon voucher | Login |
| `GET/POST /api/bookings`, `GET /api/bookings/:kode` | Daftar, buat, dan lihat pesanan | Login |
| `POST /api/bookings/:kode/pay`, `/cancel` | Bayar (simulasi) dan batalkan | Login |
| `GET/POST /api/saved`, `DELETE /api/saved/:tipe/:id` | Simpanan | Login |
| `GET /api/notifications`, `POST .../read`, `.../read-all` | Notifikasi | Login |
| `/api/admin/*` | Statistik, CRUD penerbangan/hotel/kamar/voucher, daftar dan pembatalan pesanan | Admin |

Aturan bisnis: pesanan belum dibayar otomatis kedaluwarsa setelah 15 menit (kursi, stok kamar, dan kuota voucher dikembalikan); maksimal 5 pesanan belum dibayar per user; kursi, stok, dan kuota voucher dikunci di dalam transaksi database sehingga tidak bisa terjual ganda.

Folder `/User` hanya bisa dibuka setelah login, dan `/Admin` hanya untuk admin. Login dibatasi 5 kali gagal per 15 menit per email dan alamat IP.

## Akun Demo

| Peran | Email | Password |
|-------|-------|----------|
| Admin | admin@travel.test | admin123 |
| User | user@travel.test | user123 |

Akun ini hanya untuk pengujian. Password tersimpan sebagai hash bcrypt di database.

### Data Uji Lainnya

| Data | Kegunaan |
|------|----------|
| Voucher `HEMAT50`, `HOTEL20`, `NEWUSER` | Voucher aktif |
| Voucher `EXPIRED1` | Uji voucher kedaluwarsa |
| Voucher `HABIS01` | Uji kuota habis |
| Kursi 1A, 1B, 2C, 3D, 5A, 5B, 7F (semua penerbangan) | Uji kursi yang sudah terisi |

Tanggal penerbangan dibuat relatif terhadap hari ini, sehingga selalu ada jadwal di masa depan.

## Desain Database

Database `travel_db` terdiri dari 12 tabel:

| Tabel | Fungsi |
|-------|--------|
| `users` | Akun user dan admin (kolom `role`) |
| `airports` | Daftar bandara |
| `flights` | Jadwal penerbangan |
| `seats` | Kursi per penerbangan |
| `hotels` | Data hotel |
| `rooms` | Tipe kamar per hotel |
| `vouchers` | Kode promo |
| `bookings` | Pesanan pesawat dan hotel |
| `passengers` | Penumpang / tamu per pesanan |
| `payments` | Pembayaran dan batas waktunya |
| `saved_items` | Penerbangan / hotel yang disimpan |
| `notifications` | Notifikasi status pembayaran |

Catatan: `bookings.item_id` menunjuk ke `flights.id` atau `rooms.id` sesuai kolom `tipe`, sehingga validasinya dilakukan di kode backend.

## Alur Utama

```
Beranda -> Cari (asal, tujuan, tanggal, penumpang) -> Pilih hasil
-> Login (jika belum) -> Isi data (+ pilih kursi untuk pesawat)
-> Voucher (opsional) -> Pembayaran (batas 15 menit)
-> E-ticket + notifikasi   |   Expired -> dibatalkan + notifikasi
```

Setelah login, sistem memeriksa `role`: user diarahkan ke beranda, admin ke dashboard admin.

## Status Pengerjaan

- [x] Perencanaan dan analisis kebutuhan (SDLC)
- [x] Desain: sitemap, flowchart, ERD
- [x] Database: `schema.sql` dan `seed.sql`
- [x] Frontend: halaman login, dashboard user dan admin, halaman transaksi
- [x] Backend autentikasi: daftar, login, logout, proteksi halaman
- [x] Fase 1: cari penerbangan, voucher, pembayaran simulasi, e-tiket
- [x] Fase 2: pilih kursi, simpan penerbangan, notifikasi pembayaran
- [x] Fase 3: modul hotel dan panel admin
- [ ] Pengujian dan dokumentasi akhir

## Catatan Penting

- Tanggal penerbangan di `seed.sql` dibuat relatif terhadap hari seed dijalankan (2 sampai 9 hari ke depan). Setelah lewat, jadwal tampil kosong: jalankan ulang `schema.sql` dan `seed.sql`, atau tambah jadwal lewat panel admin.
- Panel admin dirancang untuk layar desktop. Halaman user sudah menyesuaikan layar ponsel.
- Setelah mengubah file di folder `User/` atau `Admin/`, cukup muat ulang browser. Setelah mengubah kode di `backend/`, jalankan ulang `npm start`.

## Catatan Pengembangan

- Perubahan struktur tabel dilakukan lewat `database/schema.sql`, jangan hanya diubah langsung di klien SQL, agar database semua anggota tetap sama.
- Setelah `git pull`, jalankan ulang `schema.sql` dan `seed.sql` bila ada perubahan di folder `database/`.
- Satu fitur dikerjakan di satu branch, lalu digabung lewat Pull Request.
