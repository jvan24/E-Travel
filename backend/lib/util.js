const db = require('../config/db');

// Error yang pesannya aman ditampilkan ke pengguna
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

// Bungkus handler async supaya error masuk ke penanganan error di server.js
const bungkus = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');

function angka(v, { min, max, nama }) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) {
    throw new ApiError(400, `${nama} harus berupa angka bulat ${min} sampai ${max}`);
  }
  return n;
}

function teks(v, { min = 1, max, nama }) {
  if (typeof v !== 'string') throw new ApiError(400, `${nama} wajib diisi`);
  const t = v.trim().replace(/\s+/g, ' ');
  if (t.length < min || t.length > max) {
    throw new ApiError(400, `${nama} harus ${min}-${max} karakter`);
  }
  return t;
}

function tanggal(v, nama) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    throw new ApiError(400, `${nama} harus berformat YYYY-MM-DD`);
  }
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
    throw new ApiError(400, `${nama} bukan tanggal yang valid`);
  }
  return v;
}

// Terima "2026-12-10T08:30" (input datetime-local) atau "2026-12-10 08:30:00"
function waktu(v, nama) {
  const m = typeof v === 'string' && v.trim().match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) throw new ApiError(400, `${nama} harus berformat YYYY-MM-DD HH:MM`);
  tanggal(m[1], nama);
  const [jam, menit, detik] = [Number(m[2]), Number(m[3]), Number(m[4] || 0)];
  if (jam > 23 || menit > 59 || detik > 59) throw new ApiError(400, `${nama} bukan waktu yang valid`);
  return `${m[1]} ${m[2]}:${m[3]}:${m[4] || '00'}`;
}

// Jalankan fn di dalam transaksi; ulangi bila terjadi deadlock
async function transaksi(fn) {
  for (let percobaan = 1; ; percobaan++) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const hasil = await fn(conn);
      await conn.commit();
      return hasil;
    } catch (err) {
      try { await conn.rollback(); } catch (e) { /* abaikan */ }
      if (err && err.errno === 1213 && percobaan < 3) continue; // deadlock
      throw err;
    } finally {
      conn.release();
    }
  }
}

module.exports = { ApiError, bungkus, rupiah, angka, teks, tanggal, waktu, transaksi };
