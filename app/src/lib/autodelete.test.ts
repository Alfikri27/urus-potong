import test from "node:test";
import assert from "node:assert/strict";
import {
  autoDeleteView,
  computeDeadline,
  countdownText,
  formatCountdown,
  remainingMs,
} from "./autodelete";
import type { JobRecord } from "./types";

function job(over: Partial<JobRecord> = {}): JobRecord {
  return {
    id: "job-1",
    sourceType: "youtube",
    title: "t",
    durationSec: 10,
    segmentSeconds: 5,
    status: "done",
    stage: "done",
    percent: 100,
    message: "",
    createdAt: new Date().toISOString(),
    parts: [],
    zipUrl: "/zip",
    doneAt: new Date().toISOString(),
    autoDeleteInMs: 60000,
    ...over,
  };
}

test("formatCountdown MM:SS dari 01:00 sampai 00:00", () => {
  assert.equal(formatCountdown(60000), "01:00");
  assert.equal(formatCountdown(59000), "00:59");
  assert.equal(formatCountdown(59001), "01:00");
  assert.equal(formatCountdown(1), "00:01");
  assert.equal(formatCountdown(0), "00:00");
  assert.equal(formatCountdown(-500), "00:00");
  assert.equal(formatCountdown(Number.NaN), "00:00");
});

test("remainingMs tidak negatif", () => {
  assert.equal(remainingMs(1000, 400), 600);
  assert.equal(remainingMs(1000, 5000), 0);
});

test("computeDeadline memakai sisa waktu worker", () => {
  assert.equal(computeDeadline(job({ autoDeleteInMs: 42000 }), 1000), 43000);
  assert.equal(computeDeadline(job({ autoDeleteInMs: null }), 1000), null);
  assert.equal(computeDeadline(job({ doneAt: undefined }), 1000), null);
  assert.equal(computeDeadline(job({ status: "processing" }), 1000), null);
  assert.equal(computeDeadline(null, 1000), null);
});

test("autoDeleteView", () => {
  assert.equal(autoDeleteView(job(), 5), "counting");
  assert.equal(autoDeleteView(job(), null), "paused");
  assert.equal(autoDeleteView(job({ doneAt: undefined }), null), "hidden");
});

test("countdownText", () => {
  assert.equal(
    countdownText(59000, 0),
    "Unduh dalam 00:59 sebelum file & data dihapus otomatis"
  );
  assert.match(countdownText(30000, 2), /sisa 2 part/);
});
