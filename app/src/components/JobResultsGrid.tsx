"use client";

import { useState } from "react";
import {
  Archive,
  Clock,
  Download,
  Film,
  HardDrive,
  Play,
  Trash2,
  X,
} from "lucide-react";
import { resolveWorkerAssetUrl } from "@/lib/api";
import { autoDeleteView } from "@/lib/autodelete";
import { AutoDeleteBanner } from "./AutoDeleteBanner";
import { formatBytes, formatTime } from "@/lib/segments";
import type { JobRecord } from "@/lib/types";

interface JobResultsGridProps {
  job: JobRecord;
  workerUrl: string;
  onRequestDeleteJob: (job: JobRecord) => void;
  deadlineAt?: number | null;
  onAutoExpire?: (job: JobRecord) => void;
  onDownloadStart?: (job: JobRecord) => void;
}

export function JobResultsGrid({
  job,
  workerUrl,
  onRequestDeleteJob,
  deadlineAt = null,
  onAutoExpire,
  onDownloadStart,
}: JobResultsGridProps) {
  const [previewPartIndex, setPreviewPartIndex] = useState<number | null>(null);

  if (job.status !== "done" || !job.parts || job.parts.length === 0) {
    return null;
  }

  const totalBytes =
    job.totalSizeBytes || job.parts.reduce((acc, p) => acc + (p.sizeBytes || 0), 0);
  const zipHref = resolveWorkerAssetUrl(workerUrl, job.zipUrl);

  return (
    <section
      aria-label="Hasil potongan video"
      className="rounded-2xl border border-[#D7B48C]/70 bg-white p-4 shadow-sm sm:p-6 dark:border-[#4A352C] dark:bg-[#241713]"
    >
      {/* Header Summary */}
      <div className="flex flex-col gap-4 border-b border-[#EADAC9] pb-4 lg:flex-row lg:items-center lg:justify-between dark:border-[#3D2B24]">
        <div className="flex min-w-0 items-start gap-3">
          {job.thumbnail ? (
            <img
              src={job.thumbnail}
              alt={job.title}
              className="h-14 w-24 shrink-0 rounded-xl border border-[#EADAC9] object-cover dark:border-[#4A352C]"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#F5ECE3] text-[#A66E43] dark:bg-[#34231C] dark:text-[#D7B48C]">
              <Film className="h-6 w-6" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                Siap Diunduh • {job.parts.length} Part
              </span>
              {job.quality && (
                <span className="rounded-full bg-[#F5ECE3] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D4C41] dark:bg-[#34231C] dark:text-[#D7B48C]">
                  {job.quality === "best" ? "Tertinggi" : `${job.quality}p`}
                </span>
              )}
            </div>
            <h2 className="mt-1 line-clamp-2 text-base font-bold text-[#3E2723] sm:text-lg dark:text-[#FBF8F4]">
              {job.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6D4C41] dark:text-[#D7B48C]">
              {job.channel && <span>{job.channel}</span>}
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#A66E43]" />
                {job.durationFormatted || formatTime(job.durationSec)}
              </span>
              <span className="inline-flex items-center gap-1">
                <HardDrive className="h-3.5 w-3.5 text-[#A66E43]" />
                {formatBytes(totalBytes)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={zipHref}
            download
            onClick={() => onDownloadStart?.(job)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#3E2723] px-4 py-2.5 text-sm font-semibold text-[#FBF8F4] shadow-sm transition hover:bg-[#52342F] sm:flex-none dark:bg-[#A66E43] dark:hover:bg-[#8D5A34]"
          >
            <Archive className="h-4 w-4" />
            Download Semua (ZIP)
          </a>

          <button
            type="button"
            onClick={() => onRequestDeleteJob(job)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
          >
            <Trash2 className="h-4 w-4" />
            Hapus Job
          </button>
        </div>
      </div>

      <AutoDeleteBanner
        view={autoDeleteView(job, deadlineAt)}
        deadlineAt={deadlineAt}
        remainingParts={job.deliveredParts && job.deliveredParts.length > 0 ? job.parts.length : 0}
        onExpire={() => onAutoExpire?.(job)}
      />

      {/* Parts Cards Grid */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {job.parts.map((part) => {
          const isPreviewOpen = previewPartIndex === part.index;
          const streamHref = resolveWorkerAssetUrl(workerUrl, part.streamUrl);
          const downloadHref = resolveWorkerAssetUrl(workerUrl, part.downloadUrl);
          const partTitle = part.fullLabel || `Part ${part.index} dari ${job.parts.length}`;

          return (
            <article
              key={part.filename || part.index}
              className="flex flex-col justify-between rounded-2xl border border-[#EADAC9] bg-[#FBF8F4] p-4 transition hover:border-[#D7B48C] hover:shadow-xs dark:border-[#3D2B24] dark:bg-[#1C130F] dark:hover:border-[#6D4C41]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-flex items-center rounded-lg bg-[#3E2723] px-2.5 py-1 text-xs font-bold text-[#FBF8F4] dark:bg-[#A66E43]">
                      {partTitle}
                    </span>
                    <p className="mt-2 font-mono text-xs font-semibold text-[#6D4C41] dark:text-[#D7B48C]">
                      {part.rangeFormatted}
                    </p>
                  </div>
                  <div className="text-right text-xs text-[#6D4C41] dark:text-[#D7B48C]">
                    <p className="font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
                      {formatTime(part.durationSec)}
                    </p>
                    <p>{formatBytes(part.sizeBytes)}</p>
                  </div>
                </div>

                {isPreviewOpen && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-[#D7B48C]/60 bg-black dark:border-[#4A352C]">
                    <video
                      key={streamHref}
                      controls
                      playsInline
                      preload="metadata"
                      src={streamHref}
                      className="aspect-video w-full bg-black"
                    />
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewPartIndex(isPreviewOpen ? null : part.index)
                  }
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    isPreviewOpen
                      ? "border border-[#A66E43] bg-[#F5ECE3] text-[#3E2723] dark:bg-[#34231C] dark:text-[#FBF8F4]"
                      : "border border-[#D7B48C]/80 bg-white text-[#3E2723] hover:bg-[#F5ECE3] dark:border-[#4A352C] dark:bg-[#2B1D17] dark:text-[#FBF8F4] dark:hover:bg-[#38261E]"
                  }`}
                >
                  {isPreviewOpen ? (
                    <>
                      <X className="h-3.5 w-3.5" />
                      Tutup Preview
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Putar Preview
                    </>
                  )}
                </button>

                <a
                  href={downloadHref}
                  download={part.filename}
                  onClick={() => onDownloadStart?.(job)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A66E43] px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#8D5A34]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Part
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
