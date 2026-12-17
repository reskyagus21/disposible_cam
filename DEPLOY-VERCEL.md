# Deploy ke Vercel

Panduan memindahkan Disposable Camera dari laptop (jaringan LAN) ke Vercel, supaya tamu cukup membuka satu link HTTPS dari mana saja.

## Kenapa perlu diubah dulu

Server saat ini (`server.js`) tidak bisa langsung jalan di Vercel:

| Sekarang (laptop) | Di Vercel |
|---|---|
| Foto disimpan di folder `uploads/` | Disk Vercel hanya bisa dibaca dan hilang di tiap request, jadi foto disimpan di **Cloudflare R2** |
| Server Express jalan terus (`app.listen`) | Express jalan sebagai **serverless function** yang hidup per request |
| Sertifikat self-signed dan port 3443 | Vercel sudah memberi HTTPS asli, jadi `certs/` dan redirect tidak dipakai, dan tamu tidak lagi melihat peringatan sertifikat |
| Upload sampai 8 MB | Body request ke function maksimal **4,5 MB**, jadi batasnya diturunkan ke 4 MB. Foto dari kamera live sekitar 1600 px dan biasanya di bawah 1 MB, jadi aman. |
| Hanya orang di Wi-Fi yang sama yang bisa hapus foto | Link-nya publik di internet, jadi hapus foto **wajib pakai PIN crew** |

Halaman `public/` (index.html, screen.html, film.js, CSS, font) tidak perlu diubah, kecuali tambahan PIN di tombol hapus (langkah 4).

`server.js` tetap dipakai untuk mode offline di laptop. Versi Vercel ditulis sebagai file baru.

## 1. Siapkan Cloudflare R2

1. Buat project di [vercel.com](https://vercel.com) dan hubungkan repo ini.
2. Di dashboard Cloudflare, buka **R2 → Create bucket** (misal `dispocam`).
3. Di bucket itu, buka **Settings → Public access** dan aktifkan **R2.dev subdomain** (atau sambungkan custom domain). Catat URL publiknya, bentuknya `https://pub-<ID>.r2.dev`.
4. Buka **R2 → Manage API tokens → Create API token** dengan izin **Object Read & Write** untuk bucket itu. Catat *Access Key ID*, *Secret Access Key*, dan *Account ID*.
5. Di Vercel, **Settings → Environment Variables**, tambahkan:
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`
   - `CREW_PIN`, isinya PIN rahasia untuk menghapus foto (misal 6 angka)

Tidak ada SDK tambahan: `lib/r2.js` menandatangani request S3 sendiri dengan `crypto` bawaan Node.

**Memindahkan foto lama dari Vercel Blob:** jalankan sekali `scripts/blob-to-r2.js` dengan env Blob dan R2 sekaligus (lihat komentar di atas file). Foto yang sudah ada di R2 dilewati, jadi aman dijalankan ulang.

## 2. Function Vercel: `api/index.js`

File ini sudah ada di repo dan menggantikan `server.js` di Vercel. API-nya sama (`GET /api/photos`, `POST /api/upload`, `DELETE /api/photos/:name`), tapi foto disimpan di R2.

Aturannya:
- **Batas 10 foto per tamu, bukan total.** Tiap HP membuat ID acak (disimpan di `localStorage`) dan mengirimnya di header `x-guest`. Nama file hanya memuat hash ID itu: `<waktu>-<hash>-<acak>.jpg`.
- `GET /api/photos` dengan `x-guest` mengembalikan roll milik tamu itu. Tanpa header (dipakai layar besar), hasilnya semua foto.
- **Tamu menghapus fotonya sendiri tanpa PIN.** Foto siapa pun bisa dihapus dari layar besar dengan header `x-crew-pin` yang cocok dengan `CREW_PIN`.
- Kalau `CREW_PIN` belum diisi, crew tidak bisa menghapus foto orang lain.

## 3. Buat `vercel.json`

Ganti `R2_PUBLIC_URL` dengan URL publik bucket dari langkah 1.

```json
{
  "buildCommand": "npm run build:css",
  "outputDirectory": "public",
  "cleanUrls": true,
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api" },
    { "source": "/uploads/:name", "destination": "R2_PUBLIC_URL/photos/:name" },
    { "source": "/layar", "destination": "/screen" }
  ]
}
```

Arti tiap aturan:
- `outputDirectory: public` membuat semua halaman dan aset disajikan langsung dari CDN Vercel.
- `cleanUrls` membuat `/screen` membuka `screen.html`.
- `/api/...` diteruskan ke function di `api/index.js`.
- `/uploads/<nama>` diteruskan ke file di bucket R2. Frontend tetap memakai `/uploads/...` seperti sebelumnya.

Tambahkan juga `.vercelignore` supaya private key dan foto lokal tidak ikut ter-upload:

```
certs/
uploads/
node_modules/
```

## 4. Hapus foto oleh crew

Di layar besar (`/screen`), arahkan kursor ke tepi bawah lalu klik **Delete this photo**, atau tekan tombol **D**. Foto yang sedang tampil di panggung akan dihapus. PIN diminta sekali, lalu diingat sampai tab ditutup.

Di mode laptop (`npm start`), PIN crew diambil dari env `CREW_PIN`. Kalau env itu tidak diisi, PIN dibuat acak setiap server dijalankan dan ditampilkan di terminal.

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
- [ ] Tamu bisa menghapus fotonya sendiri tanpa PIN
- [ ] Di layar besar, hapus dengan PIN salah ditolak dan dengan PIN benar berhasil
- [ ] HP kedua tetap punya 10 frame sendiri
- [ ] Upload dari galeri dengan file di atas 4 MB menampilkan pesan error, bukan halaman rusak
- [ ] Penghitung "frames left" benar setelah refresh

## Hal yang perlu diketahui

- **Kuota R2.** Layar besar mengecek foto baru tiap 4 detik, sekitar 900 panggilan list per jam (operasi Class A). Paket gratis R2 memberi 1 juta operasi Class A per bulan dan egress gratis, jadi satu malam acara jauh di bawah batas.
- **Batas 10 foto per HP, bukan per orang.** Tamu yang membuka browser lain atau mode incognito mendapat roll baru. Untuk acara kantor ini wajar diterima.
- **Butuh internet.** Versi Vercel tidak jalan offline. Kalau Wi-Fi venue tidak bisa diandalkan, pakai mode laptop (`npm start`) seperti di Readme.
- **Mengosongkan roll untuk acara berikutnya:** hapus semua file di folder `photos/` lewat dashboard R2, atau hapus satu per satu dari layar besar dengan PIN.
