// Penjaga halaman: dipasang di server.js sebelum express.static

// Halaman user: wajib login (admin juga boleh membukanya)
function requireLogin(req, res, next) {
  if (req.session && req.session.user) {
    res.set('Cache-Control', 'no-store'); // supaya tombol Back tidak menampilkan halaman lama setelah logout
    return next();
  }
  return res.redirect('/formlogin.html');
}

// Halaman admin: wajib login sebagai admin
function requireAdmin(req, res, next) {
  const user = req.session && req.session.user;
  if (!user) {
    return res.redirect('/loginadmin.html');
  }
  if (user.role !== 'admin') {
    return res.redirect('/User/Userdashboard.html');
  }
  res.set('Cache-Control', 'no-store');
  return next();
}

module.exports = { requireLogin, requireAdmin };
