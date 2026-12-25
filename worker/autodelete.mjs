import fs from "node:fs";
import path from "node:path";

// Auto-Hapus 1 Menit: job "done" yang tidak diunduh dalam 60 detik dihapus otomatis
// (folder file + job.json + entri memori). Unduhan sungguhan (ZIP / part ?download=1)
// menjeda timer saat transfer, lalu menghapus segera setelah respons selesai terkirim.
export const AUTO_DELETE_MS = 60 * 1000;

export function createAutoDelete({
  jobs,
  jobsDir,
  delayMs = AUTO_DELETE_MS,
  now = Date.now,
  persist = () => {},
  onDelete = () => {},
}) {
  const timers = new Map(); // jobId -> Timeout
  const active = new Map(); // jobId -> jumlah transfer unduhan aktif
  const pendingParts = new Map(); // jobId -> Set<filename> part yang selesai terkirim
  const fullyDelivered = new Set(); // jobId yang ZIP-nya selesai terkirim

  function clearTimer(id) {
    const t = timers.get(id);
    if (t) clearTimeout(t);
    timers.delete(id);
  }

  function rm(target) {
    try { fs.rmSync(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch {}
  }

  function deleteJob(id) {
    clearTimer(id);
    active.delete(id);
    pendingParts.delete(id);
    fullyDelivered.delete(id);
    rm(path.join(jobsDir, id));
    const existed = jobs.delete(id);
    if (existed) onDelete(id);
    return existed;
  }

  function arm(job, ms = delayMs) {
    if (!job || jobs.get(job.id) !== job) return false;
    clearTimer(job.id);
    if ((active.get(job.id) || 0) > 0) {
      job.autoDeleteAt = null; // dijeda selama transfer
      return false;
    }
    const t = now();
    if (!job.doneAt) job.doneAt = new Date(t).toISOString();
    job.autoDeleteAt = new Date(t + ms).toISOString();
    const timer = setTimeout(() => {
      timers.delete(job.id);
      if (!jobs.has(job.id) || (active.get(job.id) || 0) > 0) return;
      deleteJob(job.id);
    }, ms);
    if (typeof timer.unref === "function") timer.unref();
    timers.set(job.id, timer);
    persist(job);
    return true;
  }

  // Dipakai saat worker dimuat ulang: lanjutkan sisa waktu dari autoDeleteAt.
  function armFromRecord(job) {
    if (!job || job.status !== "done" || !job.doneAt) return false;
    const deadline = job.autoDeleteAt ? Date.parse(job.autoDeleteAt) : NaN;
    const remaining = Number.isFinite(deadline) ? Math.max(0, deadline - now()) : delayMs;
    return arm(job, remaining);
  }

  function beginTransfer(id) {
    const job = jobs.get(id);
    if (!job) return false;
    active.set(id, (active.get(id) || 0) + 1);
    clearTimer(id);
    job.autoDeleteAt = null;
    return true;
  }

  function endTransfer(id, { completed = false, filename = null } = {}) {
    if (!jobs.has(id)) { active.delete(id); return; }
    const left = Math.max(0, (active.get(id) || 0) - 1);
    if (left === 0) active.delete(id); else active.set(id, left);
    if (completed) {
      if (filename) {
        if (!pendingParts.has(id)) pendingParts.set(id, new Set());
        pendingParts.get(id).add(filename);
      } else {
        fullyDelivered.add(id);
      }
    }
    if (left === 0) setImmediate(() => settle(id));
  }

  function settle(id) {
    const job = jobs.get(id);
    if (!job || (active.get(id) || 0) > 0) return;
    if (fullyDelivered.has(id)) { deleteJob(id); return; }
    const files = pendingParts.get(id);
    pendingParts.delete(id);
    if (files && files.size > 0) {
      job.deliveredParts = [...(job.deliveredParts || []), ...files];
      for (const f of files) rm(path.join(jobsDir, id, path.basename(f)));
      job.parts = (job.parts || []).filter((p) => !files.has(p.filename));
      job.totalSizeBytes = job.parts.reduce((a, p) => a + (p.sizeBytes || 0), 0);
      if (job.parts.length === 0) { deleteJob(id); return; }
    }
    arm(job); // mulai ulang hitung mundur 60 detik untuk sisa part
  }

  function info(job) {
    const deadline = job.autoDeleteAt ? Date.parse(job.autoDeleteAt) : NaN;
    return {
      autoDeleteInMs: Number.isFinite(deadline) ? Math.max(0, deadline - now()) : null,
      transferActive: (active.get(job.id) || 0) > 0,
    };
  }

  function dispose() {
    for (const id of [...timers.keys()]) clearTimer(id);
  }

  return { arm, armFromRecord, beginTransfer, endTransfer, deleteJob, info, dispose, delayMs };
}
