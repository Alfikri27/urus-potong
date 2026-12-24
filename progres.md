# Progres Proyek — Urus Potong

## 24 Desember 2026
- **Riset Referensi Best Practices:**
  1. Clideo Video Splitter — https://clideo.com/split-video (non-destructive segment splitting, live preview sebelum proses)
  2. Kapwing Video Splitter — https://www.kapwing.com/tools/split-video (alur 1 layar simpel & export per part)
  3. 123apps Online Video Cutter — https://online-video-cutter.com/ (antarmuka ringan mobile-first & kontrol durasi cepat)
  4. OpusClip — https://help.opus.pro/docs/article/split-my-clip (visual timeline segmen & kartu hasil klip per part)
- **Branding & Logo:** Logo coklat modern squircle Urus Potong dibuat seragam dengan ekosistem Urus (`logo-mark.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `favicon-32.png`, `favicon.ico`).
- **Engine Bersama & CLI Windows:** Dibuat `core/cutter.mjs`, `potong-youtube.mjs`, `potong-youtube.ps1`, dan `install-windows.ps1` dengan `yt-dlp --concurrent-fragments 8` + `ffmpeg -c copy` FULL sampai detik terakhir (tanpa batas part), resolusi `360p/480p/720p/1080p/best`, dukungan playlist/multi-link, dan output `--json`.
- **Backend Worker & Tunnel Permanen:** Worker berjalan di `127.0.0.1:3890`, diekspos lewat named Cloudflare Tunnel `urus-potong` di `https://potong-api.sabaksentral.com` + Scheduled Task `UrusPotongWorker`.
- **Aplikasi Web (via Antigravity `agy`):** Next.js 16 App Router + TypeScript + Tailwind CSS, tema Coklat-Krem Sidiq + Dark Mode, Tab YouTube (embed + pratinjau Part instan, pilihan durasi 1/2/3/4/5/10 mnt + kustom, resolusi 360p–Best), Tab Upload Lokal, Riwayat + Pengaturan dengan dialog konfirmasi kustom, PWA lengkap.
- **Verifikasi:** 15/15 unit test lulus, `tsc --noEmit` 0 error, `next build` 0 error, uji nyata CLI & Worker API dengan Big Buck Bunny (10:35 -> 3 part FULL), deploy produksi Vercel `https://urus-potong.vercel.app`.

## 24 Desember 2026 — Endpoint MCP Streamable HTTP
- Menambahkan endpoint GET /mcp & POST /mcp (JSON-RPC 2.0, protokol 2024-11-05 & 2025-03-26) di worker/server.mjs dengan 5 tools: urus_potong_info, urus_potong_split, urus_potong_status, urus_potong_list, urus_potong_delete. 
- Worker direstart dan terverifikasi live di https://potong-api.sabaksentral.com/mcp (HTTP 200 untuk initialize, 	ools/list, dan 	ools/call urus_potong_info).
- Terdaftar dan terverifikasi aktif (5 tool) di Urus Brankas (https://brankassidiq.online).

