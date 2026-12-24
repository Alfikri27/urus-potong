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
