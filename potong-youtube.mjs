#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { downloadAndSplitYouTube, downloadAndSplitBatch, findBinaries, getPlaylistUrls, isPlaylistUrl } from "./core/cutter.mjs";

function parseArgs(argv) {
  const opts = { urls: [], listFile: "", playlist: false, menit: 5, detik: null, outDir: "", quality: "720", keepSource: false, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--playlist") opts.playlist = true;
    else if (a === "--keep-source") opts.keepSource = true;
    else if (a === "--url" || a === "-u") opts.urls.push(argv[++i] || "");
    else if (a === "--list" || a === "-l") opts.listFile = argv[++i] || "";
    else if (a === "--menit" || a === "-m") opts.menit = Number(argv[++i]) || 5;
    else if (a === "--detik" || a === "-d") opts.detik = Number(argv[++i]) || null;
    else if (a === "--out" || a === "-o") opts.outDir = argv[++i] || "";
    else if (a === "--quality" || a === "-q" || a === "--resolusi" || a === "-r") opts.quality = argv[++i] || "720";
    else if (!a.startsWith("-")) opts.urls.push(a);
  }
  opts.urls = opts.urls.map((u) => u.trim()).filter(Boolean);
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.listFile && fs.existsSync(opts.listFile)) {
  const lines = fs.readFileSync(opts.listFile, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  opts.urls.push(...lines);
}

if (opts.help || opts.urls.length === 0) {
  console.error("Urus Potong CLI — Potong video YouTube FULL per part (default 5 menit)\n\nPemakaian:\n  node potong-youtube.mjs \"<url>\" [--menit 5] [--detik 300] [--resolusi 720p] [--out <folder>] [--playlist] [--list links.txt] [--json]");
  process.exit(opts.help ? 0 : 1);
}

const log = (msg) => { if (opts.json) process.stderr.write(msg + "\n"); else console.log(msg); };
const bins = findBinaries();
if (!bins.ytdlp || !bins.ffmpeg) {
  console.error("ERROR: yt-dlp atau ffmpeg tidak ditemukan. Jalankan install-windows.ps1 terlebih dahulu.");
  process.exit(2);
}

const segmentSeconds = opts.detik && opts.detik >= 5 ? Math.floor(opts.detik) : Math.max(5, Math.round(opts.menit * 60));

try {
  let expandedUrls = [];
  for (const u of opts.urls) {
    if (opts.playlist || (isPlaylistUrl(u) && !u.includes("watch?v="))) {
      log("Mengambil daftar episode dari playlist...");
      const items = await getPlaylistUrls(u);
      expandedUrls.push(...items.map((x) => x.url));
    } else {
      expandedUrls.push(u);
    }
  }

  let result;
  if (expandedUrls.length > 1) {
    result = await downloadAndSplitBatch({
      urls: expandedUrls,
      segmentSeconds,
      quality: opts.quality,
      outputDir: opts.outDir ? path.resolve(opts.outDir) : undefined,
      keepSource: opts.keepSource,
      onProgress: (p) => log("[Ep " + (p.episode || 1) + "/" + (p.totalEpisodes || expandedUrls.length) + " " + String(p.percent).padStart(3) + "%] " + p.message),
    });
  } else {
    result = await downloadAndSplitYouTube({
      url: expandedUrls[0],
      segmentSeconds,
      quality: opts.quality,
      outputDir: opts.outDir ? path.resolve(opts.outDir) : undefined,
      keepSource: opts.keepSource,
      onProgress: (p) => log("[" + String(p.percent).padStart(3) + "%] " + p.stage + ": " + p.message),
    });
  }

  if (opts.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } else if (result.mode === "batch") {
    console.log("\nSelesai! " + result.episodeCount + " episode (" + result.totalParts + " part total) tersimpan di: " + result.outputDir);
  } else {
    console.log("\nBerhasil! \"" + result.title + "\" dipotong FULL menjadi " + result.partCount + " part.");
    console.log("Folder hasil: " + result.outputDir);
    for (const part of result.parts) {
      console.log("  - " + part.fullLabel + ": " + part.filename + " (" + part.rangeFormatted + ", " + (part.sizeBytes / 1048576).toFixed(2) + " MB)");
    }
  }
} catch (err) {
  if (opts.json) process.stdout.write(JSON.stringify({ ok: false, error: err.message }) + "\n");
  else console.error("GAGAL:", err.message);
  process.exit(1);
}