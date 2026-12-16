# Cara pemakaian
1. git clone repository
2. cd Disposible-camera
3. npm install
4. npm start

Terminal akan menampilkan alamatnya:
- **Untuk tamu (kamera):** `https://<ip-laptop>:3443/`. Kamera live di HP hanya jalan lewat HTTPS. Sertifikatnya dibuat otomatis (self-signed), jadi browser akan menampilkan peringatan: ketuk "Advanced / Lanjutkan" sekali, lalu izinkan kamera. Alamat `http://<ip-laptop>:3000/` otomatis diarahkan ke HTTPS.
- **Untuk layar:** `http://<ip-laptop>:3000/screen`

# Pengaturan port
Port diatur lewat environment variable: `PORT` (default 3000) dan `HTTPS_PORT` (default 3443). Sertifikat tersimpan di folder `certs/` (tidak ikut di-commit). Hapus folder itu kalau IP laptop berubah, nanti dibuat ulang saat `npm start`.

# Roll dan hapus foto
Tiap HP tamu punya roll sendiri berisi 10 frame, dan semua foto tampil di layar besar. Tamu bisa menghapus fotonya sendiri. Crew bisa menghapus foto mana pun dari layar besar: arahkan kursor ke tepi bawah lalu klik **Delete this photo**, atau tekan **D**. PIN crew diambil dari env `CREW_PIN`. Kalau tidak diisi, PIN dibuat acak setiap server dijalankan dan ditampilkan di terminal.

# Tampilan (CSS)
CSS dan font sudah tersimpan lokal, jadi bisa dipakai tanpa internet.
Kalau mengubah class Tailwind di public/*.html, jalankan `npm run build:css`.

# Tes
`npm test` menguji filter film kamera.
