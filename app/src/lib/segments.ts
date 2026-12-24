export interface PlannedSegment {
  index: number;
  totalParts: number;
  label: string;
  fullLabel: string;
  filename: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  startFormatted: string;
  endFormatted: string;
  rangeFormatted: string;
  isRemainder: boolean;
}

export const DEFAULT_WORKER_URL =
  process.env.NEXT_PUBLIC_WORKER_URL || "https://potong-api.sabaksentral.com";

export const QUICK_DURATIONS_MINUTES = [1, 2, 3, 4, 5, 10] as const;

export const QUALITY_OPTIONS = [
  { value: "360", label: "360p" },
  { value: "480", label: "480p" },
  { value: "720", label: "720p" },
  { value: "1080", label: "1080p" },
  { value: "best", label: "Tertinggi (Best)" },
] as const;

export type QualityValue = (typeof QUALITY_OPTIONS)[number]["value"];

/**
 * Extracts the 11-character YouTube video ID from supported URL formats:
 * - youtube.com/watch?v=... (including extra query params & m.youtube.com)
 * - youtu.be/...
 * - youtube.com/shorts/...
 * - youtube.com/live/...
 * - youtube.com/embed/...
 */
export function parseYouTubeId(input: string): string | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const patterns = [
    /(?:(?:www|m|music)\.)?youtube\.com\/watch\?(?:[^#]*&)?v=([a-zA-Z0-9_-]{11})(?:[&#?]|$)/i,
    /(?:www\.)?youtu\.be\/([a-zA-Z0-9_-]{11})(?:[/?#&]|$)/i,
    /(?:(?:www|m)\.)?youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})(?:[/?#&]|$)/i,
    /(?:(?:www|m)\.)?youtube\.com\/live\/([a-zA-Z0-9_-]{11})(?:[/?#&]|$)/i,
    /(?:(?:www|m)\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})(?:[/?#&]|$)/i,
  ];

  for (const re of patterns) {
    const match = trimmed.match(re);
    if (match && match[1]) {
      return match[1];
    }
  }
  return null;
}

export function buildYouTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?rel=0`;
}

/**
 * Formats seconds into MM:SS or HH:MM:SS.
 */
export function formatTime(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Formats a byte size into human-readable Indonesian/SI units (B, KB, MB, GB).
 */
export function formatBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) ? Math.max(0, bytes) : 0;
  if (safe === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(safe) / Math.log(1024)));
  const value = safe / Math.pow(1024, exponent);
  const formatted = exponent === 0 ? Math.round(value).toString() : value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2);
  return `${formatted} ${units[exponent]}`;
}

/**
 * Formats segment duration into a human-friendly Indonesian label for buttons.
 * Examples:
 * - 300 -> "5 Menit"
 * - 60 -> "1 Menit"
 * - 90 -> "1 Menit 30 Detik"
 * - 45 -> "45 Detik"
 */
export function formatDurationLabel(segmentSeconds: number): string {
  const safe = Math.max(5, Math.floor(Number(segmentSeconds) || 300));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;

  if (minutes > 0 && seconds === 0) {
    return `${minutes} Menit`;
  }
  if (minutes > 0 && seconds > 0) {
    return `${minutes} Menit ${seconds} Detik`;
  }
  return `${seconds} Detik`;
}

/**
 * Plans video segments 100% FULL up to the very last second with NO limit on part count.
 * Any trailing remainder seconds are always preserved as the final part.
 */
export function planSegments(durationSec: number, segmentSeconds = 300): PlannedSegment[] {
  const dur = Number.isFinite(durationSec) ? Math.max(0, durationSec) : 0;
  const seg = Math.max(5, Math.floor(Number(segmentSeconds) || 300));

  if (dur <= 0) return [];

  const totalParts = Math.ceil(dur / seg);
  const parts: PlannedSegment[] = [];

  for (let i = 0; i < totalParts; i++) {
    const startSec = i * seg;
    const endSec = Math.min(dur, (i + 1) * seg);
    const actualDuration = Math.round((endSec - startSec) * 10) / 10;
    const index = i + 1;
    const startFormatted = formatTime(startSec);
    const endFormatted = formatTime(endSec);

    parts.push({
      index,
      totalParts,
      label: `Part ${index}`,
      fullLabel: `Part ${index} dari ${totalParts}`,
      filename: `part-${String(index).padStart(3, "0")}.mp4`,
      startSec,
      endSec,
      durationSec: actualDuration,
      startFormatted,
      endFormatted,
      rangeFormatted: `${startFormatted}–${endFormatted}`,
      isRemainder: i === totalParts - 1 && actualDuration < seg,
    });
  }

  return parts;
}

export function normalizeWorkerUrl(url: string): string {
  const cleaned = (url || "").trim().replace(/\/+$/, "");
  return cleaned || DEFAULT_WORKER_URL;
}
