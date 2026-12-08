const express = require('express');
const db = require('../config/db');
const { ApiError, bungkus, angka } = require('../lib/util');
const { sapuKedaluwarsa } = require('../lib/pesanan');
const { apiLogin } = require('../middleware/auth');

const router = express.Router();
router.use(apiLogin);

router.get('/', bungkus(async (req, res) => {
  await sapuKedaluwarsa();
  const uid = req.session.user.id;
  const [items] = await db.query(
    'SELECT id, pesan, dibaca, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50', [uid]);
  const [[{ belum }]] = await db.query(
    'SELECT COUNT(*) AS belum FROM notifications WHERE user_id = ? AND dibaca = 0', [uid]);
  res.json({ belum_dibaca: belum, items });
}));

router.post('/read-all', bungkus(async (req, res) => {
  await db.query('UPDATE notifications SET dibaca = 1 WHERE user_id = ?', [req.session.user.id]);
  res.json({ message: 'Semua notifikasi ditandai dibaca' });
}));

router.post('/:id/read', bungkus(async (req, res) => {
  const id = angka(req.params.id, { min: 1, max: 4294967295, nama: 'ID notifikasi' });
  const [r] = await db.query('UPDATE notifications SET dibaca = 1 WHERE id = ? AND user_id = ?', [id, req.session.user.id]);
  if (!r.affectedRows) throw new ApiError(404, 'Notifikasi tidak ditemukan');
  res.json({ message: 'Ditandai dibaca' });
}));

module.exports = router;
