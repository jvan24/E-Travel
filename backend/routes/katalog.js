// Data publik: bandara, penerbangan, hotel, voucher aktif
const express = require('express');
const db = require('../config/db');
const { ApiError, bungkus, angka, teks, tanggal } = require('../lib/util');
const { hitungVoucher, sapuKedaluwarsa } = require('../lib/pesanan');
const { apiLogin } = require('../middleware/auth');

const router = express.Router();

const kodeBandara = (v, nama) => {
  if (typeof v !== 'string' || !/^[A-Za-z]{3}$/.test(v)) throw new ApiError(400, `${nama} harus kode bandara 3 huruf`);
  return v.toUpperCase();
};

router.get('/airports', bungkus(async (req, res) => {
  const [rows] = await db.query('SELECT kode, nama, kota FROM airports ORDER BY kota');
  res.json({ airports: rows });
}));

const SELECT_FLIGHT = `
  SELECT f.id, f.kode_flight, f.maskapai, f.asal, f.tujuan, f.berangkat, f.tiba, f.harga,
         a1.kota AS asal_kota, a1.nama AS asal_nama, a2.kota AS tujuan_kota, a2.nama AS tujuan_nama,
         (SELECT COUNT(*) FROM seats s WHERE s.flight_id = f.id AND s.status = 'available') AS kursi_tersedia,
         TIMESTAMPDIFF(MINUTE, f.berangkat, f.tiba) AS durasi_menit
    FROM flights f
    JOIN airports a1 ON a1.kode = f.asal
    JOIN airports a2 ON a2.kode = f.tujuan`;

router.get('/flights', bungkus(async (req, res) => {
  await sapuKedaluwarsa();
  const q = req.query;
  const where = ['f.berangkat > NOW()'];
  const par = [];
  if (q.asal) { where.push('f.asal = ?'); par.push(kodeBandara(q.asal, 'Asal')); }
  if (q.tujuan) { where.push('f.tujuan = ?'); par.push(kodeBandara(q.tujuan, 'Tujuan')); }
  if (q.asal && q.tujuan && String(q.asal).toUpperCase() === String(q.tujuan).toUpperCase()) {
    throw new ApiError(400, 'Asal dan tujuan tidak boleh sama');
  }
  if (q.tanggal) { where.push('DATE(f.berangkat) = ?'); par.push(tanggal(q.tanggal, 'Tanggal')); }
  if (q.maskapai) { where.push('f.maskapai = ?'); par.push(teks(String(q.maskapai), { max: 50, nama: 'Maskapai' })); }
  if (q.maks_harga) { where.push('f.harga <= ?'); par.push(angka(q.maks_harga, { min: 0, max: 100000000, nama: 'Harga maksimum' })); }
  const penumpang = q.penumpang ? angka(q.penumpang, { min: 1, max: 9, nama: 'Penumpang' }) : 1;
  const urut = { harga: 'f.harga ASC', berangkat: 'f.berangkat ASC' }[q.urut] || 'f.berangkat ASC';
  const [rows] = await db.query(
    `${SELECT_FLIGHT} WHERE ${where.join(' AND ')}
      HAVING kursi_tersedia >= ? ORDER BY ${urut}, f.id LIMIT 100`,
    [...par, penumpang]
  );
  res.json({ flights: rows });
}));

router.get('/flights/:id', bungkus(async (req, res) => {
  const id = angka(req.params.id, { min: 1, max: 4294967295, nama: 'ID penerbangan' });
  const [[f]] = await db.query(`${SELECT_FLIGHT} WHERE f.id = ?`, [id]);
  if (!f) throw new ApiError(404, 'Penerbangan tidak ditemukan');
  res.json({ flight: f });
}));

router.get('/flights/:id/seats', bungkus(async (req, res) => {
  await sapuKedaluwarsa();
  const id = angka(req.params.id, { min: 1, max: 4294967295, nama: 'ID penerbangan' });
  const [[f]] = await db.query('SELECT id FROM flights WHERE id = ?', [id]);
  if (!f) throw new ApiError(404, 'Penerbangan tidak ditemukan');
  const [rows] = await db.query(
    `SELECT kode_kursi, status FROM seats WHERE flight_id = ?
      ORDER BY CAST(kode_kursi AS UNSIGNED), kode_kursi`, [id]);
  res.json({ seats: rows });
}));

const SELECT_HOTEL = `
  SELECT h.id, h.nama, h.kota, h.alamat, h.bintang, h.deskripsi,
         COALESCE(MIN(r.harga), h.harga_mulai) AS harga_mulai,
         CAST(COALESCE(SUM(r.stok), 0) AS UNSIGNED) AS kamar_tersedia
    FROM hotels h LEFT JOIN rooms r ON r.hotel_id = h.id`;

router.get('/hotels/kota', bungkus(async (req, res) => {
  const [rows] = await db.query('SELECT DISTINCT kota FROM hotels ORDER BY kota');
  res.json({ kota: rows.map((r) => r.kota) });
}));

router.get('/hotels', bungkus(async (req, res) => {
  const q = req.query;
  const where = [];
  const par = [];
  if (q.q) {
    const kata = `%${teks(String(q.q), { max: 60, nama: 'Kata kunci' })}%`;
    where.push('(h.nama LIKE ? OR h.kota LIKE ?)');
    par.push(kata, kata);
  }
  if (q.bintang_min) { where.push('h.bintang >= ?'); par.push(angka(q.bintang_min, { min: 1, max: 5, nama: 'Bintang' })); }
  const having = [];
  const hpar = [];
  if (q.maks_harga) { having.push('harga_mulai <= ?'); hpar.push(angka(q.maks_harga, { min: 0, max: 100000000, nama: 'Harga maksimum' })); }
  const urut = { harga: 'harga_mulai ASC', bintang: 'h.bintang DESC, harga_mulai ASC' }[q.urut] || 'h.nama ASC';
  const batas = q.batas ? angka(q.batas, { min: 1, max: 100, nama: 'Batas' }) : 100;
  const [rows] = await db.query(
    `${SELECT_HOTEL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      GROUP BY h.id ${having.length ? 'HAVING ' + having.join(' AND ') : ''}
      ORDER BY ${urut}, h.id LIMIT ?`,
    [...par, ...hpar, batas]
  );
  res.json({ hotels: rows });
}));

router.get('/hotels/:id', bungkus(async (req, res) => {
  const id = angka(req.params.id, { min: 1, max: 4294967295, nama: 'ID hotel' });
  const [[h]] = await db.query(`${SELECT_HOTEL} WHERE h.id = ? GROUP BY h.id`, [id]);
  if (!h) throw new ApiError(404, 'Hotel tidak ditemukan');
  const [rooms] = await db.query(
    'SELECT id, tipe, kapasitas, harga, stok FROM rooms WHERE hotel_id = ? ORDER BY harga', [id]);
  res.json({ hotel: h, rooms });
}));

// Voucher yang masih berlaku (untuk ditampilkan sebagai promo)
router.get('/vouchers/aktif', bungkus(async (req, res) => {
  const [rows] = await db.query(
    `SELECT kode, tipe, nilai, maks_diskon, min_belanja, berlaku_untuk, berlaku_sampai,
            (kuota - terpakai) AS sisa_kuota
       FROM vouchers WHERE berlaku_sampai >= CURDATE() AND terpakai < kuota
      ORDER BY berlaku_sampai`);
  res.json({ vouchers: rows });
}));

// Cek voucher sebelum memesan
router.post('/vouchers/check', apiLogin, bungkus(async (req, res) => {
  const b = req.body || {};
  if (typeof b.kode !== 'string' || !b.kode.trim()) throw new ApiError(400, 'Kode voucher wajib diisi');
  if (!['flight', 'hotel'].includes(b.tipe)) throw new ApiError(400, 'Tipe harus flight atau hotel');
  const subtotal = angka(b.subtotal, { min: 0, max: 4000000000, nama: 'Subtotal' });
  const kode = b.kode.trim().toUpperCase();
  const hasil = await hitungVoucher(db, kode, b.tipe, subtotal);
  res.json({ kode: hasil.kode, diskon: hasil.diskon, total: subtotal - hasil.diskon });
}));

module.exports = router;
