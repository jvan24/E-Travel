const express = require('express');
const db = require('../config/db');
const { ApiError, bungkus, angka, teks, tanggal, waktu, transaksi } = require('../lib/util');
const { lepasPesanan, sapuKedaluwarsa } = require('../lib/pesanan');
const { apiAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(apiAdmin);

const ID = (v, nama = 'ID') => angka(v, { min: 1, max: 4294967295, nama });
const kodeBandara = (v, nama) => {
  if (typeof v !== 'string' || !/^[A-Za-z]{3}$/.test(v)) throw new ApiError(400, `${nama} harus kode bandara 3 huruf`);
  return v.toUpperCase();
};

// ---------------------------------------------------------------- ringkasan
router.get('/stats', bungkus(async (req, res) => {
  await sapuKedaluwarsa();
  const hari = req.query.hari === '30' ? 30 : 7;
  const [[s]] = await db.query(`
    SELECT
      (SELECT COUNT(*) FROM bookings WHERE status IN ('pending','paid')) AS pesanan_aktif,
      (SELECT COUNT(*) FROM bookings WHERE status = 'pending') AS pesanan_pending,
      CAST((SELECT COALESCE(SUM(b.total),0) FROM bookings b JOIN payments p ON p.booking_id = b.id
        WHERE b.status = 'paid' AND DATE_FORMAT(p.dibayar_pada,'%Y-%m') = DATE_FORMAT(NOW(),'%Y-%m')) AS UNSIGNED) AS pendapatan_bulan_ini,
      CAST((SELECT COALESCE(SUM(terpakai),0) FROM vouchers) AS UNSIGNED) AS voucher_terpakai,
      CAST((SELECT COALESCE(SUM(diskon),0) FROM bookings WHERE status = 'paid') AS UNSIGNED) AS diskon_total,
      (SELECT COUNT(*) FROM hotels) AS hotel_total,
      CAST((SELECT COALESCE(SUM(stok),0) FROM rooms) AS UNSIGNED) AS kamar_tersedia,
      (SELECT COUNT(*) FROM flights WHERE berangkat > NOW()) AS penerbangan_aktif,
      (SELECT COUNT(*) FROM users WHERE role = 'user') AS pengguna`);
  const [seri] = await db.query(`
    SELECT d.tgl, CAST(COALESCE(SUM(x.total), 0) AS UNSIGNED) AS total
      FROM (SELECT DATE_SUB(CURDATE(), INTERVAL n DAY) AS tgl
              FROM (SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5
                    UNION SELECT 6 UNION SELECT 7 UNION SELECT 8 UNION SELECT 9 UNION SELECT 10 UNION SELECT 11
                    UNION SELECT 12 UNION SELECT 13 UNION SELECT 14 UNION SELECT 15 UNION SELECT 16 UNION SELECT 17
                    UNION SELECT 18 UNION SELECT 19 UNION SELECT 20 UNION SELECT 21 UNION SELECT 22 UNION SELECT 23
                    UNION SELECT 24 UNION SELECT 25 UNION SELECT 26 UNION SELECT 27 UNION SELECT 28 UNION SELECT 29) a
             WHERE n < ?) d
      LEFT JOIN (SELECT b.total, DATE(p.dibayar_pada) AS tgl FROM bookings b
                   JOIN payments p ON p.booking_id = b.id WHERE b.status = 'paid') x ON x.tgl = d.tgl
     GROUP BY d.tgl ORDER BY d.tgl`, [hari]);
  const [aktivitas] = await db.query(
    `SELECT n.pesan, n.created_at FROM notifications n ORDER BY n.id DESC LIMIT 6`);
  res.json({ ...s, seri, aktivitas });
}));

// ------------------------------------------------------------- penerbangan
const SELECT_FLIGHT = `
  SELECT f.id, f.kode_flight, f.maskapai, f.asal, f.tujuan, f.berangkat, f.tiba, f.harga,
         a1.kota AS asal_kota, a2.kota AS tujuan_kota,
         (SELECT COUNT(*) FROM seats s WHERE s.flight_id = f.id) AS kursi_total,
         (SELECT COUNT(*) FROM seats s WHERE s.flight_id = f.id AND s.status = 'taken') AS kursi_terisi,
         IF(f.berangkat > NOW(), 'Terjadwal', 'Sudah berangkat') AS status
    FROM flights f JOIN airports a1 ON a1.kode = f.asal JOIN airports a2 ON a2.kode = f.tujuan`;

async function bacaFlight(b) {
  const f = {
    kode_flight: teks(b.kode_flight, { min: 2, max: 10, nama: 'Kode penerbangan' }).toUpperCase(),
    maskapai: teks(b.maskapai, { min: 2, max: 50, nama: 'Maskapai' }),
    asal: kodeBandara(b.asal, 'Asal'),
    tujuan: kodeBandara(b.tujuan, 'Tujuan'),
    berangkat: waktu(b.berangkat, 'Waktu berangkat'),
    tiba: waktu(b.tiba, 'Waktu tiba'),
    harga: angka(b.harga, { min: 1, max: 100000000, nama: 'Harga' })
  };
  if (f.asal === f.tujuan) throw new ApiError(400, 'Asal dan tujuan tidak boleh sama');
  if (f.tiba <= f.berangkat) throw new ApiError(400, 'Waktu tiba harus setelah waktu berangkat');
  const [a] = await db.query('SELECT kode FROM airports WHERE kode IN (?)', [[f.asal, f.tujuan]]);
  if (a.length !== 2) throw new ApiError(400, 'Kode bandara tidak terdaftar');
  return f;
}

router.get('/flights', bungkus(async (req, res) => {
  const [rows] = await db.query(`${SELECT_FLIGHT} ORDER BY f.berangkat DESC, f.id DESC LIMIT 300`);
  res.json({ flights: rows });
}));

router.post('/flights', bungkus(async (req, res) => {
  const b = req.body || {};
  const f = await bacaFlight(b);
  const baris = b.baris === undefined ? 10 : angka(b.baris, { min: 1, max: 40, nama: 'Jumlah baris kursi' });
  const id = await transaksi(async (conn) => {
    const [r] = await conn.query(
      'INSERT INTO flights (kode_flight, maskapai, asal, tujuan, berangkat, tiba, harga) VALUES (?,?,?,?,?,?,?)',
      [f.kode_flight, f.maskapai, f.asal, f.tujuan, f.berangkat, f.tiba, f.harga]);
    const nilai = [];
    for (let i = 1; i <= baris; i++) for (const k of 'ABCDEF') nilai.push([r.insertId, `${i}${k}`]);
    await conn.query('INSERT INTO seats (flight_id, kode_kursi) VALUES ?', [nilai]);
    return r.insertId;
  });
  res.status(201).json({ message: 'Penerbangan ditambahkan', id });
}));

router.put('/flights/:id', bungkus(async (req, res) => {
  const id = ID(req.params.id);
  const f = await bacaFlight(req.body || {});
  const [r] = await db.query(
    `UPDATE flights SET kode_flight=?, maskapai=?, asal=?, tujuan=?, berangkat=?, tiba=?, harga=? WHERE id=?`,
    [f.kode_flight, f.maskapai, f.asal, f.tujuan, f.berangkat, f.tiba, f.harga, id]);
  if (!r.affectedRows) {
    const [[ada]] = await db.query('SELECT id FROM flights WHERE id = ?', [id]);
    if (!ada) throw new ApiError(404, 'Penerbangan tidak ditemukan');
  }
  res.json({ message: 'Penerbangan diperbarui' });
}));

router.delete('/flights/:id', bungkus(async (req, res) => {
  const id = ID(req.params.id);
  const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM bookings WHERE tipe = 'flight' AND item_id = ?", [id]);
  if (n > 0) throw new ApiError(409, 'Penerbangan sudah punya pesanan, tidak bisa dihapus');
  await db.query("DELETE FROM saved_items WHERE tipe = 'flight' AND item_id = ?", [id]);
  const [r] = await db.query('DELETE FROM flights WHERE id = ?', [id]);
  if (!r.affectedRows) throw new ApiError(404, 'Penerbangan tidak ditemukan');
  res.json({ message: 'Penerbangan dihapus' });
}));

// -------------------------------------------------------------------- hotel
function bacaHotel(b) {
  return {
    nama: teks(b.nama, { min: 2, max: 100, nama: 'Nama hotel' }),
    kota: teks(b.kota, { min: 2, max: 60, nama: 'Kota' }),
    alamat: b.alamat ? teks(b.alamat, { max: 200, nama: 'Alamat' }) : null,
    bintang: angka(b.bintang, { min: 1, max: 5, nama: 'Bintang' }),
    deskripsi: b.deskripsi ? teks(b.deskripsi, { max: 2000, nama: 'Deskripsi' }) : null
  };
}
function bacaKamar(b) {
  return {
    tipe: teks(b.tipe, { min: 2, max: 50, nama: 'Tipe kamar' }),
    kapasitas: angka(b.kapasitas, { min: 1, max: 20, nama: 'Kapasitas' }),
    harga: angka(b.harga, { min: 1, max: 100000000, nama: 'Harga kamar' }),
    stok: angka(b.stok, { min: 0, max: 1000, nama: 'Stok kamar' })
  };
}
const segarkanHarga = (conn, hotelId) => conn.query(
  'UPDATE hotels SET harga_mulai = COALESCE((SELECT MIN(harga) FROM rooms WHERE hotel_id = ?), harga_mulai) WHERE id = ?',
  [hotelId, hotelId]);

router.get('/hotels', bungkus(async (req, res) => {
  const [hotels] = await db.query(
    `SELECT h.id, h.nama, h.kota, h.alamat, h.bintang, h.deskripsi,
            COALESCE(MIN(r.harga), h.harga_mulai) AS harga_mulai, CAST(COALESCE(SUM(r.stok), 0) AS UNSIGNED) AS kamar_tersedia
       FROM hotels h LEFT JOIN rooms r ON r.hotel_id = h.id GROUP BY h.id ORDER BY h.id DESC`);
  const [rooms] = await db.query('SELECT id, hotel_id, tipe, kapasitas, harga, stok FROM rooms ORDER BY harga');
  res.json({ hotels: hotels.map((h) => ({ ...h, rooms: rooms.filter((r) => r.hotel_id === h.id) })) });
}));

router.post('/hotels', bungkus(async (req, res) => {
  const b = req.body || {};
  const h = bacaHotel(b);
  const kamar = b.kamar ? [bacaKamar(b.kamar)] : [];
  const harga = kamar.length ? kamar[0].harga : angka(b.harga_mulai, { min: 1, max: 100000000, nama: 'Harga mulai' });
  const id = await transaksi(async (conn) => {
    const [r] = await conn.query(
      'INSERT INTO hotels (nama, kota, alamat, bintang, harga_mulai, deskripsi) VALUES (?,?,?,?,?,?)',
      [h.nama, h.kota, h.alamat, h.bintang, harga, h.deskripsi]);
    for (const k of kamar) {
      await conn.query('INSERT INTO rooms (hotel_id, tipe, kapasitas, harga, stok) VALUES (?,?,?,?,?)',
        [r.insertId, k.tipe, k.kapasitas, k.harga, k.stok]);
    }
    return r.insertId;
  });
  res.status(201).json({ message: 'Hotel ditambahkan', id });
}));

router.put('/hotels/:id', bungkus(async (req, res) => {
  const id = ID(req.params.id);
  const h = bacaHotel(req.body || {});
  const [r] = await db.query(
    'UPDATE hotels SET nama=?, kota=?, alamat=?, bintang=?, deskripsi=? WHERE id=?',
    [h.nama, h.kota, h.alamat, h.bintang, h.deskripsi, id]);
  if (!r.affectedRows) {
    const [[ada]] = await db.query('SELECT id FROM hotels WHERE id = ?', [id]);
    if (!ada) throw new ApiError(404, 'Hotel tidak ditemukan');
  }
  res.json({ message: 'Hotel diperbarui' });
}));

router.delete('/hotels/:id', bungkus(async (req, res) => {
  const id = ID(req.params.id);
  const [[{ n }]] = await db.query(
    `SELECT COUNT(*) AS n FROM bookings b JOIN rooms r ON r.id = b.item_id
      WHERE b.tipe = 'hotel' AND r.hotel_id = ?`, [id]);
  if (n > 0) throw new ApiError(409, 'Hotel sudah punya pesanan, tidak bisa dihapus');
  await db.query("DELETE FROM saved_items WHERE tipe = 'hotel' AND item_id = ?", [id]);
  const [r] = await db.query('DELETE FROM hotels WHERE id = ?', [id]);
  if (!r.affectedRows) throw new ApiError(404, 'Hotel tidak ditemukan');
  res.json({ message: 'Hotel dihapus' });
}));

router.post('/hotels/:id/rooms', bungkus(async (req, res) => {
  const hid = ID(req.params.id);
  const k = bacaKamar(req.body || {});
  const [[h]] = await db.query('SELECT id FROM hotels WHERE id = ?', [hid]);
  if (!h) throw new ApiError(404, 'Hotel tidak ditemukan');
  const id = await transaksi(async (conn) => {
    const [r] = await conn.query('INSERT INTO rooms (hotel_id, tipe, kapasitas, harga, stok) VALUES (?,?,?,?,?)',
      [hid, k.tipe, k.kapasitas, k.harga, k.stok]);
    await segarkanHarga(conn, hid);
    return r.insertId;
  });
  res.status(201).json({ message: 'Kamar ditambahkan', id });
}));

router.put('/rooms/:id', bungkus(async (req, res) => {
  const id = ID(req.params.id);
  const k = bacaKamar(req.body || {});
  await transaksi(async (conn) => {
    const [[r]] = await conn.query('SELECT hotel_id FROM rooms WHERE id = ? FOR UPDATE', [id]);
    if (!r) throw new ApiError(404, 'Kamar tidak ditemukan');
    await conn.query('UPDATE rooms SET tipe=?, kapasitas=?, harga=?, stok=? WHERE id=?',
      [k.tipe, k.kapasitas, k.harga, k.stok, id]);
    await segarkanHarga(conn, r.hotel_id);
  });
  res.json({ message: 'Kamar diperbarui' });
}));

router.delete('/rooms/:id', bungkus(async (req, res) => {
  const id = ID(req.params.id);
  const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM bookings WHERE tipe = 'hotel' AND item_id = ?", [id]);
  if (n > 0) throw new ApiError(409, 'Kamar sudah punya pesanan, tidak bisa dihapus');
  await transaksi(async (conn) => {
    const [[r]] = await conn.query('SELECT hotel_id FROM rooms WHERE id = ? FOR UPDATE', [id]);
    if (!r) throw new ApiError(404, 'Kamar tidak ditemukan');
    await conn.query('DELETE FROM rooms WHERE id = ?', [id]);
    await segarkanHarga(conn, r.hotel_id);
  });
  res.json({ message: 'Kamar dihapus' });
}));

// ------------------------------------------------------------------ voucher
function bacaVoucher(b, denganKode) {
  const v = {
    tipe: ['persen', 'nominal'].includes(b.tipe) ? b.tipe : (() => { throw new ApiError(400, 'Tipe diskon harus persen atau nominal'); })(),
    nilai: angka(b.nilai, { min: 1, max: b.tipe === 'persen' ? 100 : 100000000, nama: 'Nilai diskon' }),
    maks_diskon: b.maks_diskon === undefined || b.maks_diskon === null || b.maks_diskon === ''
      ? null : angka(b.maks_diskon, { min: 1, max: 100000000, nama: 'Maksimal diskon' }),
    min_belanja: b.min_belanja === undefined || b.min_belanja === '' ? 0 : angka(b.min_belanja, { min: 0, max: 100000000, nama: 'Minimal belanja' }),
    berlaku_untuk: ['pesawat', 'hotel', 'semua'].includes(b.berlaku_untuk) ? b.berlaku_untuk : (() => { throw new ApiError(400, 'Berlaku untuk harus pesawat, hotel, atau semua'); })(),
    kuota: angka(b.kuota, { min: 0, max: 1000000, nama: 'Kuota' }),
    berlaku_sampai: tanggal(b.berlaku_sampai, 'Berlaku sampai')
  };
  if (v.tipe === 'nominal') v.maks_diskon = null;
  if (denganKode) {
    v.kode = teks(b.kode, { min: 3, max: 30, nama: 'Kode voucher' }).toUpperCase();
    if (!/^[A-Z0-9_-]+$/.test(v.kode)) throw new ApiError(400, 'Kode voucher hanya boleh huruf, angka, - dan _');
  }
  return v;
}

router.get('/vouchers', bungkus(async (req, res) => {
  const [rows] = await db.query(
    `SELECT kode, tipe, nilai, maks_diskon, min_belanja, berlaku_untuk, kuota, terpakai, berlaku_sampai,
            IF(berlaku_sampai < CURDATE(), 'Kedaluwarsa', IF(terpakai >= kuota, 'Habis', 'Aktif')) AS status
       FROM vouchers ORDER BY berlaku_sampai DESC, kode`);
  res.json({ vouchers: rows });
}));

router.post('/vouchers', bungkus(async (req, res) => {
  const v = bacaVoucher(req.body || {}, true);
  try {
    await db.query(
      `INSERT INTO vouchers (kode, tipe, nilai, maks_diskon, min_belanja, berlaku_untuk, kuota, berlaku_sampai)
       VALUES (?,?,?,?,?,?,?,?)`,
      [v.kode, v.tipe, v.nilai, v.maks_diskon, v.min_belanja, v.berlaku_untuk, v.kuota, v.berlaku_sampai]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'Kode voucher sudah ada');
    throw err;
  }
  res.status(201).json({ message: 'Voucher dibuat', kode: v.kode });
}));

router.put('/vouchers/:kode', bungkus(async (req, res) => {
  const kode = String(req.params.kode).toUpperCase();
  const v = bacaVoucher(req.body || {}, false);
  const [[lama]] = await db.query('SELECT terpakai FROM vouchers WHERE kode = ?', [kode]);
  if (!lama) throw new ApiError(404, 'Voucher tidak ditemukan');
  if (v.kuota < lama.terpakai) throw new ApiError(409, `Kuota tidak boleh di bawah jumlah terpakai (${lama.terpakai})`);
  await db.query(
    `UPDATE vouchers SET tipe=?, nilai=?, maks_diskon=?, min_belanja=?, berlaku_untuk=?, kuota=?, berlaku_sampai=? WHERE kode=?`,
    [v.tipe, v.nilai, v.maks_diskon, v.min_belanja, v.berlaku_untuk, v.kuota, v.berlaku_sampai, kode]);
  res.json({ message: 'Voucher diperbarui' });
}));

router.delete('/vouchers/:kode', bungkus(async (req, res) => {
  const kode = String(req.params.kode).toUpperCase();
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM bookings WHERE voucher_kode = ?', [kode]);
  if (n > 0) throw new ApiError(409, 'Voucher sudah dipakai pada pesanan, tidak bisa dihapus. Ubah tanggal berlakunya saja.');
  const [r] = await db.query('DELETE FROM vouchers WHERE kode = ?', [kode]);
  if (!r.affectedRows) throw new ApiError(404, 'Voucher tidak ditemukan');
  res.json({ message: 'Voucher dihapus' });
}));

// ------------------------------------------------------------------ pesanan
router.get('/bookings', bungkus(async (req, res) => {
  await sapuKedaluwarsa();
  const where = [];
  const par = [];
  if (req.query.status) {
    if (!['pending', 'paid', 'expired', 'cancelled'].includes(req.query.status)) throw new ApiError(400, 'Status tidak valid');
    where.push('b.status = ?'); par.push(req.query.status);
  }
  if (req.query.q) {
    const k = `%${teks(String(req.query.q), { max: 60, nama: 'Kata kunci' })}%`;
    where.push('(b.kode_booking LIKE ? OR u.nama LIKE ? OR u.email LIKE ?)'); par.push(k, k, k);
  }
  const [rows] = await db.query(
    `SELECT b.kode_booking, b.tipe, b.jumlah, b.total, b.diskon, b.voucher_kode, b.status, b.created_at,
            u.nama AS user_nama, u.email AS user_email, p.metode, p.dibayar_pada,
            f.kode_flight, h.nama AS hotel_nama, r.tipe AS kamar_tipe
       FROM bookings b JOIN users u ON u.id = b.user_id LEFT JOIN payments p ON p.booking_id = b.id
       LEFT JOIN flights f ON b.tipe = 'flight' AND f.id = b.item_id
       LEFT JOIN rooms r ON b.tipe = 'hotel' AND r.id = b.item_id
       LEFT JOIN hotels h ON h.id = r.hotel_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY b.created_at DESC, b.id DESC LIMIT 300`, par);
  res.json({ bookings: rows });
}));

router.post('/bookings/:kode/cancel', bungkus(async (req, res) => {
  const kode = String(req.params.kode).toUpperCase();
  const ok = await transaksi(async (conn) => {
    const [[b]] = await conn.query('SELECT id, status FROM bookings WHERE kode_booking = ?', [kode]);
    if (!b) throw new ApiError(404, 'Pesanan tidak ditemukan');
    if (b.status !== 'pending') return false;
    return lepasPesanan(conn, b.id, 'cancelled');
  });
  if (!ok) throw new ApiError(409, 'Hanya pesanan yang belum dibayar yang bisa dibatalkan');
  res.json({ message: 'Pesanan dibatalkan' });
}));

module.exports = router;
