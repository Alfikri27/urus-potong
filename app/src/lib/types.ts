import type { PlannedSegment, QualityValue } from "./segments";

export interface HealthResponse {
  ok: boolean;
  service: string;
  ytDlp: boolean;
  ffmpeg: boolean;
  ffprobe?: boolean;
  activeJobs: number;
  totalJobs: number;
  timestamp?: string;
}

export interface VideoInfo {
  id: string;
  title: string;
  channel: string;
  duration: number;
  durationFormatted: string;
  thumbnail: string;
  webpageUrl: string;
  embedUrl: string;
  viewCount?: number | null;
  uploadDate?: string | null;
}

export interface VideoInfoResponse {
  ok: boolean;
  info: VideoInfo;
  segmentSeconds: number;
  plannedParts: PlannedSegment[];
}

export interface JobPart {
  index: number;
  totalParts: number;
  label: string;
  fullLabel: string;
  filename: string;
  sizeBytes: number;
  durationSec: number;
  startSec?: number;
  endSec?: number;
  startFormatted?: string;
  endFormatted?: string;
  rangeFormatted: string;
  streamUrl: string;
  downloadUrl: string;
}

export interface JobRecord {
  id: string;
  sourceType: "youtube" | "upload" | string;
  url?: string;
  videoId?: string;
  title: string;
  channel?: string;
  thumbnail?: string;
  durationSec: number;
  durationFormatted?: string;
  segmentSeconds: number;
  quality?: string;
  status: "processing" | "done" | "error" | "queued";
  stage: "info" | "downloading" | "uploading" | "splitting" | "done" | "error" | string;
  percent: number;
  message: string;
  createdAt: string;
  updatedAt?: string;
  partCount?: number;
  totalSizeBytes?: number;
  parts: JobPart[];
  zipUrl: string;
  error?: string | null;
  /** Waktu job selesai (ISO). Tidak ada pada job lama sebelum fitur Auto-Hapus. */
  doneAt?: string;
  /** Batas waktu hapus otomatis (ISO); null = dijeda saat unduhan berlangsung. */
  autoDeleteAt?: string | null;
  /** Sisa ms sebelum hapus otomatis menurut jam worker; null = dijeda. */
  autoDeleteInMs?: number | null;
  transferActive?: boolean;
  deliveredParts?: string[];
}

export interface SplitRequestPayload {
  url: string;
  segmentSeconds: number;
  quality: QualityValue;
  title?: string;
  channel?: string;
  thumbnail?: string;
  durationSec?: number;
}

export interface SplitResponse {
  ok: boolean;
  jobId: string;
  job: JobRecord;
}

export interface JobsListResponse {
  ok: boolean;
  jobs: JobRecord[];
}

export interface SingleJobResponse {
  ok: boolean;
  job: JobRecord;
}

export interface AppSettings {
  defaultSegmentSeconds: number;
  defaultQuality: QualityValue;
  workerUrl: string;
}

export interface ConfirmDialogConfig {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  onConfirm: () => Promise<void> | void;
}

export interface CookiesStatus {
  ok: boolean;
  hasCookies: boolean;
  cookieCount: number;
  updatedAt: string | null;
  format?: string;
}
