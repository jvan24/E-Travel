const express = require('express');
const db = require('../config/db');
const { ApiError, bungkus, angka } = require('../lib/util');
const { apiLogin } = require('../middleware/auth');

const router = express.Router();
router.use(apiLogin);

const cekTipe = (t) => {
  if (!['flight', 'hotel'].includes(t)) throw new ApiError(400, 'Tipe harus flight atau hotel');
  return t;
};
const cekId = (v) => angka(v, { min: 1, max: 4294967295, nama: 'ID item' });

router.get('/', bungkus(async (req, res) => {
  const uid = req.session.user.id;
  const [flights] = await db.query(
    `SELECT s.item_id, f.kode_flight, f.maskapai, f.asal, f.tujuan, f.berangkat, f.tiba, f.harga,
            a1.kota AS asal_kota, a2.kota AS tujuan_kota, f.berangkat > NOW() AS masih_ada
       FROM saved_items s JOIN flights f ON f.id = s.item_id
       JOIN airports a1 ON a1.kode = f.asal JOIN airports a2 ON a2.kode = f.tujuan
      WHERE s.user_id = ? AND s.tipe = 'flight' ORDER BY s.id DESC`, [uid]);
  const [hotels] = await db.query(
    `SELECT s.item_id, h.nama, h.kota, h.bintang, h.alamat,
            COALESCE(MIN(r.harga), h.harga_mulai) AS harga_mulai
       FROM saved_items s JOIN hotels h ON h.id = s.item_id LEFT JOIN rooms r ON r.hotel_id = h.id
      WHERE s.user_id = ? AND s.tipe = 'hotel' GROUP BY s.id, h.id ORDER BY s.id DESC`, [uid]);
  res.json({ flights, hotels });
}));

router.get('/ids', bungkus(async (req, res) => {
  const [rows] = await db.query('SELECT tipe, item_id FROM saved_items WHERE user_id = ?', [req.session.user.id]);
  res.json({ items: rows });
}));

router.post('/', bungkus(async (req, res) => {
  const tipe = cekTipe(req.body && req.body.tipe);
  const itemId = cekId(req.body && req.body.item_id);
  const [[ada]] = await db.query(
    `SELECT COUNT(*) AS n FROM ${tipe === 'flight' ? 'flights' : 'hotels'} WHERE id = ?`, [itemId]);
  if (!ada.n) throw new ApiError(404, tipe === 'flight' ? 'Penerbangan tidak ditemukan' : 'Hotel tidak ditemukan');
  const [r] = await db.query(
    'INSERT IGNORE INTO saved_items (user_id, tipe, item_id) VALUES (?,?,?)', [req.session.user.id, tipe, itemId]);
  res.status(r.affectedRows ? 201 : 200).json({ message: r.affectedRows ? 'Disimpan' : 'Sudah tersimpan' });
}));

router.delete('/:tipe/:itemId', bungkus(async (req, res) => {
  const tipe = cekTipe(req.params.tipe);
  const itemId = cekId(req.params.itemId);
  await db.query('DELETE FROM saved_items WHERE user_id = ? AND tipe = ? AND item_id = ?',
    [req.session.user.id, tipe, itemId]);
  res.json({ message: 'Dihapus dari simpanan' });
}));

module.exports = router;
