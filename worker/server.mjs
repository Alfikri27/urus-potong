import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createAutoDelete } from "./autodelete.mjs";
import { downloadAndSplitYouTube, findBinaries, getVideoInfo, planSegments, splitVideoFile, slugify, probeDuration, formatTime } from "../core/cutter.mjs";
import { getCookiesStatus, saveCookiesFromRaw, deleteCookiesFile } from "../core/cutter.mjs";

const PORT = Number(process.env.PORT || 3890);
const JOBS_DIR = path.resolve(import.meta.dirname, "jobs");
const API_KEY = process.env.URUS_POTONG_API_KEY || "";
const JOB_TTL_MS = 24 * 60 * 60 * 1000;

fs.mkdirSync(JOBS_DIR, { recursive: true });

// CRC32 table for pure-JS STORE ZIP streaming
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32File(filePath) {
  return new Promise((resolve, reject) => {
    let crc = 0xffffffff;
    const rs = fs.createReadStream(filePath);
    rs.on("data", (buf) => {
      for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    });
    rs.on("end", () => resolve((crc ^ 0xffffffff) >>> 0));
    rs.on("error", reject);
  });
}

const jobs = new Map();
// Auto-Hapus 1 menit (60 detik) setelah job selesai tanpa diunduh; lihat autodelete.mjs.
const autoDelete = createAutoDelete({ jobs, jobsDir: JOBS_DIR, persist: (j) => saveJob(j) });

function pipeFile(res, rs) {
  res.once("close", () => rs.destroy());
  rs.on("error", () => res.destroy());
  rs.pipe(res);
}

function loadExistingJobs() {
  if (!fs.existsSync(JOBS_DIR)) return;
  for (const entry of fs.readdirSync(JOBS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const metaPath = path.join(JOBS_DIR, entry.name, "job.json");
    if (!fs.existsSync(metaPath)) continue;
    try {
      const job = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      if (job.status === "processing" || job.status === "queued") {
        job.status = "error";
        job.error = "Proses terhenti saat server restart.";
      }
      jobs.set(job.id, job);
    } catch {}
  }
}

function saveJob(job) {
  jobs.set(job.id, job);
  const dir = path.join(JOBS_DIR, job.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "job.json"), JSON.stringify(job, null, 2), "utf8");
}

function cleanupOldJobs() {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    const age = now - new Date(job.createdAt).getTime();
    if (age > JOB_TTL_MS && job.status !== "processing") {
      autoDelete.deleteJob(id);
      jobs.delete(id);
    }
  }
}

loadExistingJobs();
// Job baru (punya doneAt) melanjutkan timer 60 detik; job lama tanpa doneAt tetap aturan lama 24 jam.
for (const j of [...jobs.values()]) autoDelete.armFromRecord(j);
setInterval(cleanupOldJobs, 60 * 60 * 1000);

function setCors(req, res) {
  const origin = req.headers.origin || "*";
  const allowed = origin === "*" || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin) || /^https:\/\/[a-z0-9-]+\.sabaksentral\.com$/.test(origin);
  res.setHeader("Access-Control-Allow-Origin", allowed ? origin : "https://urus-potong.vercel.app");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization, X-Api-Key, X-File-Name, X-Segment-Seconds, Mcp-Session-Id, MCP-Protocol-Version");
  res.setHeader("Access-Control-Expose-Headers", "Content-Disposition, Content-Length, Content-Range, Mcp-Session-Id");
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > maxBytes) { reject(new Error("Payload terlalu besar")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch { reject(new Error("JSON tidak valid")); }
    });
    req.on("error", reject);
  });
}

function serializeJob(job) {
  return {
    ...job,
    ...autoDelete.info(job),
    parts: (job.parts || []).map((p) => ({
      index: p.index,
      totalParts: p.totalParts || (job.parts ? job.parts.length : 1),
      label: p.label,
      fullLabel: p.fullLabel || (p.label + " dari " + (job.parts ? job.parts.length : 1)),
      filename: p.filename,
      sizeBytes: p.sizeBytes,
      durationSec: p.durationSec,
      startSec: p.startSec,
      endSec: p.endSec,
      startFormatted: p.startFormatted,
      endFormatted: p.endFormatted,
      rangeFormatted: p.rangeFormatted,
      streamUrl: "/api/jobs/" + job.id + "/parts/" + encodeURIComponent(p.filename),
      downloadUrl: "/api/jobs/" + job.id + "/parts/" + encodeURIComponent(p.filename) + "?download=1",
    })),
    zipUrl: "/api/jobs/" + job.id + "/zip",
  };
}

async function streamZip(res, job) {
  const jobDir = path.join(JOBS_DIR, job.id);
  const parts = (job.parts || []).filter((p) => fs.existsSync(path.join(jobDir, p.filename)));
  if (parts.length === 0) return sendJson(res, 404, { error: "Tidak ada file part untuk di-ZIP." });

  const entries = [];
  for (const p of parts) {
    const abs = path.join(jobDir, p.filename);
    const stat = fs.statSync(abs);
    const crc = await crc32File(abs);
    const nameBuf = Buffer.from(p.filename, "utf8");
    entries.push({ abs, nameBuf, size: stat.size, crc, offset: 0 });
  }

  const zipName = "urus-potong-" + slugify(job.title || job.id, 36) + ".zip";
  res.writeHead(200, {
    "Content-Type": "application/zip",
    "Content-Disposition": "attachment; filename=\"" + zipName + "\"",
    "Cache-Control": "no-store",
  });

  let offset = 0;
  for (const e of entries) {
    e.offset = offset;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(0, 8);
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(e.crc, 14);
    lh.writeUInt32LE(e.size, 18);
    lh.writeUInt32LE(e.size, 22);
    lh.writeUInt16LE(e.nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    res.write(lh);
    res.write(e.nameBuf);
    offset += 30 + e.nameBuf.length;
    await new Promise((resolve, reject) => {
      const rs = fs.createReadStream(e.abs);
      rs.on("data", (chunk) => { offset += chunk.length; if (!res.write(chunk)) rs.pause(); });
      res.on("drain", () => rs.resume());
      rs.on("end", resolve);
      rs.on("error", reject);
    });
  }

  const cdStart = offset;
  let cdSize = 0;
  for (const e of entries) {
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(e.crc, 16);
    cd.writeUInt32LE(e.size, 20);
    cd.writeUInt32LE(e.size, 24);
    cd.writeUInt16LE(e.nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(e.offset, 42);
    res.write(cd);
    res.write(e.nameBuf);
    cdSize += 46 + e.nameBuf.length;
  }

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(cdStart, 16);
  eocd.writeUInt16LE(0, 20);
  res.end(eocd);
}


const PUBLIC_BASE_URL = (process.env.URUS_POTONG_PUBLIC_URL || "https://potong-api.sabaksentral.com").replace(/\/$/, "");

function serializeJobForMcp(job) {
  const base = serializeJob(job);
  const jobDir = path.join(JOBS_DIR, job.id);
  return {
    ...base,
    jobDir,
    publicZipUrl: PUBLIC_BASE_URL + base.zipUrl,
    parts: (base.parts || []).map((p) => ({
      ...p,
      localPath: path.join(jobDir, p.filename),
      publicStreamUrl: PUBLIC_BASE_URL + p.streamUrl,
      publicDownloadUrl: PUBLIC_BASE_URL + p.downloadUrl,
    })),
  };
}

function startYouTubeSplitJob({ url, segmentSeconds, quality, title, channel, thumbnail, durationSec }) {
  const jobId = "job-" + Date.now() + "-" + crypto.randomBytes(3).toString("hex");
  const jobDir = path.join(JOBS_DIR, jobId);
  const job = {
    id: jobId,
    sourceType: "youtube",
    url,
    title: title || "Memuat info YouTube...",
    channel: channel || "",
    thumbnail: thumbnail || "",
    durationSec: Number(durationSec) || 0,
    segmentSeconds,
    quality,
    status: "processing",
    stage: "info",
    percent: 5,
    message: "Menyiapkan pemotongan YouTube...",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    parts: [],
    error: null,
  };
  saveJob(job);

  const promise = downloadAndSplitYouTube({
    url,
    segmentSeconds,
    quality,
    outputDir: jobDir,
    onProgress: (p) => {
      job.stage = p.stage;
      job.percent = p.percent;
      job.message = p.message;
      job.updatedAt = new Date().toISOString();
      saveJob(job);
    },
  })
    .then((manifest) => {
      job.title = manifest.title;
      job.channel = manifest.channel;
      job.thumbnail = manifest.thumbnail;
      job.videoId = manifest.videoId;
      job.durationSec = manifest.durationSec;
      job.durationFormatted = manifest.durationFormatted;
      job.parts = manifest.parts;
      job.partCount = manifest.partCount;
      job.totalSizeBytes = manifest.totalSizeBytes;
      job.status = "done"; job.doneAt = new Date().toISOString(); autoDelete.arm(job);
      job.stage = "done";
      job.percent = 100;
      job.message = "Selesai! " + manifest.partCount + " part siap diunduh.";
      job.updatedAt = new Date().toISOString();
      saveJob(job);
      return job;
    })
    .catch((err) => {
      job.status = "error";
      job.stage = "error";
      job.error = err.message;
      job.message = "Gagal: " + err.message;
      job.updatedAt = new Date().toISOString();
      saveJob(job);
      return job;
    });

  return { jobId, job, promise };
}

const MCP_SERVER_INFO = {
  name: "urus-potong-mcp",
  version: "1.0.0",
};

const MCP_TOOLS = [
  {
    name: "urus_potong_info",
    description: "Ambil metadata video YouTube (judul, channel, durasi, thumbnail, dan estimasi daftar Part 1..N sesuai durasi potong).",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL video YouTube publik." },
        segmentSeconds: { type: "number", description: "Durasi tiap part dalam detik (default 300 = 5 menit)." },
      },
      required: ["url"],
    },
  },
  {
    name: "urus_potong_split",
    description: "Mulai unduh & potong video YouTube otomatis FULL per N menit sampai detik terakhir (hapus file video utuh otomatis, pakai yt-dlp paralel + ffmpeg -c copy tanpa re-encode).",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL video YouTube publik." },
        menit: { type: "number", description: "Durasi tiap part dalam menit (contoh: 2, 3, 4, 5; default 5)." },
        resolusi: { type: "string", enum: ["360p", "480p", "720p", "1080p", "best"], description: "Resolusi video (default 720p)." },
        wait: { type: "boolean", description: "Jika true, tunggu hingga pemotongan selesai sebelum membalas (default false)." },
      },
      required: ["url"],
    },
  },
  {
    name: "urus_potong_status",
    description: "Cek progress dan daftar part hasil pemotongan (Part 1..N, path lokal CPU Box, URL download publik, ukuran, durasi) untuk satu job_id.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string", description: "ID job pemotongan dari urus_potong_split." },
      },
      required: ["job_id"],
    },
  },
  {
    name: "urus_potong_list",
    description: "Tampilkan daftar job pemotongan terbaru di worker Urus Potong.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Jumlah maksimal job yang ditampilkan (default 20)." },
      },
    },
  },
  {
    name: "urus_potong_delete",
    description: "Hapus satu job pemotongan beserta seluruh file part-nya dari disk CPU Box.",
    inputSchema: {
      type: "object",
      properties: {
        job_id: { type: "string", description: "ID job pemotongan yang akan dihapus." },
      },
      required: ["job_id"],
    },
  },
];

async function executeMcpTool(name, args = {}) {
  if (name === "urus_potong_info") {
    const url = String(args.url || "").trim();
    if (!url) throw new Error("Parameter 'url' wajib diisi.");
    const segmentSeconds = Math.max(5, Math.floor(Number(args.segmentSeconds) || 300));
    const info = await getVideoInfo(url);
    const plannedParts = planSegments(info.duration, segmentSeconds);
    return {
      ok: true,
      info,
      segmentSeconds,
      plannedPartCount: plannedParts.length,
      plannedParts,
    };
  }

  if (name === "urus_potong_split") {
    const url = String(args.url || "").trim();
    if (!url) throw new Error("Parameter 'url' wajib diisi.");
    const menit = Number(args.menit) > 0 ? Number(args.menit) : 5;
    const segmentSeconds = Math.max(5, Math.round(menit * 60));
    const rawQ = String(args.resolusi || "720p").toLowerCase().replace(/p$/, "");
    const quality = ["360", "480", "720", "1080", "best"].includes(rawQ) ? rawQ : "720";
    const wait = Boolean(args.wait);
    const { jobId, job, promise } = startYouTubeSplitJob({ url, segmentSeconds, quality });
    if (wait) {
      const doneJob = await promise;
      return { ok: doneJob.status === "done", job_id: jobId, job: serializeJobForMcp(doneJob) };
    }
    return {
      ok: true,
      job_id: jobId,
      status: job.status,
      message: "Job pemotongan dimulai. Gunakan urus_potong_status dengan job_id ini untuk memantau progress & daftar part.",
      job: serializeJobForMcp(job),
    };
  }

  if (name === "urus_potong_status") {
    const jobId = String(args.job_id || "").trim();
    if (!jobId) throw new Error("Parameter 'job_id' wajib diisi.");
    const job = jobs.get(jobId);
    if (!job) throw new Error("Job tidak ditemukan: " + jobId);
    return { ok: true, job: serializeJobForMcp(job) };
  }

  if (name === "urus_potong_list") {
    const limit = Math.max(1, Math.min(100, Math.floor(Number(args.limit) || 20)));
    const list = [...jobs.values()]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit)
      .map(serializeJobForMcp);
    return { ok: true, count: list.length, total: jobs.size, jobs: list };
  }

  if (name === "urus_potong_delete") {
    const jobId = String(args.job_id || "").trim();
    if (!jobId) throw new Error("Parameter 'job_id' wajib diisi.");
    const job = jobs.get(jobId);
    if (!job) throw new Error("Job tidak ditemukan: " + jobId);
    autoDelete.deleteJob(job.id);
    jobs.delete(job.id);
    return { ok: true, deleted_job_id: jobId, message: "Job dan seluruh file part berhasil dihapus." };
  }

  throw new Error("Tool MCP tidak dikenal: " + name);
}

async function handleMcpRpcMessage(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
    return { jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" } };
  }
  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }
  if (method === "ping") {
    return isNotification ? null : { jsonrpc: "2.0", id, result: {} };
  }
  if (method === "initialize") {
    const requestedVersion = typeof params?.protocolVersion === "string" ? params.protocolVersion : "2025-03-26";
    const protocolVersion = ["2024-11-05", "2025-03-26"].includes(requestedVersion) ? requestedVersion : "2025-03-26";
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: MCP_SERVER_INFO,
        instructions: "MCP server Urus Potong untuk cek metadata YouTube dan potong video YouTube otomatis FULL per N menit sampai detik terakhir (hapus file utuh otomatis).",
      },
    };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } };
  }
  if (method === "tools/call") {
    const toolName = String(params?.name || "");
    const toolArgs = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};
    try {
      const result = await executeMcpTool(toolName, toolArgs);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
        },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [{ type: "text", text: "Error: " + (err?.message || String(err)) }],
        },
      };
    }
  }
  if (isNotification) return null;
  return { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found: " + String(method) } };
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }

  const parsed = new URL(req.url || "/", "http://127.0.0.1");
  const pathname = parsed.pathname;

  if (API_KEY && pathname !== "/health") {
    const key = req.headers["x-api-key"] || parsed.searchParams.get("key") || "";
    if (key !== API_KEY) return sendJson(res, 401, { error: "API key tidak valid." });
  }

  try {
    if (req.method === "GET" && pathname === "/health") {
      const bins = findBinaries();
      const activeJobs = [...jobs.values()].filter((j) => j.status === "processing").length;
      return sendJson(res, 200, {
        ok: true,
        service: "urus-potong-worker",
        ytDlp: Boolean(bins.ytdlp),
        ffmpeg: Boolean(bins.ffmpeg),
        ffprobe: Boolean(bins.ffprobe),
        activeJobs,
        totalJobs: jobs.size,
        timestamp: new Date().toISOString(),
      });
    }

    if (pathname === "/mcp") {
      if (req.method === "GET") {
        return sendJson(res, 200, {
          ok: true,
          protocol: "mcp-streamable-http",
          protocolVersions: ["2024-11-05", "2025-03-26"],
          serverInfo: MCP_SERVER_INFO,
          endpoint: PUBLIC_BASE_URL + "/mcp",
          tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
        });
      }
      if (req.method === "POST") {
        const body = await readJsonBody(req);
        if (Array.isArray(body)) {
          const responses = [];
          for (const item of body) {
            const r = await handleMcpRpcMessage(item);
            if (r) responses.push(r);
          }
          if (responses.length === 0) { res.writeHead(202); res.end(); return; }
          return sendJson(res, 200, responses);
        }
        const r = await handleMcpRpcMessage(body);
        if (!r) { res.writeHead(202); res.end(); return; }
        return sendJson(res, 200, r);
      }
      return sendJson(res, 405, { error: "Method not allowed on /mcp" });
    }

    // Kelola Cookies YouTube — respons hanya status, TIDAK PERNAH isi cookie.
    if (pathname === "/api/cookies/status" || pathname === "/api/cookies") {
      res.setHeader("Cache-Control", "no-store");
      if (req.method === "GET" && pathname === "/api/cookies/status") {
        return sendJson(res, 200, getCookiesStatus());
      }
      if (req.method === "POST" && pathname === "/api/cookies") {
        let body;
        try { body = await readJsonBody(req, 2 * 1024 * 1024); }
        catch { return sendJson(res, 400, { ok: false, error: "Body JSON tidak valid atau terlalu besar." }); }
        const raw = typeof body.raw === "string" ? body.raw : "";
        try {
          const result = saveCookiesFromRaw(raw);
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err?.message || "Cookies tidak valid.", ...getCookiesStatus() , ok: false });
        }
      }
      if (req.method === "DELETE" && pathname === "/api/cookies") {
        return sendJson(res, 200, deleteCookiesFile());
      }
      return sendJson(res, 405, { ok: false, error: "Method tidak diizinkan." });
    }

    if (req.method === "POST" && pathname === "/api/info") {
      const body = await readJsonBody(req);
      const url = String(body.url || "").trim();
      const segmentSeconds = Math.max(5, Math.floor(Number(body.segmentSeconds) || 300));
      const info = await getVideoInfo(url);
      const plannedParts = planSegments(info.duration, segmentSeconds);
      return sendJson(res, 200, { ok: true, info, segmentSeconds, plannedParts });
    }

    if (req.method === "POST" && pathname === "/api/split") {
      const body = await readJsonBody(req);
      const url = String(body.url || "").trim();
      const segmentSeconds = Math.max(5, Math.floor(Number(body.segmentSeconds) || 300));
      const rawQ = String(body.resolution || body.quality || "720").toLowerCase().replace(/p$/, ""); const quality = ["360", "480", "720", "1080", "best"].includes(rawQ) ? rawQ : "720";
      const jobId = "job-" + Date.now() + "-" + crypto.randomBytes(3).toString("hex");
      const jobDir = path.join(JOBS_DIR, jobId);
      const job = {
        id: jobId,
        sourceType: "youtube",
        url,
        title: body.title || "Memuat info YouTube...",
        channel: body.channel || "",
        thumbnail: body.thumbnail || "",
        durationSec: Number(body.durationSec) || 0,
        segmentSeconds,
        quality,
        status: "processing",
        stage: "info",
        percent: 5,
        message: "Menyiapkan pemotongan YouTube...",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        parts: [],
        error: null,
      };
      saveJob(job);

      downloadAndSplitYouTube({
        url,
        segmentSeconds,
        quality,
        outputDir: jobDir,
        onProgress: (p) => {
          job.stage = p.stage;
          job.percent = p.percent;
          job.message = p.message;
          job.updatedAt = new Date().toISOString();
          saveJob(job);
        },
      })
        .then((manifest) => {
          job.title = manifest.title;
          job.channel = manifest.channel;
          job.thumbnail = manifest.thumbnail;
          job.videoId = manifest.videoId;
          job.durationSec = manifest.durationSec;
          job.durationFormatted = manifest.durationFormatted;
          job.parts = manifest.parts;
          job.partCount = manifest.partCount;
          job.totalSizeBytes = manifest.totalSizeBytes;
          job.status = "done"; job.doneAt = new Date().toISOString(); autoDelete.arm(job);
          job.stage = "done";
          job.percent = 100;
          job.message = "Selesai! " + manifest.partCount + " part siap diunduh.";
          job.updatedAt = new Date().toISOString();
          saveJob(job);
        })
        .catch((err) => {
          job.status = "error";
          job.stage = "error";
          job.error = err.message;
          job.message = "Gagal: " + err.message;
          job.updatedAt = new Date().toISOString();
          saveJob(job);
        });

      return sendJson(res, 202, { ok: true, jobId, job: serializeJob(job) });
    }

    if (req.method === "POST" && pathname === "/api/split-upload") {
      const rawName = decodeURIComponent(String(req.headers["x-file-name"] || parsed.searchParams.get("filename") || "video.mp4"));
      const segmentSeconds = Math.max(5, Math.floor(Number(req.headers["x-segment-seconds"] || parsed.searchParams.get("segmentSeconds") || 300)));
      const ext = path.extname(rawName) || ".mp4";
      const jobId = "up-" + Date.now() + "-" + crypto.randomBytes(3).toString("hex");
      const jobDir = path.join(JOBS_DIR, jobId);
      fs.mkdirSync(jobDir, { recursive: true });
      const inputPath = path.join(jobDir, "upload" + ext);

      await new Promise((resolve, reject) => {
        const ws = fs.createWriteStream(inputPath);
        req.pipe(ws);
        ws.on("finish", resolve);
        ws.on("error", reject);
        req.on("error", reject);
      });

      const durationSec = await probeDuration(inputPath);
      const job = {
        id: jobId,
        sourceType: "upload",
        url: "",
        title: path.basename(rawName, ext),
        channel: "Upload Lokal",
        thumbnail: "",
        durationSec,
        durationFormatted: formatTime(durationSec),
        segmentSeconds,
        status: "processing",
        stage: "splitting",
        percent: 65,
        message: "Memotong video lokal per " + formatTime(segmentSeconds) + "...",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        parts: [],
        error: null,
      };
      saveJob(job);

      splitVideoFile({
        inputPath,
        outputDir: jobDir,
        segmentSeconds,
        onProgress: (p) => {
          job.stage = p.stage;
          job.percent = p.percent;
          job.message = p.message;
          job.updatedAt = new Date().toISOString();
          saveJob(job);
        },
      })
        .then(({ parts }) => {
          try { fs.unlinkSync(inputPath); } catch {}
          job.parts = parts;
          job.partCount = parts.length;
          job.totalSizeBytes = parts.reduce((a, p) => a + p.sizeBytes, 0);
          job.status = "done"; job.doneAt = new Date().toISOString(); autoDelete.arm(job);
          job.stage = "done";
          job.percent = 100;
          job.message = "Selesai! " + parts.length + " part siap diunduh.";
          job.updatedAt = new Date().toISOString();
          saveJob(job);
        })
        .catch((err) => {
          job.status = "error";
          job.stage = "error";
          job.error = err.message;
          job.message = "Gagal: " + err.message;
          job.updatedAt = new Date().toISOString();
          saveJob(job);
        });

      return sendJson(res, 202, { ok: true, jobId, job: serializeJob(job) });
    }

    if (req.method === "GET" && pathname === "/api/jobs") {
      const list = [...jobs.values()]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(serializeJob);
      return sendJson(res, 200, { ok: true, jobs: list });
    }

    if (req.method === "DELETE" && pathname === "/api/jobs") {
      let deleted = 0;
      for (const [id, job] of [...jobs.entries()]) {
        if (job.status === "processing") continue;
        autoDelete.deleteJob(id);
        jobs.delete(id);
        deleted++;
      }
      return sendJson(res, 200, { ok: true, deleted });
    }

    const jobMatch = pathname.match(/^\/api\/jobs\/([a-zA-Z0-9_-]+)$/);
    if (jobMatch) {
      const job = jobs.get(jobMatch[1]);
      if (!job) return sendJson(res, 404, { error: "Job tidak ditemukan." });
      if (req.method === "GET") return sendJson(res, 200, { ok: true, job: serializeJob(job) });
      if (req.method === "DELETE") {
        autoDelete.deleteJob(job.id);
        jobs.delete(job.id);
        return sendJson(res, 200, { ok: true, deletedId: job.id });
      }
    }

    const partMatch = pathname.match(/^\/api\/jobs\/([a-zA-Z0-9_-]+)\/parts\/([a-zA-Z0-9._-]+)$/);
    if (req.method === "GET" && partMatch) {
      const job = jobs.get(partMatch[1]);
      if (!job) return sendJson(res, 404, { error: "Job tidak ditemukan." });
      const safeFile = path.basename(partMatch[2]);
      const filePath = path.join(JOBS_DIR, job.id, safeFile);
      if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: "File part tidak ditemukan." });
      const stat = fs.statSync(filePath);
      const isDownload = parsed.searchParams.get("download") === "1";
      let sentEnd = stat.size - 1;
      // Hanya unduhan sungguhan (?download=1) yang menjeda timer & memicu hapus; stream/pratinjau tidak.
      if (isDownload && autoDelete.beginTransfer(job.id)) {
        res.once("close", () => autoDelete.endTransfer(job.id, {
          completed: res.writableFinished && (res.statusCode === 200 || sentEnd === stat.size - 1),
          filename: safeFile,
        }));
      }
      const headers = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes" };
      if (isDownload) headers["Content-Disposition"] = "attachment; filename=\"" + slugify(job.title || "video", 28) + "-" + safeFile + "\"";

      const range = req.headers.range;
      if (range) {
        const m = range.match(/bytes=(\d*)-(\d*)/);
        const start = m && m[1] ? parseInt(m[1], 10) : 0;
        const end = m && m[2] ? Math.min(parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
        headers["Content-Range"] = "bytes " + start + "-" + end + "/" + stat.size;
        headers["Content-Length"] = end - start + 1;
        sentEnd = end;
        res.writeHead(206, headers);
        pipeFile(res, fs.createReadStream(filePath, { start, end }));
      } else {
        headers["Content-Length"] = stat.size;
        res.writeHead(200, headers);
        pipeFile(res, fs.createReadStream(filePath));
      }
      return;
    }

    const zipMatch = pathname.match(/^\/api\/jobs\/([a-zA-Z0-9_-]+)\/zip$/);
    if (req.method === "GET" && zipMatch) {
      const job = jobs.get(zipMatch[1]);
      if (!job) return sendJson(res, 404, { error: "Job tidak ditemukan." });
      if (autoDelete.beginTransfer(job.id)) {
        res.once("close", () => autoDelete.endTransfer(job.id, { completed: res.writableFinished && res.statusCode === 200 }));
      }
      return await streamZip(res, job);
    }

    return sendJson(res, 404, { error: "Endpoint tidak ditemukan." });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || "Terjadi kesalahan pada worker." });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("Urus Potong Worker listening on http://127.0.0.1:" + PORT);
});