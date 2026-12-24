import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatBytes,
  formatDurationLabel,
  formatTime,
  normalizeWorkerUrl,
  parseYouTubeId,
  planSegments,
} from "./segments";

describe("parseYouTubeId", () => {
  it("parses standard youtube.com/watch?v=... URLs", () => {
    assert.equal(parseYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
    assert.equal(
      parseYouTubeId("https://youtube.com/watch?list=PL12345&v=AbCdEfGhI_1&t=42s"),
      "AbCdEfGhI_1"
    );
    assert.equal(parseYouTubeId("https://m.youtube.com/watch?v=1234567890A"), "1234567890A");
  });

  it("parses youtu.be short links", () => {
    assert.equal(parseYouTubeId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
    assert.equal(parseYouTubeId("https://youtu.be/dQw4w9WgXcQ?si=abc123&t=90"), "dQw4w9WgXcQ");
  });

  it("parses youtube.com/shorts/... links", () => {
    assert.equal(parseYouTubeId("https://www.youtube.com/shorts/xYz_123-AbC"), "xYz_123-AbC");
    assert.equal(parseYouTubeId("https://youtube.com/shorts/xYz_123-AbC?feature=share"), "xYz_123-AbC");
  });

  it("parses youtube.com/live/... and embed links", () => {
    assert.equal(parseYouTubeId("https://www.youtube.com/live/LiveId12345"), "LiveId12345");
    assert.equal(parseYouTubeId("https://www.youtube.com/live/LiveId12345?si=xyz"), "LiveId12345");
    assert.equal(parseYouTubeId("https://www.youtube.com/embed/Emb3d_Id-01"), "Emb3d_Id-01");
  });

  it("returns null for invalid or empty inputs", () => {
    assert.equal(parseYouTubeId(""), null);
    assert.equal(parseYouTubeId("   "), null);
    assert.equal(parseYouTubeId("https://example.com/watch?v=dQw4w9WgXcQ"), null);
    assert.equal(parseYouTubeId("https://www.youtube.com/watch?v=short"), null);
    assert.equal(parseYouTubeId("not-a-url"), null);
  });
});

describe("planSegments", () => {
  it("supports all quick durations (1, 2, 3, 4, 5, 10 minutes) accurately", () => {
    const durationSec = 3600; // 60 minutes
    const cases: Array<[number, number]> = [
      [60, 60],
      [120, 30],
      [180, 20],
      [240, 15],
      [300, 12],
      [600, 6],
    ];

    for (const [segSec, expectedParts] of cases) {
      const parts = planSegments(durationSec, segSec);
      assert.equal(parts.length, expectedParts);
      assert.equal(parts[0].startSec, 0);
      assert.equal(parts[0].endSec, segSec);
      assert.equal(parts[0].fullLabel, `Part 1 dari ${expectedParts}`);
      assert.equal(parts[parts.length - 1].endSec, durationSec);
      assert.equal(parts[parts.length - 1].fullLabel, `Part ${expectedParts} dari ${expectedParts}`);
      assert.equal(parts[parts.length - 1].isRemainder, false);
    }
  });

  it("cuts FULL up to the last second with NO part count limit", () => {
    // 5 hours (18,000 seconds) cut per 1 minute -> 300 parts, no arbitrary cap
    const parts = planSegments(18000, 60);
    assert.equal(parts.length, 300);
    assert.equal(parts[0].rangeFormatted, "00:00–01:00");
    assert.equal(parts[299].fullLabel, "Part 300 dari 300");
    assert.equal(parts[299].startSec, 17940);
    assert.equal(parts[299].endSec, 18000);
    assert.equal(parts[299].rangeFormatted, "04:59:00–05:00:00");
  });

  it("always keeps trailing remainder seconds as the last part", () => {
    // 10 min 1 sec (601s) cut per 5 min (300s) -> 3 parts, last part is 10:00–10:01 (1s)
    const parts = planSegments(601, 300);
    assert.equal(parts.length, 3);
    assert.equal(parts[0].rangeFormatted, "00:00–05:00");
    assert.equal(parts[1].rangeFormatted, "05:00–10:00");
    assert.equal(parts[2].fullLabel, "Part 3 dari 3");
    assert.equal(parts[2].startSec, 600);
    assert.equal(parts[2].endSec, 601);
    assert.equal(parts[2].durationSec, 1);
    assert.equal(parts[2].rangeFormatted, "10:00–10:01");
    assert.equal(parts[2].isRemainder, true);
  });

  it("handles videos shorter than the chosen segment length as 1 full part", () => {
    const parts = planSegments(42, 300);
    assert.equal(parts.length, 1);
    assert.equal(parts[0].fullLabel, "Part 1 dari 1");
    assert.equal(parts[0].rangeFormatted, "00:00–00:42");
    assert.equal(parts[0].durationSec, 42);
    assert.equal(parts[0].isRemainder, true);
  });

  it("returns empty array for zero or negative durations", () => {
    assert.deepEqual(planSegments(0, 300), []);
    assert.deepEqual(planSegments(-10, 300), []);
    assert.deepEqual(planSegments(Number.NaN, 300), []);
  });

  it("clamps minimum segment duration to 5 seconds", () => {
    const parts = planSegments(12, 1);
    assert.equal(parts.length, 3);
    assert.equal(parts[0].endSec, 5);
    assert.equal(parts[1].endSec, 10);
    assert.equal(parts[2].endSec, 12);
  });
});

describe("formatTime, formatBytes, formatDurationLabel, normalizeWorkerUrl", () => {
  it("formats MM:SS and HH:MM:SS correctly", () => {
    assert.equal(formatTime(0), "00:00");
    assert.equal(formatTime(59), "00:59");
    assert.equal(formatTime(300), "05:00");
    assert.equal(formatTime(3661), "01:01:01");
  });

  it("formats byte sizes cleanly", () => {
    assert.equal(formatBytes(0), "0 B");
    assert.equal(formatBytes(512), "512 B");
    assert.equal(formatBytes(1024), "1.00 KB");
    assert.equal(formatBytes(15 * 1024 * 1024), "15.0 MB");
    assert.equal(formatBytes(2.5 * 1024 * 1024 * 1024), "2.50 GB");
  });

  it("formats Indonesian duration labels for dynamic buttons", () => {
    assert.equal(formatDurationLabel(300), "5 Menit");
    assert.equal(formatDurationLabel(60), "1 Menit");
    assert.equal(formatDurationLabel(150), "2 Menit 30 Detik");
    assert.equal(formatDurationLabel(45), "45 Detik");
  });

  it("normalizes worker URLs without trailing slashes", () => {
    assert.equal(
      normalizeWorkerUrl(" https://potong-api.sabaksentral.com/// "),
      "https://potong-api.sabaksentral.com"
    );
  });
});
