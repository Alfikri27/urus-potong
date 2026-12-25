import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createAutoDelete, AUTO_DELETE_MS } from "./autodelete.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function setup(delayMs = 80, partNames = ["part-1.mp4", "part-2.mp4"]) {
  const jobsDir = fs.mkdtempSync(path.join(os.tmpdir(), "up-autodelete-"));
  const jobs = new Map();
  const id = "job-test-1";
  const dir = path.join(jobsDir, id);
  fs.mkdirSync(dir, { recursive: true });
  for (const n of partNames) fs.writeFileSync(path.join(dir, n), "x");
  const job = {
    id,
    status: "done",
    parts: partNames.map((n, i) => ({ index: i + 1, filename: n, sizeBytes: 1 })),
  };
  fs.writeFileSync(path.join(dir, "job.json"), JSON.stringify(job));
  jobs.set(id, job);
  const ad = createAutoDelete({ jobs, jobsDir, delayMs });
  return { jobsDir, jobs, id, dir, job, ad, cleanup: () => { ad.dispose(); fs.rmSync(jobsDir, { recursive: true, force: true }); } };
}

test("konstanta default 60 detik", () => {
  assert.equal(AUTO_DELETE_MS, 60000);
});

test("arm menyimpan doneAt/autoDeleteAt dan info menghitung sisa waktu", () => {
  const s = setup(5000);
  try {
    assert.ok(s.ad.arm(s.job));
    assert.ok(s.job.doneAt);
    assert.ok(s.job.autoDeleteAt);
    const info = s.ad.info(s.job);
    assert.ok(info.autoDeleteInMs > 0 && info.autoDeleteInMs <= 5000);
    assert.equal(info.transferActive, false);
  } finally { s.cleanup(); }
});

test("timeout tanpa unduhan menghapus folder dan data job", async () => {
  const s = setup(60);
  try {
    s.ad.arm(s.job);
    await wait(200);
    assert.equal(s.jobs.has(s.id), false);
    assert.equal(fs.existsSync(s.dir), false);
  } finally { s.cleanup(); }
});

test("transfer aktif menjeda timer; transfer terputus memulai ulang hitung mundur", async () => {
  const s = setup(60);
  try {
    s.ad.arm(s.job);
    s.ad.beginTransfer(s.id);
    assert.equal(s.job.autoDeleteAt, null);
    assert.equal(s.ad.info(s.job).transferActive, true);
    await wait(200);
    assert.equal(s.jobs.has(s.id), true, "tidak boleh dihapus saat transfer");
    s.ad.endTransfer(s.id, { completed: false, filename: "part-1.mp4" });
    await wait(20);
    assert.ok(s.job.autoDeleteAt, "hitung mundur mulai lagi");
    assert.equal(fs.existsSync(path.join(s.dir, "part-1.mp4")), true, "file tetap ada");
    await wait(200);
    assert.equal(s.jobs.has(s.id), false);
    assert.equal(fs.existsSync(s.dir), false);
  } finally { s.cleanup(); }
});

test("ZIP selesai terkirim menghapus seluruh job", async () => {
  const s = setup(5000);
  try {
    s.ad.arm(s.job);
    s.ad.beginTransfer(s.id);
    s.ad.endTransfer(s.id, { completed: true });
    await wait(50);
    assert.equal(s.jobs.has(s.id), false);
    assert.equal(fs.existsSync(s.dir), false);
  } finally { s.cleanup(); }
});

test("part selesai terkirim: hapus part itu, sisa part mulai hitung mundur lagi", async () => {
  const s = setup(100);
  try {
    s.ad.arm(s.job);
    s.ad.beginTransfer(s.id);
    s.ad.endTransfer(s.id, { completed: true, filename: "part-1.mp4" });
    await wait(40);
    assert.equal(fs.existsSync(path.join(s.dir, "part-1.mp4")), false);
    assert.equal(fs.existsSync(path.join(s.dir, "part-2.mp4")), true);
    assert.deepEqual(s.job.parts.map((p) => p.filename), ["part-2.mp4"]);
    assert.deepEqual(s.job.deliveredParts, ["part-1.mp4"]);
    assert.ok(s.job.autoDeleteAt, "timer baru untuk sisa part");
    await wait(250);
    assert.equal(s.jobs.has(s.id), false, "sisa part tidak diunduh => seluruh job dihapus");
    assert.equal(fs.existsSync(s.dir), false);
  } finally { s.cleanup(); }
});

test("semua part terkirim menghapus seluruh job", async () => {
  const s = setup(5000);
  try {
    s.ad.arm(s.job);
    for (const f of ["part-1.mp4", "part-2.mp4"]) {
      s.ad.beginTransfer(s.id);
      s.ad.endTransfer(s.id, { completed: true, filename: f });
      await wait(40);
    }
    assert.equal(s.jobs.has(s.id), false);
    assert.equal(fs.existsSync(s.dir), false);
  } finally { s.cleanup(); }
});

test("unduhan bersamaan: penghapusan menunggu semua transfer selesai", async () => {
  const s = setup(5000);
  try {
    s.ad.arm(s.job);
    s.ad.beginTransfer(s.id);
    s.ad.beginTransfer(s.id);
    s.ad.endTransfer(s.id, { completed: true, filename: "part-1.mp4" });
    await wait(40);
    assert.equal(fs.existsSync(path.join(s.dir, "part-1.mp4")), true, "masih ada transfer lain");
    s.ad.endTransfer(s.id, { completed: false, filename: "part-2.mp4" });
    await wait(40);
    assert.equal(fs.existsSync(path.join(s.dir, "part-1.mp4")), false);
    assert.equal(s.jobs.has(s.id), true);
  } finally { s.cleanup(); }
});

test("deleteJob manual membatalkan timer dan menghapus semuanya", async () => {
  const s = setup(60);
  try {
    s.ad.arm(s.job);
    assert.equal(s.ad.deleteJob(s.id), true);
    assert.equal(s.jobs.has(s.id), false);
    assert.equal(fs.existsSync(s.dir), false);
    assert.equal(s.ad.deleteJob(s.id), false);
  } finally { s.cleanup(); }
});

test("armFromRecord melanjutkan sisa waktu; job lama tanpa doneAt tidak disentuh", async () => {
  const s = setup(5000);
  try {
    s.job.doneAt = new Date().toISOString();
    s.job.autoDeleteAt = new Date(Date.now() - 1000).toISOString(); // sudah lewat
    assert.ok(s.ad.armFromRecord(s.job));
    await wait(80);
    assert.equal(s.jobs.has(s.id), false);
  } finally { s.cleanup(); }
  const legacy = setup(50);
  try {
    assert.equal(legacy.ad.armFromRecord(legacy.job), false);
    await wait(120);
    assert.equal(legacy.jobs.has(legacy.id), true);
  } finally { legacy.cleanup(); }
});
