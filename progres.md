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


## 24 Desember 2026 — Kelola Cookies YouTube di Web
- Antigravity (agy) saat ini login sebagai ashidiqifikrial@gmail.com (bukan sabaksentrals@gmail.com), jadi fitur dikerjakan langsung tanpa agy.
- Worker: GET /api/cookies/status, POST /api/cookies { raw } (menerima JSON Cookie-Editor atau cookies.txt Netscape, divalidasi minimal ada domain youtube/google, disimpan ke secrets/youtube-cookies.txt), DELETE /api/cookies. Respons hanya status (hasCookies, cookieCount, updatedAt), tidak pernah isi cookie. Parser di core/cutter.mjs.
- Web: panel collapsible "Cookies YouTube" (komponen CookiesPanel) dengan badge status real-time, textarea, pilih file .json/.txt, tombol Simpan & Hapus, masing-masing dengan dialog konfirmasi.
- Verifikasi: unit test parser 4/4 (file temp), npm test 15/15, next build 0 error, Playwright 360/390/1280 px tanpa overflow & tanpa error konsol, dialog konfirmasi muncul (dibatalkan, cookie asli tidak disentuh). Live status: hasCookies true, 24 cookie.
- Commit lokal 3a5ba38. Push GitHub & deploy Vercel menunggu persetujuan.


## 25 Desember 2026 — Auto-Hapus 1 Menit
- Job done yang tidak diunduh dalam 60 detik dihapus otomatis (folder file + job.json + memori). Frontend menampilkan hitung mundur MM:SS di dekat tombol unduh dan memanggil DELETE /api/jobs/:id tanpa ConfirmModal; worker punya timer server-side 60 detik sebagai jaring pengaman (worker\autodelete.mjs).
- Unduhan sungguhan (ZIP /zip dan part ?download=1) menjeda timer; setelah respons selesai terkirim (event finish): ZIP => seluruh job dihapus; part => file part dihapus, sisa part mulai hitung mundur 60 detik lagi, dan job dihapus bila semua part terkirim. Stream/pratinjau (tanpa download=1) tidak dihitung. Koneksi putus => tidak dihapus, hitung mundur dimulai ulang.
- serializeJob menyertakan doneAt, autoDeleteAt, autoDeleteInMs, transferActive. Job lama tanpa doneAt tetap aturan lama 24 jam (aman, tidak langsung terhapus saat worker restart).
- Test: worker\autodelete.test.mjs (node --test, direktori sementara) dan app\src\lib\autodelete.test.ts.
- Worker port 3890 TIDAK direstart: perubahan baru aktif setelah worker di-restart terpisah.

- Verifikasi ulang 25 Des 2026 17:40 WIB: npx tsc --noEmit 0 error, npm test 20/20, node --check worker OK, unit test worker 11/11 (direktori sementara), npm run build 0 error.
- Playwright lokal (API worker di-mock, tidak menyentuh job asli) 360x800, 390x844, 1280x800: hitung mundur "Unduh dalam 00:59 sebelum file & data dihapus otomatis" tampil, status jeda saat unduh tampil, pesan "dihapus otomatis karena tidak diunduh dalam 1 menit" dan "sudah terkirim dan dihapus otomatis" tampil, 0 overflow. Catatan: browser mencatat satu log jaringan 404 saat polling mendapati job sudah dihapus otomatis (ditangani UI tanpa error merah).
