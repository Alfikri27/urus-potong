# Urus Potong

Aplikasi web & skrip CLI Windows untuk memotong video **YouTube** maupun **video lokal** secara otomatis per part (default **5 menit**, bisa diatur **1, 2, 3, 4, 5, 10 menit** atau kustom) — **FULL 100% sampai detik terakhir** tanpa batas jumlah part.

## Fitur Utama
- **Web App (PWA):** https://urus-potong.vercel.app
  - Tempel link YouTube -> langsung tampil player video + pratinjau daftar Part otomatis (`Part 1 dari N`, ..., sampai akhir).
  - Pilihan durasi cepat: **1, 2, 3, 4, 5 (default), 10 menit** + kustom.
  - Pilihan resolusi: **360p, 480p, 720p (default), 1080p, Tertinggi (Best)**.
  - Download super cepat (`yt-dlp --concurrent-fragments 8`) & potong super cepat (`ffmpeg -c copy`).
  - Preview player per part, Download Part satuan, Download Semua (ZIP), tab cadangan Upload Video Lokal, tema Coklat-Krem Sidiq + Dark Mode, dan dialog konfirmasi untuk aksi hapus/simpan.
- **Skrip CLI Windows (Otomatis untuk Grok Bot & PC Windows):**
  - Memakai mesin potong bersama (`core/cutter.mjs`).
  - Mendukung single URL, banyak URL, file daftar link (`-ListFile`), maupun playlist (`-Playlist`).

## Pemasangan di Windows
```powershell
powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
```

## Cara Pakai CLI Windows
```powershell
# Potong 1 video YouTube per 5 menit (output JSON bersih untuk Grok Bot)
powershell -File C:\kerja\urus-potong\potong-youtube.ps1 -Url "https://www.youtube.com/watch?v=VIDEO_ID" -Menit 5 -Resolusi 720p -Json

# Atur durasi per 2 / 3 / 4 menit
powershell -File C:\kerja\urus-potong\potong-youtube.ps1 -Url "https://youtu.be/VIDEO_ID" -Menit 3 -Resolusi 1080p

# Potong seluruh episode dalam playlist
powershell -File C:\kerja\urus-potong\potong-youtube.ps1 -Url "https://www.youtube.com/playlist?list=..." -Playlist -Menit 5

# Atau langsung lewat Node.js
node C:\kerja\urus-potong\potong-youtube.mjs "https://youtu.be/VIDEO_ID" --menit 5 --resolusi 720p --json
```

Hasil potongan tersimpan di folder output bersama `manifest.json` (berisi judul, durasi, resolusi, dan path absolut `part-001.mp4`, `part-002.mp4`, ...).
