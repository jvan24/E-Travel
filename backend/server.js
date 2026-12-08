const path = require('path');
// .env dibaca dari folder backend/, di mana pun server dijalankan
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const express = require('express');
const session = require('express-session');

// Hentikan server dengan pesan jelas jika konfigurasi belum lengkap
// (tanpa ini server tampak "berjalan" tetapi semua halaman error 500)
const wajib = ['SESSION_SECRET', 'DB_HOST', 'DB_USER', 'DB_NAME'];
const kosong = wajib.filter((nama) => !process.env[nama]);
if (kosong.length > 0) {
  console.error(`Konfigurasi belum lengkap. Variabel kosong: ${kosong.join(', ')}`);
  console.error('Salin backend/.env.example menjadi backend/.env, lalu isi nilainya.');
  process.exit(1);
}

const db = require('./config/db');
const authRoutes = require('./routes/auth');
const katalogRoutes = require('./routes/katalog');
const bookingRoutes = require('./routes/bookings');
const savedRoutes = require('./routes/saved');
const notifRoutes = require('./routes/notifications');
const adminRoutes = require('./routes/admin');
const { sapuKedaluwarsa } = require('./lib/pesanan');
const { ApiError } = require('./lib/util');
const { requireLogin, requireAdmin } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, '..'); // folder utama proyek (berisi HTML frontend)

app.disable('x-powered-by');
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 2,
    httpOnly: true,
    sameSite: 'lax'
  }
}));

// Halaman publik (hanya file yang memang dibutuhkan browser).
// Folder backend/ dan database/ TIDAK disajikan ke browser.
const filePublik = [
  'formlogin.html',
  'loginadmin.html',
  'register.html',
  'login.js',
  'script.js',
  'auth.js'
];
filePublik.forEach((nama) => {
  app.get(`/${nama}`, (req, res) => res.sendFile(path.join(ROOT, nama)));
});

// Alamat utama diarahkan ke halaman login
app.get('/', (req, res) => res.redirect('/formlogin.html'));

// Halaman yang dilindungi login
app.use('/Admin', requireAdmin, express.static(path.join(ROOT, 'Admin')));
app.use('/User', requireLogin, express.static(path.join(ROOT, 'User')));

// Rute API
app.use('/api/auth', authRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/saved', savedRoutes);
app.use('/api/notifications', notifRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', katalogRoutes);
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Endpoint tidak ditemukan' });
});

// Penanganan error terakhir: jangan bocorkan stack trace ke browser
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Format JSON tidak valid' });
  }
  if (err instanceof ApiError) {
    return res.status(err.status).json({ message: err.message });
  }
  console.error(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).json({
    message: status === 500 ? 'Terjadi kesalahan pada server' : 'Permintaan tidak valid'
  });
});

// Pesanan yang tidak dibayar dalam 15 menit dikedaluwarsakan otomatis (dicek tiap 30 detik)
let galatTerakhir = '';
setInterval(() => {
  sapuKedaluwarsa().then(() => { galatTerakhir = ''; }).catch((err) => {
    const pesan = err.code || err.message;
    if (pesan !== galatTerakhir) console.warn(`Gagal memeriksa pesanan kedaluwarsa: ${pesan}`);
    galatTerakhir = pesan;
  });
}, 30 * 1000).unref();

app.listen(PORT, () => {
  console.log(`Server E-Travel berjalan di http://localhost:${PORT}`);
  db.query('SELECT 1')
    .then(() => console.log('Database terhubung'))
    .catch((err) => {
      console.warn(`PERINGATAN: database tidak bisa dihubungi (${err.code || err.message}).`);
      console.warn('Cek MySQL sudah jalan, schema.sql sudah dieksekusi, dan isi backend/.env benar.');
    });
});
