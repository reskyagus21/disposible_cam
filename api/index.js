const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const { put, list, del } = require('@vercel/blob');

const app = express();
const MAX = 10;                 // batas foto per tamu (per HP)
const PREFIX = 'photos/';       // folder di Blob
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: MAX },   // Vercel menolak body di atas 4,5 MB
  fileFilter: (req, file, cb) => cb(null, !!EXT[file.mimetype]),
});

// Nama file diawali timestamp, jadi urut nama = urut waktu, dan layar membaca jam foto dari situ
async function photos() {
  const out = [];
  let cursor;
  do {
    const r = await list({ prefix: PREFIX, limit: 1000, cursor });
    out.push(...r.blobs.map(b => b.pathname.slice(PREFIX.length)));
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out.sort();
}
// Each phone sends a random id; photo names carry only its hash: `${time}-${owner}-${rand}.ext`
const owner = id => /^[a-z0-9]{8,32}$/.test(id || '') ? crypto.createHash('sha256').update(id).digest('hex').slice(0, 12) : '';
const ownedBy = (n, me) => n.split('-')[1] === me;
const view = async me => me ? (await photos()).filter(n => ownedBy(n, me)) : photos();   // a guest sees their own roll, the screen sees all

app.get('/api/photos', async (req, res) => {
  try { res.json(await view(owner(req.get('x-guest')))); } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/upload', (req, res) => {
  upload.array('photos', MAX)(req, res, async err => {
    try {
      if (err) return res.status(400).json({ error: err.message });
      const files = req.files || [], me = owner(req.get('x-guest'));
      if (!me) return res.status(400).json({ error: 'Reload the page and try again.' });
      if (!files.length) return res.status(400).json({ error: 'No valid photos. Use JPG, PNG, WEBP or GIF, up to 4 MB each.' });
      const left = MAX - (await view(me)).length;
      if (files.length > left) return res.status(400).json({ error: left ? `Only ${left} frames left on your roll.` : 'Your roll is full.' });
      await Promise.all(files.map(f => {
        const name = `${Date.now()}-${me}-${Math.random().toString(36).slice(2, 8)}${EXT[f.mimetype]}`;
        return put(PREFIX + name, f.buffer, { access: 'public', contentType: f.mimetype, addRandomSuffix: false });
      }));
      res.json(await view(me));
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
});

// Guests delete their own photos; the crew PIN can delete any photo
app.delete('/api/photos/:name', async (req, res) => {
  try {
    const name = req.params.name.replace(/[^\w.-]/g, ''), me = owner(req.get('x-guest'));
    const crew = process.env.CREW_PIN && req.get('x-crew-pin') === process.env.CREW_PIN;
    if (!crew && !(me && ownedBy(name, me))) return res.status(403).json({ error: 'You can only delete your own photos.' });
    const { blobs } = await list({ prefix: PREFIX + name, limit: 1 });
    if (blobs[0] && blobs[0].pathname === PREFIX + name) await del(blobs[0].url);
    res.json(await view(me));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = app;
