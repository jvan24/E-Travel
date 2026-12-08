const db = require('../config/db');
const { ApiError, rupiah, transaksi } = require('./util');

const BATAS_MENIT = 15;
const METODE_BAYAR = ['Virtual Account', 'Kartu Kredit/Debit', 'E-Wallet'];

// Validasi voucher dan hitung diskon. conn dipakai agar bisa memakai FOR UPDATE di dalam transaksi.
async function hitungVoucher(conn, kode, tipeItem, subtotal, kunci = false) {
  const [[v]] = await conn.query(
    `SELECT kode, tipe, nilai, maks_diskon, min_belanja, berlaku_untuk, kuota, terpakai,
            berlaku_sampai < CURDATE() AS kedaluwarsa
       FROM vouchers WHERE kode = ?${kunci ? ' FOR UPDATE' : ''}`,
    [kode]
  );
  if (!v) throw new ApiError(404, 'Kode voucher tidak ditemukan');
  if (v.kedaluwarsa) throw new ApiError(409, 'Voucher sudah kedaluwarsa');
  if (v.terpakai >= v.kuota) throw new ApiError(409, 'Kuota voucher sudah habis');
  if (v.berlaku_untuk === 'pesawat' && tipeItem !== 'flight') {
    throw new ApiError(409, 'Voucher ini hanya berlaku untuk pesawat');
  }
  if (v.berlaku_untuk === 'hotel' && tipeItem !== 'hotel') {
    throw new ApiError(409, 'Voucher ini hanya berlaku untuk hotel');
  }
  if (subtotal < v.min_belanja) {
    throw new ApiError(409, `Minimal belanja ${rupiah(v.min_belanja)} untuk voucher ini`);
  }
  let diskon = v.tipe === 'persen' ? Math.floor((subtotal * v.nilai) / 100) : v.nilai;
  if (v.tipe === 'persen' && v.maks_diskon !== null) diskon = Math.min(diskon, v.maks_diskon);
  diskon = Math.min(diskon, subtotal);
  return { kode: v.kode, diskon };
}

async function notifikasi(conn, userId, pesan) {
  await conn.query('INSERT INTO notifications (user_id, pesan) VALUES (?, ?)', [userId, pesan.slice(0, 255)]);
}

// Batalkan / kedaluwarsakan pesanan yang masih pending dan kembalikan kursi, kamar, kuota voucher.
// Aman dipanggil berulang (tidak melakukan apa-apa bila status bukan pending).
async function lepasPesanan(conn, bookingId, statusBaru) {
  const [[b]] = await conn.query('SELECT * FROM bookings WHERE id = ? FOR UPDATE', [bookingId]);
  if (!b || b.status !== 'pending') return false;
  if (b.tipe === 'flight') {
    await conn.query(
      `UPDATE seats s JOIN passengers p ON p.seat_id = s.id
          SET s.status = 'available' WHERE p.booking_id = ?`, [b.id]);
  } else {
    await conn.query('UPDATE rooms SET stok = stok + ? WHERE id = ?', [b.jumlah, b.item_id]);
  }
  if (b.voucher_kode) {
    await conn.query('UPDATE vouchers SET terpakai = GREATEST(terpakai, 1) - 1 WHERE kode = ?', [b.voucher_kode]);
  }
  await conn.query('UPDATE bookings SET status = ? WHERE id = ?', [statusBaru, b.id]);
  await conn.query("UPDATE payments SET status = 'expired' WHERE booking_id = ? AND status = 'pending'", [b.id]);
  await notifikasi(conn, b.user_id, statusBaru === 'expired'
    ? `Pesanan ${b.kode_booking} kedaluwarsa karena belum dibayar sampai batas waktu.`
    : `Pesanan ${b.kode_booking} dibatalkan.`);
  return true;
}

// Cari semua pesanan pending yang batas waktunya lewat, lalu kedaluwarsakan
async function sapuKedaluwarsa() {
  const [rows] = await db.query(
    `SELECT b.id FROM bookings b JOIN payments p ON p.booking_id = b.id
      WHERE b.status = 'pending' AND p.batas_waktu < NOW()`
  );
  for (const r of rows) {
    await transaksi((conn) => lepasPesanan(conn, r.id, 'expired'));
  }
  return rows.length;
}

module.exports = { BATAS_MENIT, METODE_BAYAR, hitungVoucher, notifikasi, lepasPesanan, sapuKedaluwarsa };
