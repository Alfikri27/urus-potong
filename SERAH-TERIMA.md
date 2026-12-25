# Serah Terima — Urus Potong

## Link & Aset Produksi
- **Web App (PWA):** https://urus-potong.vercel.app
- **Worker API (YouTube & Lokal):** https://potong-api.sabaksentral.com (health: `/health`)
- **Repositori GitHub:** https://github.com/Alfikri27/urus-potong
- **Folder CPU Box:** `C:\kerja\urus-potong`

## Skrip CLI Windows (Untuk Grok Bot & PC Windows)
```powershell
# Potong 1 video YouTube per 5 menit (JSON bersih untuk otomasi)
powershell -File C:\kerja\urus-potong\potong-youtube.ps1 -Url "https://youtu.be/VIDEO_ID" -Menit 5 -Resolusi 720p -Json

# Durasi bebas (2/3/4 menit) atau playlist penuh
powershell -File C:\kerja\urus-potong\potong-youtube.ps1 -Url "https://youtu.be/VIDEO_ID" -Menit 3 -Resolusi 1080p
powershell -File C:\kerja\urus-potong\potong-youtube.ps1 -Url "https://www.youtube.com/playlist?list=..." -Playlist -Menit 5
```

## Operasional CPU Box
- Scheduled Task: `UrusPotongWorker` (otomatis menjalankan `worker/server.mjs` port `3890` & tunnel `urus-potong` saat logon).
- Auto-cleanup: job lebih dari 24 jam dibersihkan otomatis oleh worker.


## 25 Desember 2026 — Auto-Hapus 1 Menit
- Job done yang tidak diunduh dalam 60 detik dihapus otomatis (folder file + job.json + memori). Frontend menampilkan hitung mundur MM:SS di dekat tombol unduh dan memanggil DELETE /api/jobs/:id tanpa ConfirmModal; worker punya timer server-side 60 detik sebagai jaring pengaman (worker\autodelete.mjs).
- Unduhan sungguhan (ZIP /zip dan part ?download=1) menjeda timer; setelah respons selesai terkirim (event finish): ZIP => seluruh job dihapus; part => file part dihapus, sisa part mulai hitung mundur 60 detik lagi, dan job dihapus bila semua part terkirim. Stream/pratinjau (tanpa download=1) tidak dihitung. Koneksi putus => tidak dihapus, hitung mundur dimulai ulang.
- serializeJob menyertakan doneAt, autoDeleteAt, autoDeleteInMs, transferActive. Job lama tanpa doneAt tetap aturan lama 24 jam (aman, tidak langsung terhapus saat worker restart).
- Test: worker\autodelete.test.mjs (node --test, direktori sementara) dan app\src\lib\autodelete.test.ts.
- Worker port 3890 TIDAK direstart: perubahan baru aktif setelah worker di-restart terpisah.

- Verifikasi ulang 25 Des 2026 17:40 WIB: npx tsc --noEmit 0 error, npm test 20/20, node --check worker OK, unit test worker 11/11 (direktori sementara), npm run build 0 error.
- Playwright lokal (API worker di-mock, tidak menyentuh job asli) 360x800, 390x844, 1280x800: hitung mundur "Unduh dalam 00:59 sebelum file & data dihapus otomatis" tampil, status jeda saat unduh tampil, pesan "dihapus otomatis karena tidak diunduh dalam 1 menit" dan "sudah terkirim dan dihapus otomatis" tampil, 0 overflow. Catatan: browser mencatat satu log jaringan 404 saat polling mendapati job sudah dihapus otomatis (ditangani UI tanpa error merah).
