"use client";

import { AlertCircle, CheckCircle2, Download, FileSearch, Loader2, Scissors, UploadCloud } from "lucide-react";
import type { JobRecord } from "@/lib/types";

interface ProgressTrackerProps {
  job: JobRecord | null;
  uploadProgress?: {
    fileName: string;
    percent: number;
  } | null;
}

function getStageIndex(stage: string, status: string): number {
  if (status === "done" || stage === "done") return 3;
  if (stage === "splitting") return 2;
  if (stage === "downloading" || stage === "uploading") return 1;
  return 0;
}

export function ProgressTracker({ job, uploadProgress }: ProgressTrackerProps) {
  if (!job && !uploadProgress) return null;

  const isUploadFlow = Boolean(uploadProgress) || job?.sourceType === "upload";
  const isError = job?.status === "error";
  const isDone = job?.status === "done";

  const activeStep = uploadProgress
    ? 1
    : job
    ? getStageIndex(job.stage, job.status)
    : 0;

  const percent = uploadProgress
    ? Math.max(5, Math.min(55, Math.round(uploadProgress.percent * 0.55)))
    : Math.max(0, Math.min(100, Math.round(job?.percent ?? 0)));

  const message = uploadProgress
    ? `Mengunggah "${uploadProgress.fileName}" ke Worker (${uploadProgress.percent}%)...`
    : job?.message || "Memproses video...";

  const stages = [
    {
      label: "1. Mengambil Info",
      icon: FileSearch,
    },
    {
      label: isUploadFlow ? "2. Mengunggah Video" : "2. Mengunduh Video",
      icon: isUploadFlow ? UploadCloud : Download,
    },
    {
      label: "3. Memotong Per Part",
      icon: Scissors,
    },
    {
      label: "4. Siap Diunduh",
      icon: CheckCircle2,
    },
  ];

  return (
    <section
      aria-label="Progres pemotongan video"
      className={`rounded-2xl border p-4 shadow-xs transition sm:p-5 ${
        isError
          ? "border-red-300 bg-red-50/80 dark:border-red-900/60 dark:bg-red-950/30"
          : isDone
          ? "border-emerald-300/80 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/20"
          : "border-[#D7B48C]/70 bg-white dark:border-[#4A352C] dark:bg-[#241713]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {isError ? (
            <AlertCircle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          ) : isDone ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#A66E43]" />
          )}
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-[#3E2723] dark:text-[#FBF8F4]">
              {uploadProgress?.fileName || job?.title || "Memproses Video"}
            </h3>
            <p
              className={`text-xs ${
                isError
                  ? "font-medium text-red-700 dark:text-red-300"
                  : "text-[#6D4C41] dark:text-[#D7B48C]"
              }`}
            >
              {message}
            </p>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
            isError
              ? "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-200"
              : isDone
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
              : "bg-[#F5ECE3] text-[#3E2723] dark:bg-[#34231C] dark:text-[#FBF8F4]"
          }`}
        >
          {isError ? "Gagal" : `${percent}%`}
        </span>
      </div>

      {/* Main Bar */}
      <div className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EADAC9] dark:bg-[#3A2820]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isError
              ? "bg-red-500"
              : isDone
              ? "bg-emerald-600"
              : "bg-gradient-to-r from-[#6D4C41] via-[#A66E43] to-[#C88D5D]"
          }`}
          style={{ width: `${isError ? 100 : Math.max(4, percent)}%` }}
        />
      </div>

      {/* 4 Stage Stepper */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stages.map((stage, idx) => {
          const Icon = stage.icon;
          const completed = isDone || idx < activeStep;
          const current = !isDone && !isError && idx === activeStep;
          return (
            <div
              key={stage.label}
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                completed
                  ? "border-[#A66E43]/40 bg-[#F5ECE3] text-[#3E2723] dark:border-[#A66E43]/50 dark:bg-[#34231C] dark:text-[#FBF8F4]"
                  : current
                  ? "border-[#A66E43] bg-[#A66E43]/10 text-[#3E2723] ring-1 ring-[#A66E43]/30 dark:bg-[#A66E43]/20 dark:text-[#FBF8F4]"
                  : "border-[#EADAC9]/70 bg-[#FBF8F4]/60 text-[#6D4C41]/70 dark:border-[#34231C] dark:bg-[#1B120E] dark:text-[#D7B48C]/50"
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${
                  completed || current ? "text-[#A66E43] dark:text-[#D7B48C]" : "opacity-60"
                }`}
              />
              <span className="truncate">{stage.label}</span>
            </div>
          );
        })}
      </div>

      {isError && job?.error && (
        <div className="mt-3 rounded-xl border border-red-200 bg-white/80 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-[#241210] dark:text-red-300">
          {job.error}
        </div>
      )}
    </section>
  );
}
