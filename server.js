const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const MAX = 10;                                   // batas total foto
const DIR = path.join(__dirname, 'uploads');      // folder penyimpanan foto
fs.mkdirSync(DIR, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: MAX },
  fileFilter: (req, file, cb) => cb(null, !!EXT[file.mimetype]),
});
const list = () => fs.readdirSync(DIR).filter(f => /\.(jpe?g|png|webp|gif)$/i.test(f)).sort();

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));   // /screen membuka screen.html
app.use('/uploads', express.static(DIR));

app.get(['/screen', '/layar'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'screen.html')));

app.get('/api/photos', (req, res) => res.json(list()));

app.post('/api/upload', (req, res) => {
  upload.array('photos', MAX)(req, res, err => {
    if (err) return res.status(400).json({ error: err.message });
    const files = req.files || [];
    const left = MAX - list().length;
    if (!files.length) return res.status(400).json({ error: 'Tidak ada gambar valid (JPG, PNG, WEBP, GIF maks 8 MB).' });
    if (files.length > left) return res.status(400).json({ error: `Roll film tinggal ${left} slot.` });
    files.forEach(f => {
      const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${EXT[f.mimetype]}`;
      fs.writeFileSync(path.join(DIR, name), f.buffer);
    });
    res.json(list());
  });
});

app.delete('/api/photos/:name', (req, res) => {
  const file = path.join(DIR, path.basename(req.params.name));
  if (fs.existsSync(file)) fs.unlinkSync(file);
  res.json(list());
});

const PORT = process.env.PORT || 3000;
const lanIPs = () => Object.values(os.networkInterfaces()).flat()
  .filter(i => i && (i.family === 'IPv4' || i.family === 4) && !i.internal).map(i => i.address);

app.listen(PORT, '0.0.0.0', () => {        // 0.0.0.0 = bisa diakses perangkat lain di jaringan
  console.log(`Di laptop ini   : http://localhost:${PORT}/`);
  lanIPs().forEach(ip => {
    console.log(`Untuk pengguna  : http://${ip}:${PORT}/`);
    console.log(`Untuk layar     : http://${ip}:${PORT}/screen`);
  });
}).on('error', e => {
  console.error(e.code === 'EADDRINUSE'
    ? `Port ${PORT} sudah dipakai server lama. Tutup terminal lama (Ctrl+C), lalu jalankan npm start lagi.`
    : e.message);
});