const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const isImage = require('./lib/sniff');

const app = express();
const MAX = 10;                                   // batas foto per tamu (per HP)
const DIR = path.join(__dirname, 'uploads');      // folder penyimpanan foto
fs.mkdirSync(DIR, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: MAX },
  fileFilter: (req, file, cb) => cb(null, !!EXT[file.mimetype]),
});
const list = () => fs.readdirSync(DIR).filter(f => /\.(jpe?g|png|webp|gif)$/i.test(f)).sort();
// Each phone sends a random id; photo names carry only its hash: `${time}-${owner}-${rand}.ext`
const owner = id => /^[a-z0-9]{8,32}$/.test(id || '') ? crypto.createHash('sha256').update(id).digest('hex').slice(0, 12) : '';
const ownedBy = (n, me) => n.split('-')[1] === me;
// Crew PIN for deleting any photo from the big screen; made up per run when not set
const CREW_PIN = process.env.CREW_PIN || String(crypto.randomInt(100000, 1000000));
const view = me => me ? list().filter(n => ownedBy(n, me)) : list();   // a guest sees their own roll, the screen sees all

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

app.get('/api/photos', (req, res) => res.json(view(owner(req.get('x-guest')))));
// the address guests should open, for the QR code on the screen (the screen itself is often on localhost)
app.get('/api/guest-url', (req, res) => {
  const ip = lanIPs()[0];
  res.json({ url: ip ? (secure ? `https://${ip}:${HTTPS_PORT}/` : `http://${ip}:${PORT}/`) : null });
});

app.post('/api/upload', (req, res) => {
  upload.array('photos', MAX)(req, res, err => {
    if (err) return res.status(400).json({ error: err.message });
    const files = (req.files || []).filter(f => isImage(f.buffer, f.mimetype)), me = owner(req.get('x-guest'));
    if (!me) return res.status(400).json({ error: 'Reload the page and try again.' });
    const left = MAX - view(me).length;
    if (!files.length) return res.status(400).json({ error: 'No valid photos. Use JPG, PNG, WEBP or GIF, up to 8 MB each.' });
    if (files.length > left) return res.status(400).json({ error: left ? `Only ${left} frames left on your roll.` : 'Your roll is full.' });
    files.forEach(f => {
      const name = `${Date.now()}-${me}-${Math.random().toString(36).slice(2, 8)}${EXT[f.mimetype]}`;
      fs.writeFileSync(path.join(DIR, name), f.buffer);
    });
    res.json(view(me));
  });
});

app.delete('/api/photos/:name', (req, res) => {
  const name = path.basename(req.params.name), me = owner(req.get('x-guest'));
  const crew = req.get('x-crew-pin') === CREW_PIN;
  if (!crew && !(me && ownedBy(name, me))) return res.status(403).json({ error: 'You can only delete your own photos.' });
  const file = path.join(DIR, name);
  if (name !== '.gitkeep' && fs.existsSync(file)) fs.unlinkSync(file);
  res.json(view(me));
});

app.listen(PORT, '0.0.0.0', () => {        // 0.0.0.0 = reachable from other devices on the network
  console.log(`On this laptop : http://localhost:${PORT}/`);
  lanIPs().forEach(ip => {
    console.log(`For guests     : ${secure ? `https://${ip}:${HTTPS_PORT}/` : `http://${ip}:${PORT}/`}`);
    console.log(`For the screen : http://${ip}:${PORT}/screen`);
  });
  console.log(`Crew PIN       : ${CREW_PIN}  (deletes any photo from the big screen)`);
}).on('error', e => {
  console.error(e.code === 'EADDRINUSE'
    ? `Port ${PORT} is already in use by an old server. Close the old terminal (Ctrl+C), then run npm start again.`
    : e.message);
});
if (secure) https.createServer({ key: fs.readFileSync(KEY), cert: fs.readFileSync(CRT) }, app).listen(HTTPS_PORT, '0.0.0.0')
  .on('error', e => console.error(`HTTPS port ${HTTPS_PORT}: ${e.message}`));
