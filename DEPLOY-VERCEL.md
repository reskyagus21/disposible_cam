# Deploy ke Vercel

Panduan memindahkan Disposable Camera dari laptop (jaringan LAN) ke Vercel, supaya tamu cukup membuka satu link HTTPS dari mana saja.

## Kenapa perlu diubah dulu

Server saat ini (`server.js`) tidak bisa langsung jalan di Vercel:

| Sekarang (laptop) | Di Vercel |
|---|---|
| Foto disimpan di folder `uploads/` | Disk Vercel hanya bisa dibaca dan hilang di tiap request, jadi foto harus disimpan di **Vercel Blob** |
| Server Express jalan terus (`app.listen`) | Express jalan sebagai **serverless function** yang hidup per request |
| Sertifikat self-signed dan port 3443 | Vercel sudah memberi HTTPS asli, jadi `certs/` dan redirect tidak dipakai, dan tamu tidak lagi melihat peringatan sertifikat |
| Upload sampai 8 MB | Body request ke function maksimal **4,5 MB**, jadi batasnya diturunkan ke 4 MB. Foto dari kamera live sekitar 1600 px dan biasanya di bawah 1 MB, jadi aman. |
| Hanya orang di Wi-Fi yang sama yang bisa hapus foto | Link-nya publik di internet, jadi hapus foto **wajib pakai PIN crew** |

Halaman `public/` (index.html, screen.html, film.js, CSS, font) tidak perlu diubah, kecuali tambahan PIN di tombol hapus (langkah 4).

`server.js` tetap dipakai untuk mode offline di laptop. Versi Vercel ditulis sebagai file baru.

## 1. Siapkan Vercel Blob

1. Buat project di [vercel.com](https://vercel.com) dan hubungkan repo ini.
2. Buka **Storage → Create → Blob**, lalu sambungkan store itu ke project. Vercel otomatis menambahkan env var `BLOB_READ_WRITE_TOKEN`.
3. Di **Settings → Environment Variables**, tambahkan `CREW_PIN`, isinya PIN rahasia untuk menghapus foto (misal 6 angka).
4. Catat **ID store** dari URL publik Blob. Bentuknya `https://<STORE_ID>.public.blob.vercel-storage.com`.

Install SDK-nya:

```bash
npm install @vercel/blob
```

## 2. Buat `api/index.js`

File ini menggantikan `server.js` di Vercel. API-nya sama persis (`GET /api/photos`, `POST /api/upload`, `DELETE /api/photos/:name`), jadi frontend tidak perlu diubah.

```js
const express = require('express');
const multer = require('multer');
const { put, list, del } = require('@vercel/blob');

const app = express();
const MAX = 10;                 // batas total foto
const PREFIX = 'photos/';       // folder di Blob
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: MAX },   // Vercel menolak body di atas 4,5 MB
  fileFilter: (req, file, cb) => cb(null, !!EXT[file.mimetype]),
});

// Nama file diawali timestamp, jadi urut nama = urut waktu, dan layar membaca jam foto dari situ
const photos = async () => (await list({ prefix: PREFIX, limit: 100 })).blobs
  .map(b => b.pathname.slice(PREFIX.length)).sort();

app.get('/api/photos', async (req, res) => {
  try { res.json(await photos()); } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/upload', (req, res) => {
  upload.array('photos', MAX)(req, res, async err => {
    try {
      if (err) return res.status(400).json({ error: err.message });
      const files = req.files || [];
      const left = MAX - (await photos()).length;
      if (!files.length) return res.status(400).json({ error: 'No valid photos. Use JPG, PNG, WEBP or GIF, up to 4 MB each.' });
      if (files.length > left) return res.status(400).json({ error: `Only ${left} frames left on the roll.` });
      await Promise.all(files.map(f => {
        const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${EXT[f.mimetype]}`;
        return put(PREFIX + name, f.buffer, { access: 'public', contentType: f.mimetype, addRandomSuffix: false });
      }));
      res.json(await photos());
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
});

app.delete('/api/photos/:name', async (req, res) => {
  try {
    if (req.get('x-crew-pin') !== process.env.CREW_PIN) return res.status(403).json({ error: 'Wrong crew PIN.' });
    const name = req.params.name.replace(/[^\w.-]/g, '');
    const { blobs } = await list({ prefix: PREFIX + name, limit: 1 });
    if (blobs[0] && blobs[0].pathname === PREFIX + name) await del(blobs[0].url);
    res.json(await photos());
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = app;
```

Catatan: kalau `CREW_PIN` belum diisi, semua permintaan hapus ditolak. Ini sengaja, supaya tidak ada yang lupa memasang PIN.

## 3. Buat `vercel.json`

Ganti `STORE_ID` dengan ID store dari langkah 1.

```json
{
  "buildCommand": "npm run build:css",
  "outputDirectory": "public",
  "cleanUrls": true,
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api" },
    { "source": "/uploads/:name", "destination": "https://STORE_ID.public.blob.vercel-storage.com/photos/:name" },
    { "source": "/layar", "destination": "/screen" }
  ]
}
```

Arti tiap aturan:
- `outputDirectory: public` membuat semua halaman dan aset disajikan langsung dari CDN Vercel.
- `cleanUrls` membuat `/screen` membuka `screen.html`.
- `/api/...` diteruskan ke function di `api/index.js`.
- `/uploads/<nama>` diteruskan ke file di Blob. Frontend tetap memakai `/uploads/...` seperti sebelumnya.

Tambahkan juga `.vercelignore` supaya private key dan foto lokal tidak ikut ter-upload:

```
certs/
uploads/
node_modules/
```

## 4. Tambahkan PIN di tombol hapus

Di `public/index.html`, ganti fungsi `del()` dengan versi ini. PIN diminta sekali, lalu diingat sampai tab ditutup:

```js
async function del(name, i) {
  if (!confirm(`Delete frame ${pad(i)}? Everyone loses it from the roll.`)) return;
  const pin = sessionStorage.pin || prompt('Crew PIN');
  if (!pin) return;
  try {
    const r = await fetch('/api/photos/' + encodeURIComponent(name), { method: 'DELETE', headers: { 'x-crew-pin': pin } });
    if (r.status === 403) { delete sessionStorage.pin; return msg('Wrong crew PIN.', true); }
    sessionStorage.pin = pin;
    photos = await r.json();
    render(); msg(`Frame ${pad(i)} deleted. There’s room for a new shot.`);
  } catch { offline(); }
}
```

Mode laptop (`server.js`) mengabaikan header ini, jadi tetap jalan seperti biasa.

## 5. Deploy

```bash
npm i -g vercel
vercel          # deploy preview, untuk dicoba dulu
vercel --prod   # deploy produksi
```

Atau cukup push ke branch utama kalau repo sudah terhubung ke Vercel.

Link yang dibagikan:
- **Tamu:** `https://<project>.vercel.app/`. Bisa dijadikan QR code di meja atau layar.
- **Layar besar:** `https://<project>.vercel.app/screen`

## 6. Cek setelah deploy

- [ ] Halaman tamu terbuka tanpa peringatan sertifikat dan kamera langsung aktif
- [ ] Ambil 1 foto, lalu foto itu muncul di `/screen` dalam beberapa detik
- [ ] Hapus foto: muncul prompt PIN, PIN salah ditolak, PIN benar berhasil menghapus
- [ ] Upload dari galeri dengan file di atas 4 MB menampilkan pesan error, bukan halaman rusak
- [ ] Penghitung "frames left" benar setelah refresh

## Hal yang perlu diketahui

- **Kuota Blob.** Layar besar mengecek foto baru tiap 4 detik dan HP tamu tiap 10 detik. Tiap pengecekan memanggil `list()` di Blob, yang dihitung sebagai *advanced operation*. Satu layar saja menghasilkan sekitar 900 panggilan per jam, ditambah tiap HP tamu yang membuka halaman. Cek kuota paket di dashboard Vercel (Storage → Blob → Usage) sebelum acara. Kalau mepet, naikkan interval polling di `screen.html` dan `index.html`.
- **Batas 10 foto tidak 100% ketat.** Kalau dua tamu upload di detik yang sama saat sisa 1 frame, roll bisa berisi 11 foto. Untuk acara kantor ini wajar diterima.
- **Butuh internet.** Versi Vercel tidak jalan offline. Kalau Wi-Fi venue tidak bisa diandalkan, pakai mode laptop (`npm start`) seperti di Readme.
- **Mengosongkan roll untuk acara berikutnya:** hapus semua file di folder `photos/` lewat dashboard Blob, atau hapus satu per satu dari halaman tamu dengan PIN.
