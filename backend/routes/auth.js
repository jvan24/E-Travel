const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../config/db');

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Pembatas percobaan login: maksimal 5 gagal per 15 menit untuk kombinasi IP + email
const MAKS_GAGAL = 5;
const JENDELA_MS = 15 * 60 * 1000;
const percobaan = new Map(); // kunci -> { jumlah, habis }

// Hash palsu agar waktu respons tetap mirip saat email tidak ditemukan
const HASH_PALSU = bcrypt.hashSync('password-palsu', 10);

function kunciPercobaan(req, email) {
  return `${req.ip}|${email}`;
}

function sisaKunci(kunci) {
  const data = percobaan.get(kunci);
  if (!data) return 0;
  if (Date.now() > data.habis) {
    percobaan.delete(kunci);
    return 0;
  }
  return data.jumlah >= MAKS_GAGAL ? data.habis - Date.now() : 0;
}

function catatGagal(kunci) {
  const sekarang = Date.now();
  const data = percobaan.get(kunci);
  if (!data || sekarang > data.habis) {
    percobaan.set(kunci, { jumlah: 1, habis: sekarang + JENDELA_MS });
  } else {
    data.jumlah += 1;
  }
}

setInterval(() => {
  const sekarang = Date.now();
  for (const [kunci, data] of percobaan) {
    if (sekarang > data.habis) percobaan.delete(kunci);
  }
}, JENDELA_MS).unref();

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { nama, email, password } = req.body || {};

  if (typeof nama !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ message: 'Nama, email, dan password wajib diisi' });
  }

  const namaBersih = nama.trim();
  const emailBersih = email.trim().toLowerCase();

  if (namaBersih.length < 2 || namaBersih.length > 100) {
    return res.status(400).json({ message: 'Nama harus 2-100 karakter' });
  }
  if (emailBersih.length > 100 || !EMAIL_REGEX.test(emailBersih)) {
    return res.status(400).json({ message: 'Format email tidak valid' });
  }
  if (password.length < 8) {
    return res.status(400).json({ message: 'Password minimal 8 karakter' });
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ message: 'Password terlalu panjang (maksimal 72 byte)' });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    // role selalu 'user'; isian role dari browser diabaikan
    await db.query(
      'INSERT INTO users (nama, email, password, role) VALUES (?, ?, ?, ?)',
      [namaBersih, emailBersih, hash, 'user']
    );
    res.status(201).json({ message: 'Pendaftaran berhasil' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Email sudah terdaftar' });
    }
    console.error(err);
    res.status(500).json({ message: 'Terjadi kesalahan pada server' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ message: 'Email dan password wajib diisi' });
  }

  const emailBersih = email.trim().toLowerCase();
  const kunci = kunciPercobaan(req, emailBersih);

  const sisa = sisaKunci(kunci);
  if (sisa > 0) {
    const menit = Math.ceil(sisa / 60000);
    return res.status(429).json({ message: `Terlalu banyak percobaan gagal. Coba lagi dalam ${menit} menit.` });
  }

  try {
    const [rows] = await db.query(
      'SELECT id, nama, email, password, role FROM users WHERE email = ?',
      [emailBersih]
    );
    const user = rows[0];

    const isMatch = await bcrypt.compare(password, user ? user.password : HASH_PALSU);
    if (!user || !isMatch) {
      catatGagal(kunci);
      // Pesan dibuat sama agar tidak bisa dipakai menebak email yang terdaftar
      return res.status(401).json({ message: 'Email atau password salah' });
    }

    percobaan.delete(kunci);

    // Buat sesi baru setiap login (mencegah session fixation)
    req.session.regenerate((err) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: 'Terjadi kesalahan pada server' });
      }
      req.session.user = {
        id: user.id,
        nama: user.nama,
        email: user.email,
        role: user.role
      };
      req.session.save((errSimpan) => {
        if (errSimpan) {
          console.error(errSimpan);
          return res.status(500).json({ message: 'Terjadi kesalahan pada server' });
        }
        res.json({
          message: 'Login berhasil',
          role: user.role
        });
      });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Terjadi kesalahan pada server' });
  }
});

// GET /api/auth/me : data user yang sedang login
router.get('/me', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!req.session.user) {
    return res.status(401).json({ message: 'Belum login' });
  }
  res.json({ user: req.session.user });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) console.error(err);
    res.clearCookie('connect.sid');
    res.json({ message: 'Logout berhasil' });
  });
});

module.exports = router;
