const crypto = require('crypto');
const express = require('express');
const db = require('../config/db');
const { ApiError, bungkus, angka, teks, tanggal, transaksi } = require('../lib/util');
const {
  BATAS_MENIT, METODE_BAYAR, hitungVoucher, notifikasi, lepasPesanan, sapuKedaluwarsa
} = require('../lib/pesanan');
const { apiLogin } = require('../middleware/auth');

const router = express.Router();
router.use(apiLogin);

const MAKS_PENDING = 5;
const HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const buatKode = () => 'TRV' + Array.from({ length: 7 }, () => HURUF[crypto.randomInt(HURUF.length)]).join('');

// Ringkasan item (penerbangan atau kamar hotel) untuk daftar dan detail pesanan
const SELECT_PESANAN = `
  SELECT b.id, b.kode_booking, b.tipe, b.item_id, b.jumlah, b.check_in, b.check_out, b.voucher_kode,
         b.subtotal, b.diskon, b.total, b.status, b.created_at,
         p.metode, p.status AS status_bayar, p.batas_waktu, p.dibayar_pada,
         GREATEST(TIMESTAMPDIFF(SECOND, NOW(), p.batas_waktu), 0) AS sisa_detik,
         f.kode_flight, f.maskapai, f.asal, f.tujuan, f.berangkat, f.tiba,
         a1.kota AS asal_kota, a2.kota AS tujuan_kota,
         h.nama AS hotel_nama, h.kota AS hotel_kota, h.alamat AS hotel_alamat,
         r.tipe AS kamar_tipe
    FROM bookings b
    LEFT JOIN payments p ON p.booking_id = b.id
    LEFT JOIN flights f ON b.tipe = 'flight' AND f.id = b.item_id
    LEFT JOIN airports a1 ON a1.kode = f.asal
    LEFT JOIN airports a2 ON a2.kode = f.tujuan
    LEFT JOIN rooms r ON b.tipe = 'hotel' AND r.id = b.item_id
    LEFT JOIN hotels h ON h.id = r.hotel_id`;

router.get('/', bungkus(async (req, res) => {
  await sapuKedaluwarsa();
  const [rows] = await db.query(
    `${SELECT_PESANAN} WHERE b.user_id = ? ORDER BY b.created_at DESC, b.id DESC LIMIT 200`,
    [req.session.user.id]);
  res.json({ bookings: rows });
}));

router.get('/:kode', bungkus(async (req, res) => {
  await sapuKedaluwarsa();
  const [[b]] = await db.query(
    `${SELECT_PESANAN} WHERE b.kode_booking = ? AND b.user_id = ?`,
    [String(req.params.kode).toUpperCase(), req.session.user.id]);
  if (!b) throw new ApiError(404, 'Pesanan tidak ditemukan');
  const [penumpang] = await db.query(
    `SELECT p.nama, s.kode_kursi AS kursi FROM passengers p
       LEFT JOIN seats s ON s.id = p.seat_id WHERE p.booking_id = ? ORDER BY p.id`, [b.id]);
  res.json({ booking: b, penumpang });
}));

router.post('/', bungkus(async (req, res) => {
  await sapuKedaluwarsa();
  const body = req.body || {};
  const user = req.session.user;
  if (!['flight', 'hotel'].includes(body.tipe)) throw new ApiError(400, 'Tipe harus flight atau hotel');
  const itemId = angka(body.item_id, { min: 1, max: 4294967295, nama: 'ID item' });
  if (!METODE_BAYAR.includes(body.metode)) throw new ApiError(400, 'Metode pembayaran tidak valid');
  if (!Array.isArray(body.penumpang)) throw new ApiError(400, 'Data penumpang wajib diisi');
  let voucherKode = null;
  if (body.voucher_kode !== undefined && body.voucher_kode !== null && body.voucher_kode !== '') {
    voucherKode = teks(String(body.voucher_kode), { max: 30, nama: 'Kode voucher' }).toUpperCase();
  }

  const daftar = body.penumpang.map((p, i) => {
    if (!p || typeof p !== 'object') throw new ApiError(400, `Data penumpang ${i + 1} tidak valid`);
    return { nama: teks(p.nama, { min: 2, max: 100, nama: `Nama penumpang ${i + 1}` }), kursi: p.kursi };
  });

  let jumlah, checkIn = null, checkOut = null, malam = 1, kursi = [];
  if (body.tipe === 'flight') {
    jumlah = angka(body.jumlah, { min: 1, max: 9, nama: 'Jumlah penumpang' });
    if (daftar.length !== jumlah) throw new ApiError(400, 'Jumlah data penumpang harus sama dengan jumlah penumpang');
    kursi = daftar.map((p, i) => {
      if (typeof p.kursi !== 'string' || !/^\d{1,2}[A-Za-z]$/.test(p.kursi.trim())) {
        throw new ApiError(400, `Kursi penumpang ${i + 1} wajib dipilih`);
      }
      return p.kursi.trim().toUpperCase();
    });
    if (new Set(kursi).size !== kursi.length) throw new ApiError(400, 'Kursi tidak boleh sama untuk dua penumpang');
  } else {
    jumlah = angka(body.jumlah, { min: 1, max: 10, nama: 'Jumlah kamar' });
    checkIn = tanggal(body.check_in, 'Check-in');
    checkOut = tanggal(body.check_out, 'Check-out');
    const [[t]] = await db.query(
      'SELECT CURDATE() <= ? AS ok_masuk, DATEDIFF(?, ?) AS malam', [checkIn, checkOut, checkIn]);
    if (!t.ok_masuk) throw new ApiError(400, 'Check-in tidak boleh di masa lalu');
    if (t.malam < 1) throw new ApiError(400, 'Check-out harus setelah check-in');
    if (t.malam > 30) throw new ApiError(400, 'Maksimal menginap 30 malam');
    malam = t.malam;
    if (daftar.length < 1 || daftar.length > 40) throw new ApiError(400, 'Nama tamu wajib diisi');
  }

  const [[{ pending }]] = await db.query(
    "SELECT COUNT(*) AS pending FROM bookings WHERE user_id = ? AND status = 'pending'", [user.id]);
  if (pending >= MAKS_PENDING) {
    throw new ApiError(429, `Anda punya ${pending} pesanan yang belum dibayar. Bayar atau batalkan dulu (maksimal ${MAKS_PENDING}).`);
  }

  const kodeBooking = await transaksi(async (conn) => {
    let harga, seatRows = [];
    if (body.tipe === 'flight') {
      const [[f]] = await conn.query('SELECT id, harga, berangkat > NOW() AS belum FROM flights WHERE id = ? FOR UPDATE', [itemId]);
      if (!f) throw new ApiError(404, 'Penerbangan tidak ditemukan');
      if (!f.belum) throw new ApiError(409, 'Penerbangan ini sudah berangkat');
      harga = f.harga;
      const [rows] = await conn.query(
        'SELECT id, kode_kursi, status FROM seats WHERE flight_id = ? AND kode_kursi IN (?) FOR UPDATE',
        [itemId, kursi]);
      for (const k of kursi) {
        const s = rows.find((r) => r.kode_kursi === k);
        if (!s) throw new ApiError(400, `Kursi ${k} tidak ada di penerbangan ini`);
        if (s.status !== 'available') throw new ApiError(409, `Kursi ${k} sudah terisi, pilih kursi lain`);
      }
      seatRows = kursi.map((k) => rows.find((r) => r.kode_kursi === k));
    } else {
      const [[r]] = await conn.query('SELECT id, harga, stok, kapasitas FROM rooms WHERE id = ? FOR UPDATE', [itemId]);
      if (!r) throw new ApiError(404, 'Kamar tidak ditemukan');
      if (r.stok < jumlah) throw new ApiError(409, r.stok === 0 ? 'Kamar ini sudah habis' : `Kamar tersisa ${r.stok}`);
      if (daftar.length > jumlah * r.kapasitas) {
        throw new ApiError(400, `Maksimal ${jumlah * r.kapasitas} tamu untuk ${jumlah} kamar`);
      }
      harga = r.harga;
    }

    const subtotal = harga * jumlah * malam;
    let diskon = 0;
    if (voucherKode) {
      const v = await hitungVoucher(conn, voucherKode, body.tipe, subtotal, true);
      diskon = v.diskon;
    }
    const total = subtotal - diskon;

    let kode = null, bookingId = null;
    for (let i = 0; i < 5 && !bookingId; i++) {
      kode = buatKode();
      try {
        const [ins] = await conn.query(
          `INSERT INTO bookings (kode_booking, user_id, tipe, item_id, jumlah, check_in, check_out,
                                 voucher_kode, subtotal, diskon, total)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          [kode, user.id, body.tipe, itemId, jumlah, checkIn, checkOut, voucherKode, subtotal, diskon, total]);
        bookingId = ins.insertId;
      } catch (err) {
        if (err.code !== 'ER_DUP_ENTRY') throw err;
      }
    }
    if (!bookingId) throw new Error('Gagal membuat kode booking');

    for (let i = 0; i < daftar.length; i++) {
      await conn.query('INSERT INTO passengers (booking_id, nama, seat_id) VALUES (?,?,?)',
        [bookingId, daftar[i].nama, seatRows[i] ? seatRows[i].id : null]);
    }
    if (body.tipe === 'flight') {
      await conn.query("UPDATE seats SET status = 'taken' WHERE id IN (?)", [seatRows.map((s) => s.id)]);
    } else {
      await conn.query('UPDATE rooms SET stok = stok - ? WHERE id = ?', [jumlah, itemId]);
    }
    if (voucherKode) {
      const [up] = await conn.query(
        'UPDATE vouchers SET terpakai = terpakai + 1 WHERE kode = ? AND terpakai < kuota', [voucherKode]);
      if (up.affectedRows !== 1) throw new ApiError(409, 'Kuota voucher sudah habis');
    }
    await conn.query(
      `INSERT INTO payments (booking_id, metode, status, batas_waktu)
       VALUES (?, ?, 'pending', DATE_ADD(NOW(), INTERVAL ${BATAS_MENIT} MINUTE))`, [bookingId, body.metode]);
    await notifikasi(conn, user.id, `Pesanan ${kode} dibuat. Selesaikan pembayaran dalam ${BATAS_MENIT} menit.`);
    return kode;
  });

  res.status(201).json({ message: 'Pesanan dibuat', kode_booking: kodeBooking });
}));

router.post('/:kode/pay', bungkus(async (req, res) => {
  const kode = String(req.params.kode).toUpperCase();
  const metode = req.body && req.body.metode;
  if (metode !== undefined && !METODE_BAYAR.includes(metode)) throw new ApiError(400, 'Metode pembayaran tidak valid');
  const user = req.session.user;

  const hasil = await transaksi(async (conn) => {
    const [[b]] = await conn.query(
      `SELECT b.id, b.status, p.batas_waktu < NOW() AS lewat
         FROM bookings b JOIN payments p ON p.booking_id = b.id
        WHERE b.kode_booking = ? AND b.user_id = ? FOR UPDATE`, [kode, user.id]);
    if (!b) throw new ApiError(404, 'Pesanan tidak ditemukan');
    if (b.status === 'paid') return { galat: new ApiError(409, 'Pesanan ini sudah dibayar') };
    if (b.status !== 'pending') return { galat: new ApiError(409, 'Pesanan ini sudah tidak berlaku') };
    if (b.lewat) {
      await lepasPesanan(conn, b.id, 'expired');
      return { galat: new ApiError(409, 'Waktu pembayaran habis, pesanan dibatalkan otomatis') };
    }
    await conn.query("UPDATE bookings SET status = 'paid' WHERE id = ?", [b.id]);
    await conn.query(
      "UPDATE payments SET status = 'paid', dibayar_pada = NOW(), metode = COALESCE(?, metode) WHERE booking_id = ?",
      [metode || null, b.id]);
    await notifikasi(conn, user.id, `Pembayaran ${kode} berhasil. E-ticket sudah tersedia.`);
    return { ok: true };
  });
  if (hasil.galat) throw hasil.galat; // dilempar setelah commit agar perubahan kedaluwarsa tetap tersimpan
  res.json({ message: 'Pembayaran berhasil', kode_booking: kode });
}));

router.post('/:kode/cancel', bungkus(async (req, res) => {
  const kode = String(req.params.kode).toUpperCase();
  const user = req.session.user;
  const hasil = await transaksi(async (conn) => {
    const [[b]] = await conn.query(
      'SELECT id, status FROM bookings WHERE kode_booking = ? AND user_id = ?', [kode, user.id]);
    if (!b) throw new ApiError(404, 'Pesanan tidak ditemukan');
    if (b.status !== 'pending') return false;
    return lepasPesanan(conn, b.id, 'cancelled');
  });
  if (!hasil) throw new ApiError(409, 'Hanya pesanan yang belum dibayar yang bisa dibatalkan');
  res.json({ message: 'Pesanan dibatalkan', kode_booking: kode });
}));

module.exports = router;
