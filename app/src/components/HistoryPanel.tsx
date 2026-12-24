"use client";

import {
  Archive,
  Clock,
  Film,
  FolderOpen,
  History,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
  Youtube,
} from "lucide-react";
import { resolveWorkerAssetUrl } from "@/lib/api";
import { formatBytes, formatTime } from "@/lib/segments";
import type { JobRecord } from "@/lib/types";

interface HistoryPanelProps {
  jobs: JobRecord[];
  activeJobId: string | null;
  loading: boolean;
  workerUrl: string;
  onRefresh: () => void;
  onSelectJob: (job: JobRecord) => void;
  onRequestDeleteJob: (job: JobRecord) => void;
  onRequestClearAll: () => void;
}

function formatCreatedAt(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function HistoryPanel({
  jobs,
  activeJobId,
  loading,
  workerUrl,
  onRefresh,
  onSelectJob,
  onRequestDeleteJob,
  onRequestClearAll,
}: HistoryPanelProps) {
  return (
    <section
      aria-label="Riwayat pemotongan"
      className="rounded-2xl border border-[#D7B48C]/70 bg-white p-4 shadow-xs sm:p-6 dark:border-[#4A352C] dark:bg-[#241713]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EADAC9] pb-4 dark:border-[#3D2B24]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5ECE3] text-[#A66E43] dark:bg-[#34231C] dark:text-[#D7B48C]">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#3E2723] dark:text-[#FBF8F4]">
              Riwayat Pemotongan Terbaru
            </h2>
            <p className="text-xs text-[#6D4C41] dark:text-[#D7B48C]">
              Klik riwayat untuk membuka ulang hasil part atau unduh kembali.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D7B48C]/80 bg-[#FBF8F4] px-3 py-2 text-xs font-semibold text-[#3E2723] transition hover:bg-[#F5ECE3] disabled:opacity-50 dark:border-[#4A352C] dark:bg-[#2E1F19] dark:text-[#FBF8F4] dark:hover:bg-[#3A2820]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Segarkan
          </button>

          {jobs.length > 0 && (
            <button
              type="button"
              onClick={onRequestClearAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Bersihkan Semua
            </button>
          )}
        </div>
      </div>

      {loading && jobs.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#6D4C41] dark:text-[#D7B48C]">
          <Loader2 className="h-4 w-4 animate-spin text-[#A66E43]" />
          Memuat riwayat pemotongan...
        </div>
      ) : jobs.length === 0 ? (
        <div className="py-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5ECE3] text-[#A66E43] dark:bg-[#34231C] dark:text-[#D7B48C]">
            <Film className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
            Belum ada riwayat pemotongan
          </p>
          <p className="mt-1 text-xs text-[#6D4C41] dark:text-[#D7B48C]">
            Tempel link YouTube atau unggah video lokal di atas untuk mulai memotong.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {jobs.map((job) => {
            const isSelected = activeJobId === job.id;
            const partCount = job.partCount ?? job.parts?.length ?? 0;
            const totalSize =
              job.totalSizeBytes ||
              (job.parts || []).reduce((acc, p) => acc + (p.sizeBytes || 0), 0);

            return (
              <div
                key={job.id}
                className={`flex flex-col gap-3 rounded-2xl border p-3.5 transition sm:flex-row sm:items-center sm:justify-between ${
                  isSelected
                    ? "border-[#A66E43] bg-[#F5ECE3]/80 shadow-2xs dark:border-[#D7B48C] dark:bg-[#31211A]"
                    : "border-[#EADAC9] bg-[#FBF8F4]/70 hover:border-[#D7B48C] dark:border-[#3A2820] dark:bg-[#1C130F] dark:hover:border-[#5D4135]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectJob(job)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  {job.thumbnail ? (
                    <img
                      src={job.thumbnail}
                      alt={job.title}
                      className="h-12 w-20 shrink-0 rounded-lg border border-[#EADAC9] object-cover dark:border-[#4A352C]"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#F5ECE3] text-[#A66E43] dark:bg-[#34231C] dark:text-[#D7B48C]">
                      {job.sourceType === "upload" ? (
                        <UploadCloud className="h-5 w-5" />
                      ) : (
                        <Youtube className="h-5 w-5" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          job.status === "done"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                            : job.status === "error"
                            ? "bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                        }`}
                      >
                        {job.status === "done"
                          ? "Selesai"
                          : job.status === "error"
                          ? "Gagal"
                          : `Proses ${job.percent || 0}%`}
                      </span>
                      <span className="text-[11px] text-[#6D4C41] dark:text-[#D7B48C]">
                        {formatCreatedAt(job.createdAt)}
                      </span>
                    </div>

                    <p className="mt-1 truncate text-sm font-bold text-[#3E2723] dark:text-[#FBF8F4]">
                      {job.title}
                    </p>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#6D4C41] dark:text-[#D7B48C]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-[#A66E43]" />
                        {job.durationFormatted || formatTime(job.durationSec)}
                      </span>
                      <span>Per {formatTime(job.segmentSeconds)}</span>
                      {partCount > 0 && <span>{partCount} Part</span>}
                      {totalSize > 0 && <span>{formatBytes(totalSize)}</span>}
                    </div>
                  </div>
                </button>

                <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                  <button
                    type="button"
                    onClick={() => onSelectJob(job)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#D7B48C]/80 bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#F5ECE3] dark:border-[#4A352C] dark:bg-[#2B1D17] dark:text-[#FBF8F4] dark:hover:bg-[#3A2820]"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[#A66E43]" />
                    Buka
                  </button>

                  {job.status === "done" && job.zipUrl && (
                    <a
                      href={resolveWorkerAssetUrl(workerUrl, job.zipUrl)}
                      download
                      className="inline-flex items-center gap-1 rounded-xl bg-[#A66E43] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#8D5A34]"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      ZIP
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onRequestDeleteJob(job)}
                    aria-label={`Hapus riwayat ${job.title}`}
                    className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-700 transition hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
