const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const { execFileSync } = require('child_process');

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

const PORT = process.env.PORT || 3000;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;
const lanIPs = () => Object.values(os.networkInterfaces()).flat()
  .filter(i => i && (i.family === 'IPv4' || i.family === 4) && !i.internal).map(i => i.address);

// Phones only allow the live camera on HTTPS, so make a self-signed certificate once.
// shortcut: guests must tap through the browser's certificate warning; use a real cert if that is a problem
const CERT_DIR = path.join(__dirname, 'certs'), KEY = path.join(CERT_DIR, 'key.pem'), CRT = path.join(CERT_DIR, 'cert.pem');
function ensureCert() {
  if (fs.existsSync(KEY) && fs.existsSync(CRT)) return true;
  fs.mkdirSync(CERT_DIR, { recursive: true });
  const san = ['DNS:localhost', 'IP:127.0.0.1', ...lanIPs().map(ip => 'IP:' + ip)].join(',');
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', KEY, '-out', CRT, '-days', '825',
      '-subj', '/CN=Disposable Camera', '-addext', 'subjectAltName=' + san], { stdio: 'ignore' });
    return true;
  } catch { console.error('Could not create an HTTPS certificate (is openssl installed?). The live camera will not work.'); return false; }
}
const secure = ensureCert();

// Guests who open the plain http:// link get sent to the HTTPS page, where the camera works
app.get(['/', '/index.html'], (req, res, next) => secure && !req.secure ? res.redirect(`https://${req.hostname}:${HTTPS_PORT}/`) : next());

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));   // /screen membuka screen.html
app.use('/uploads', express.static(DIR));

app.get(['/screen', '/layar'], (req, res) => res.sendFile(path.join(__dirname, 'public', 'screen.html')));

app.get('/api/photos', (req, res) => res.json(list()));

app.post('/api/upload', (req, res) => {
  upload.array('photos', MAX)(req, res, err => {
    if (err) return res.status(400).json({ error: err.message });
    const files = req.files || [];
    const left = MAX - list().length;
    if (!files.length) return res.status(400).json({ error: 'No valid photos. Use JPG, PNG, WEBP or GIF, up to 8 MB each.' });
    if (files.length > left) return res.status(400).json({ error: `Only ${left} frames left on the roll.` });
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

app.listen(PORT, '0.0.0.0', () => {        // 0.0.0.0 = reachable from other devices on the network
  console.log(`On this laptop : http://localhost:${PORT}/`);
  lanIPs().forEach(ip => {
    console.log(`For guests     : ${secure ? `https://${ip}:${HTTPS_PORT}/` : `http://${ip}:${PORT}/`}`);
    console.log(`For the screen : http://${ip}:${PORT}/screen`);
  });
}).on('error', e => {
  console.error(e.code === 'EADDRINUSE'
    ? `Port ${PORT} is already in use by an old server. Close the old terminal (Ctrl+C), then run npm start again.`
    : e.message);
});
if (secure) https.createServer({ key: fs.readFileSync(KEY), cert: fs.readFileSync(CRT) }, app).listen(HTTPS_PORT, '0.0.0.0')
  .on('error', e => console.error(`HTTPS port ${HTTPS_PORT}: ${e.message}`));
