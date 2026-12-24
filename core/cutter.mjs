import os from "node:os";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { DatabaseSync } from "node:sqlite";
const DEFAULT_COOKIE_PATHS = [process.env.URUS_POTONG_COOKIES, "C:\\kerja\\urus-potong\\secrets\\youtube-cookies.txt", path.resolve(import.meta.dirname, "..", "secrets", "youtube-cookies.txt")].filter(Boolean);

// Profil Firefox khusus YouTube (login sekali di Firefox CPU Box) -> yt-dlp ambil cookies otomatis.
export const FIREFOX_YT_PROFILE = process.env.URUS_YT_FIREFOX_PROFILE || "C:\\kerja\\firefox-yt-profile";
const YT_LOGIN_COOKIE_NAMES = new Set(["SID", "__Secure-1PSID", "__Secure-3PSID", "LOGIN_INFO"]);

/** Cek ringan apakah profil Firefox punya cookie login YouTube. Tidak pernah membaca/mencetak nilai cookie. */
export function firefoxProfileHasYouTubeLogin(profileDir = FIREFOX_YT_PROFILE) {
  const db = path.join(profileDir, "cookies.sqlite");
  let tmpDir = null;
  try {
    if (!fs.existsSync(db)) return false;
    // Salin db + wal/shm agar cookie terbaru (yang masih di WAL saat Firefox terbuka) ikut terbaca.
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "urus-ff-ck-"));
    for (const suffix of ["", "-wal", "-shm"]) {
      const s = db + suffix;
      if (fs.existsSync(s)) fs.copyFileSync(s, path.join(tmpDir, "cookies.sqlite" + suffix));
    }
    const conn = new DatabaseSync(path.join(tmpDir, "cookies.sqlite"));
    try {
      const rows = conn.prepare("SELECT name FROM moz_cookies WHERE host LIKE '%youtube.com%'").all();
      return rows.some((r) => YT_LOGIN_COOKIE_NAMES.has(String(r.name)));
    } finally {
      conn.close();
    }
  } catch {
    return false;
  } finally {
    if (tmpDir) { try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {} }
  }
}

function fileCookieArgs() {
  for (const p of DEFAULT_COOKIE_PATHS) {
    try {
      if (p && fs.existsSync(p) && fs.statSync(p).size > 20) {
        const tmp = path.join(os.tmpdir(), "urus-potong-ytc-" + process.pid + "-" + Date.now() + ".txt");
        fs.copyFileSync(p, tmp);
        return ["--cookies", tmp];
      }
    } catch {}
  }
  return [];
}

// Prioritas: 1) profil Firefox khusus YouTube bila sudah login (atau URUS_YT_COOKIE_MODE=firefox),
// 2) salinan sementara cookies file (file master tidak pernah diberikan langsung ke yt-dlp).
export function getCookieArgs() {
  const mode = String(process.env.URUS_YT_COOKIE_MODE || "").trim().toLowerCase();
  if (mode !== "file") {
    try {
      const db = path.join(FIREFOX_YT_PROFILE, "cookies.sqlite");
      if (fs.existsSync(db) && (mode === "firefox" || firefoxProfileHasYouTubeLogin())) {
        return ["--cookies-from-browser", "firefox:" + FIREFOX_YT_PROFILE];
      }
    } catch {}
  }
  return fileCookieArgs();
}
const DEFAULT_YTDLP_PATHS = [
  "C:\\kerja\\urus-potong\\bin\\yt-dlp.exe",
  path.resolve(import.meta.dirname, "..", "bin", "yt-dlp.exe"),
  "yt-dlp",
];

function commandExists(cmd) {
  try {
    if (cmd.includes("\\") || cmd.includes("/")) return fs.existsSync(cmd);
    execFileSync(process.platform === "win32" ? "where" : "which", [cmd], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function findFileRecursive(dir, target, depth) {
  if (depth < 0 || !fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === target.toLowerCase()) return p;
    if (entry.isDirectory()) {
      const hit = findFileRecursive(p, target, depth - 1);
      if (hit) return hit;
    }
  }
  return null;
}

export function findBinaries() {
  let ytdlp = DEFAULT_YTDLP_PATHS.find((p) => commandExists(p)) || null;
  let ffmpeg = commandExists("ffmpeg") ? "ffmpeg" : null;
  let ffprobe = commandExists("ffprobe") ? "ffprobe" : null;

  if (!ffmpeg && process.platform === "win32") {
    const wingetBase = path.join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Packages");
    if (fs.existsSync(wingetBase)) {
      for (const dir of fs.readdirSync(wingetBase)) {
        if (dir.toLowerCase().includes("ffmpeg")) {
          const found = findFileRecursive(path.join(wingetBase, dir), "ffmpeg.exe", 3);
          if (found) {
            ffmpeg = found;
            const probeCandidate = path.join(path.dirname(found), "ffprobe.exe");
            if (fs.existsSync(probeCandidate)) ffprobe = probeCandidate;
            break;
          }
        }
      }
    }
  }
  return { ytdlp, ffmpeg, ffprobe };
}

export function parseYouTubeId(input) {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m) return m[1];
  }
  return null;
}

export function isPlaylistUrl(input) {
  if (!input || typeof input !== "string") return false;
  return /[?&]list=([a-zA-Z0-9_-]+)/.test(input) || /youtube\.com\/playlist\?/.test(input);
}

export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
  return String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
}

export function slugify(text, maxLen = 48) {
  return (text || "video").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, maxLen) || "video";
}

// Potong 100% FULL sampai detik terakhir tanpa batas jumlah part & tanpa membuang part sisa terakhir
export function planSegments(durationSec, segmentSeconds = 300) {
  const dur = Math.max(0, Number(durationSec) || 0);
  const seg = Math.max(5, Math.floor(Number(segmentSeconds) || 300));
  if (dur <= 0) return [];
  const totalParts = Math.ceil(dur / seg);
  const parts = [];
  for (let i = 0; i < totalParts; i++) {
    const start = i * seg;
    const end = Math.min(dur, (i + 1) * seg);
    const index = i + 1;
    parts.push({
      index,
      totalParts,
      label: "Part " + index,
      fullLabel: "Part " + index + " dari " + totalParts,
      filename: "part-" + String(index).padStart(3, "0") + ".mp4",
      startSec: start,
      endSec: end,
      durationSec: Math.round((end - start) * 10) / 10,
      startFormatted: formatTime(start),
      endFormatted: formatTime(end),
      rangeFormatted: formatTime(start) + "â€“" + formatTime(end),
    });
  }
  return parts;
}

function runProc(cmd, args, { onStderrLine, onStdoutLine } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    let outBuf = "";
    let errBuf = "";
    child.stdout.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stdout += text;
      if (onStdoutLine) {
        outBuf += text;
        const lines = outBuf.split(/\r?\n/);
        outBuf = lines.pop() || "";
        for (const l of lines) onStdoutLine(l);
      }
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stderr += text;
      if (onStderrLine) {
        errBuf += text;
        const lines = errBuf.split(/\r?\n/);
        errBuf = lines.pop() || "";
        for (const l of lines) onStderrLine(l);
      }
    });
    child.on("error", (err) => reject(err));
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout, stderr, code });
      else reject(new Error(path.basename(cmd) + " exited with code " + code + ": " + (stderr.slice(-800) || stdout.slice(-800))));
    });
  });
}

function findFfmpegDir() {
  try {
    const out = execFileSync(process.platform === "win32" ? "where" : "which", ["ffmpeg"], { encoding: "utf8" });
    return path.dirname(out.trim().split(/\r?\n/)[0]);
  } catch {
    return "";
  }
}

export async function getPlaylistUrls(url) {
  const { ytdlp } = findBinaries();
  if (!ytdlp) throw new Error("yt-dlp tidak ditemukan di sistem.");
  const { stdout } = await runProc(ytdlp, [...getCookieArgs(), "--sleep-requests", "1", "--flat-playlist", "--dump-json", "--no-warnings", url.trim()]);
  const items = [];
  for (const line of stdout.trim().split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line);
      const vid = obj.id;
      const itemUrl = obj.url && obj.url.startsWith("http") ? obj.url : (vid ? "https://www.youtube.com/watch?v=" + vid : null);
      if (itemUrl) items.push({ id: vid, title: obj.title || "Episode", url: itemUrl, duration: obj.duration || null });
    } catch {}
  }
  return items;
}

export async function getVideoInfo(url) {
  const { ytdlp } = findBinaries();
  if (!ytdlp) throw new Error("yt-dlp tidak ditemukan di sistem.");
  const videoId = parseYouTubeId(url);
  if (!videoId) throw new Error("Link YouTube tidak valid. Gunakan format youtube.com/watch?v=..., youtu.be/..., shorts/..., atau live/...");

  const { stdout } = await runProc(ytdlp, [...getCookieArgs(), "--sleep-requests", "1", "--js-runtimes", "node", "--remote-components", "ejs:github", "--dump-json", "--no-playlist", "--no-warnings", url.trim()]);
  const raw = JSON.parse(stdout.trim().split(/\r?\n/).pop());
  const duration = Number(raw.duration) || 0;
  return {
    id: raw.id || videoId,
    title: raw.title || "Video YouTube",
    channel: raw.uploader || raw.channel || "YouTube",
    duration,
    durationFormatted: formatTime(duration),
    thumbnail: raw.thumbnail || "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
    webpageUrl: raw.webpage_url || url.trim(),
    embedUrl: "https://www.youtube.com/embed/" + (raw.id || videoId),
    viewCount: raw.view_count || null,
    uploadDate: raw.upload_date || null,
  };
}

export async function probeDuration(filePath) {
  const { ffprobe } = findBinaries();
  if (!ffprobe) return 0;
  try {
    const { stdout } = await runProc(ffprobe, [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      filePath,
    ]);
    const val = parseFloat(stdout.trim());
    return Number.isFinite(val) ? Math.round(val * 10) / 10 : 0;
  } catch {
    return 0;
  }
}

export async function splitVideoFile({ inputPath, outputDir, segmentSeconds = 300, onProgress }) {
  const { ffmpeg } = findBinaries();
  if (!ffmpeg) throw new Error("ffmpeg tidak ditemukan di sistem.");
  const seg = Math.max(5, Math.floor(Number(segmentSeconds) || 300));
  fs.mkdirSync(outputDir, { recursive: true });

  const outPattern = path.join(outputDir, "part-%03d.mp4");
  onProgress?.({ stage: "splitting", percent: 80, message: "Memotong video FULL per " + formatTime(seg) + " (stream copy cepat)..." });

  let usedFallback = false;
  try {
    await runProc(ffmpeg, [
      "-y", "-i", inputPath,
      "-c", "copy", "-map", "0:v:0", "-map", "0:a:0?",
      "-f", "segment", "-segment_time", String(seg), "-segment_start_number", "1",
      "-reset_timestamps", "1", "-movflags", "+faststart",
      outPattern,
    ]);
  } catch {
    usedFallback = true;
    onProgress?.({ stage: "splitting", percent: 84, message: "Stream copy tidak cocok, memotong dengan re-encode kompatibel..." });
    await runProc(ffmpeg, [
      "-y", "-i", inputPath,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
      "-c:a", "aac", "-b:a", "128k",
      "-f", "segment", "-segment_time", String(seg), "-segment_start_number", "1",
      "-reset_timestamps", "1", "-movflags", "+faststart",
      outPattern,
    ]);
  }

  const files = fs.readdirSync(outputDir).filter((f) => /^part-\d+\.mp4$/i.test(f)).sort();
  if (files.length === 0) throw new Error("Pemotongan tidak menghasilkan file part MP4.");

  const totalParts = files.length;
  const parts = [];
  let cursor = 0;
  for (let i = 0; i < files.length; i++) {
    const filename = files[i];
    const absPath = path.join(outputDir, filename);
    const stat = fs.statSync(absPath);
    const dur = await probeDuration(absPath);
    const startSec = Math.round(cursor * 10) / 10;
    const endSec = Math.round((cursor + dur) * 10) / 10;
    cursor += dur;
    const idx = i + 1;
    parts.push({
      index: idx,
      totalParts,
      label: "Part " + idx,
      fullLabel: "Part " + idx + " dari " + totalParts,
      filename,
      path: absPath,
      sizeBytes: stat.size,
      durationSec: dur,
      startSec,
      endSec,
      startFormatted: formatTime(startSec),
      endFormatted: formatTime(endSec),
      rangeFormatted: formatTime(startSec) + "â€“" + formatTime(endSec),
    });
  }
  return { parts, usedFallback };
}

export async function downloadAndSplitYouTube({ url, segmentSeconds = 300, quality = "720", outputDir, keepSource = false, onProgress }) {
  const { ytdlp, ffmpeg } = findBinaries();
  if (!ytdlp) throw new Error("yt-dlp tidak ditemukan.");
  if (!ffmpeg) throw new Error("ffmpeg tidak ditemukan.");

  const seg = Math.max(5, Math.floor(Number(segmentSeconds) || 300));
  const normQ = String(quality || "720").toLowerCase().replace(/p$/, ""); const maxHeight = ["360", "480", "720", "1080", "best"].includes(normQ) ? normQ : "720";

  onProgress?.({ stage: "info", percent: 10, message: "Mengambil info video YouTube..." });
  const info = await getVideoInfo(url);

  const finalOutDir = outputDir || path.join("C:\\kerja\\urus-potong\\hasil", slugify(info.title) + "-" + Date.now());
  fs.mkdirSync(finalOutDir, { recursive: true });

  onProgress?.({ stage: "downloading", percent: 20, message: "Mengunduh \"" + info.title + "\" (maks " + maxHeight + "p)..." });
  const sourceTemplate = path.join(finalOutDir, "source.%(ext)s");
  const formatSelector = maxHeight === "best" ? "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best[ext=mp4]/best" : "bestvideo[height<=" + maxHeight + "][ext=mp4]+bestaudio[ext=m4a]/best[height<=" + maxHeight + "][ext=mp4]/best[height<=" + maxHeight + "]/best";
  const ffDir = ffmpeg === "ffmpeg" ? findFfmpegDir() : path.dirname(ffmpeg);

  const args = [
    ...getCookieArgs(), "--sleep-requests", "1",
    "--js-runtimes", "node", "--remote-components", "ejs:github", "--concurrent-fragments", "8", "--no-mtime", "-f", formatSelector,
    "--merge-output-format", "mp4",
    "--no-playlist", "--newline", "--no-warnings",
    "-o", sourceTemplate,
  ];
  if (ffDir) args.push("--ffmpeg-location", ffDir);
  args.push(url.trim());

  await runProc(ytdlp, args, {
    onStdoutLine: (line) => {
      const m = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
      if (m) {
        const dlPct = parseFloat(m[1]);
        const mapped = Math.min(75, Math.round(20 + dlPct * 0.55));
        onProgress?.({ stage: "downloading", percent: mapped, message: "Mengunduh video (" + Math.round(dlPct) + "%)..." });
      }
    },
  });

  const downloadedFile = fs.readdirSync(finalOutDir).find((f) => f.startsWith("source.") && !f.endsWith(".part"));
  if (!downloadedFile) throw new Error("File hasil unduhan YouTube tidak ditemukan.");
  const sourcePath = path.join(finalOutDir, downloadedFile);

  const { parts, usedFallback } = await splitVideoFile({
    inputPath: sourcePath,
    outputDir: finalOutDir,
    segmentSeconds: seg,
    onProgress,
  });

  if (!keepSource && fs.existsSync(sourcePath)) {
    try { fs.unlinkSync(sourcePath); } catch {}
  }

  const manifest = {
    createdAt: new Date().toISOString(),
    sourceType: "youtube",
    url: info.webpageUrl,
    videoId: info.id,
    title: info.title,
    channel: info.channel,
    thumbnail: info.thumbnail,
    durationSec: info.duration,
    durationFormatted: info.durationFormatted,
    segmentSeconds: seg,
    quality: maxHeight,
    usedFallback,
    outputDir: finalOutDir,
    partCount: parts.length,
    totalSizeBytes: parts.reduce((acc, p) => acc + p.sizeBytes, 0),
    parts,
  };

  fs.writeFileSync(path.join(finalOutDir, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
  onProgress?.({ stage: "done", percent: 100, message: "Selesai! " + parts.length + " part FULL siap diunduh." });
  return manifest;
}

export async function downloadAndSplitBatch({ urls, segmentSeconds = 300, quality = "720", outputDir, keepSource = false, onProgress }) {
  const baseDir = outputDir || path.join("C:\\kerja\\urus-potong\\hasil", "batch-" + Date.now());
  fs.mkdirSync(baseDir, { recursive: true });
  const episodes = [];
  for (let i = 0; i < urls.length; i++) {
    const epNum = String(i + 1).padStart(2, "0");
    const epDir = path.join(baseDir, "ep-" + epNum);
    onProgress?.({ stage: "batch", episode: i + 1, totalEpisodes: urls.length, percent: Math.round((i / urls.length) * 100), message: "Memproses Episode " + (i + 1) + " dari " + urls.length + "..." });
    const manifest = await downloadAndSplitYouTube({
      url: urls[i],
      segmentSeconds,
      quality,
      outputDir: epDir,
      keepSource,
      onProgress: (p) => onProgress?.({ ...p, episode: i + 1, totalEpisodes: urls.length }),
    });
    episodes.push({ episode: i + 1, folder: epDir, ...manifest });
  }
  const batchManifest = {
    createdAt: new Date().toISOString(),
    mode: "batch",
    outputDir: baseDir,
    segmentSeconds,
    episodeCount: episodes.length,
    totalParts: episodes.reduce((a, e) => a + e.partCount, 0),
    episodes,
  };
  fs.writeFileSync(path.join(baseDir, "batch-manifest.json"), JSON.stringify(batchManifest, null, 2), "utf8");
  return batchManifest;
}

// ===== Kelola Cookies YouTube (tanpa pernah mengembalikan isi cookie) =====
export const COOKIE_FILE_PATH = process.env.URUS_POTONG_COOKIES_FILE || "C:\\kerja\\urus-potong\\secrets\\youtube-cookies.txt";

function isYouTubeOrGoogleDomain(domain) {
  const d = String(domain || "").replace(/^#HttpOnly_/i, "").replace(/^\./, "").toLowerCase();
  return /(^|\.)(youtube\.com|google\.com|youtube-nocookie\.com)$/.test(d);
}

function cleanField(v) {
  return String(v ?? "").replace(/[\t\r\n]/g, "");
}

function netscapeLineFromJson(c) {
  if (!c || typeof c !== "object") return null;
  const name = cleanField(c.name);
  if (!name) return null;
  let domain = cleanField(c.domain).trim();
  if (!domain) return null;
  const hostOnly = c.hostOnly === true;
  if (!hostOnly && !domain.startsWith(".")) domain = "." + domain;
  if (hostOnly && domain.startsWith(".")) domain = domain.slice(1);
  const includeSub = domain.startsWith(".") ? "TRUE" : "FALSE";
  const p = cleanField(c.path || "/") || "/";
  const secure = c.secure === true || String(c.secure).toUpperCase() === "TRUE" ? "TRUE" : "FALSE";
  let exp = 0;
  if (!c.session) {
    const e = Number(c.expirationDate ?? c.expires ?? c.expiration ?? 0);
    if (Number.isFinite(e) && e > 0) exp = Math.floor(e);
  }
  const prefix = c.httpOnly === true ? "#HttpOnly_" : "";
  return [prefix + domain, includeSub, p, secure, String(exp), name, cleanField(c.value)].join("\t");
}

function parseNetscapeLines(text) {
  const out = [];
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine;
    if (!line.trim()) continue;
    const isHttpOnly = /^#HttpOnly_/i.test(line);
    if (line.startsWith("#") && !isHttpOnly) continue;
    const cols = line.split("\t");
    if (cols.length < 7) continue;
    out.push(cols.slice(0, 7).join("\t"));
  }
  return out;
}

/** Mengenali JSON Cookie-Editor atau teks Netscape. Mengembalikan { format, lines }. Melempar Error berbahasa Indonesia tanpa isi cookie. */
export function normalizeCookiesInput(raw) {
  const text = String(raw ?? "").replace(/^\uFEFF/, "").trim();
  if (!text) throw new Error("Isi cookies kosong. Tempel JSON Cookie-Editor atau teks cookies.txt.");
  let lines = [];
  let format = "netscape";
  if (text.startsWith("[") || text.startsWith("{")) {
    format = "json";
    let data;
    try { data = JSON.parse(text); } catch { throw new Error("Format JSON cookies tidak valid."); }
    if (!Array.isArray(data) && data && typeof data === "object") {
      data = Array.isArray(data.cookies) ? data.cookies : Array.isArray(data.data) ? data.data : null;
    }
    if (!Array.isArray(data)) throw new Error("JSON cookies harus berupa array dari Cookie-Editor.");
    lines = data.map(netscapeLineFromJson).filter(Boolean);
  } else {
    lines = parseNetscapeLines(text);
  }
  if (lines.length === 0) throw new Error("Tidak ditemukan cookie yang valid. Gunakan JSON Cookie-Editor atau cookies.txt (7 kolom dipisah tab).");
  const relevant = lines.filter((l) => isYouTubeOrGoogleDomain(l.split("\t")[0]));
  if (relevant.length === 0) throw new Error("Tidak ada cookie untuk domain youtube.com atau google.com.");
  return { format, lines };
}

function countCookieLines(filePath) {
  try { return parseNetscapeLines(fs.readFileSync(filePath, "utf8")).length; } catch { return 0; }
}

export function getCookiesStatus(filePath = COOKIE_FILE_PATH) {
  try {
    if (fs.existsSync(filePath)) {
      const st = fs.statSync(filePath);
      const cookieCount = countCookieLines(filePath);
      if (st.size > 0 && cookieCount > 0) {
        return { ok: true, hasCookies: true, cookieCount, updatedAt: st.mtime.toISOString() };
      }
    }
  } catch {}
  return { ok: true, hasCookies: false, cookieCount: 0, updatedAt: null };
}

export function saveCookiesFromRaw(raw, filePath = COOKIE_FILE_PATH) {
  const { format, lines } = normalizeCookiesInput(raw);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const body = "# Netscape HTTP Cookie File\n# Disimpan oleh Urus Potong. Jangan dibagikan.\n" + lines.join("\n") + "\n";
  const tmp = filePath + ".tmp-" + process.pid;
  fs.writeFileSync(tmp, body, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, filePath);
  return { ...getCookiesStatus(filePath), format };
}

export function deleteCookiesFile(filePath = COOKIE_FILE_PATH) {
  try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
  return { ok: true, hasCookies: false, cookieCount: 0, updatedAt: null };
}

