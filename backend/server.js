const express = require('express');
const session = require('express-session');
const path = require('path');
require('dotenv').config();

const authRoutes = require('./routes/auth');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 2 }
}));

// Arahkan ke folder utama (beken/) untuk menyajikan HTML, CSS, dan JS frontend
app.use(express.static(path.join(__dirname, '..')));

// Rute API
app.use('/api/auth', authRoutes);

app.listen(PORT, () => {
  console.log(`Server E-Travel berjalan di http://localhost:${PORT}`);
}); 