"use client";

import { useEffect, useRef, useState } from "react";
import {
  Clock,
  FileVideo,
  HardDrive,
  Loader2,
  Scissors,
  UploadCloud,
  X,
} from "lucide-react";
import { formatBytes, formatDurationLabel, formatTime } from "@/lib/segments";
import { DurationSelector } from "./DurationSelector";
import { SegmentPreview } from "./SegmentPreview";

interface LocalUploadTabProps {
  segmentSeconds: number;
  busy: boolean;
  uploadPercent: number | null;
  onChangeSegmentSeconds: (seconds: number) => void;
  onStartUploadSplit: (file: File, segmentSeconds: number) => Promise<void>;
}

const ACCEPTED_EXTENSIONS = ".mp4,.mov,.mkv,.webm,video/mp4,video/quicktime,video/x-matroska,video/webm";

export function LocalUploadTab({
  segmentSeconds,
  busy,
  uploadPercent,
  onChangeSegmentSeconds,
  onStartUploadSplit,
}: LocalUploadTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState<number>(0);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      setDurationSec(0);
      return;
    }
    const objUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objUrl);
    return () => {
      URL.revokeObjectURL(objUrl);
    };
  }, [selectedFile]);

  const handleSelectFile = (file: File | null) => {
    if (!file) return;
    setDurationSec(0);
    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    if (file) handleSelectFile(file);
  };

  const cutButtonLabel = `Potong Per ${formatDurationLabel(segmentSeconds)}`;

  return (
    <div className="space-y-5">
      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`relative rounded-2xl border-2 border-dashed p-6 text-center transition sm:p-8 ${
          dragActive
            ? "border-[#A66E43] bg-[#F5ECE3] dark:bg-[#34231C]"
            : "border-[#D7B48C] bg-[#FBF8F4] hover:border-[#A66E43] dark:border-[#4A352C] dark:bg-[#1B120E] dark:hover:border-[#A66E43]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS}
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0] || null;
            handleSelectFile(file);
          }}
          className="hidden"
        />

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5ECE3] text-[#A66E43] dark:bg-[#34231C] dark:text-[#D7B48C]">
          <UploadCloud className="h-6 w-6" />
        </div>

        <h3 className="mt-3 text-sm font-bold text-[#3E2723] sm:text-base dark:text-[#FBF8F4]">
          Tarik & letakkan video di sini, atau pilih dari HP / PC
        </h3>
        <p className="mt-1 text-xs text-[#6D4C41] dark:text-[#D7B48C]">
          Mendukung format MP4, MOV, MKV, dan WEBM. Pratinjau video & daftar part langsung muncul.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3E2723] px-4 py-2.5 text-sm font-semibold text-[#FBF8F4] shadow-xs transition hover:bg-[#53352F] disabled:opacity-50 dark:bg-[#A66E43] dark:hover:bg-[#8D5A34]"
          >
            <FileVideo className="h-4 w-4" />
            {selectedFile ? "Ganti File Video" : "Pilih File Video"}
          </button>

          {selectedFile && !busy && (
            <button
              type="button"
              onClick={() => {
                setSelectedFile(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D7B48C]/80 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#6D4C41] transition hover:bg-[#F5ECE3] dark:border-[#4A352C] dark:bg-[#2B1D17] dark:text-[#D7B48C]"
            >
              <X className="h-4 w-4" />
              Hapus Pilihan
            </button>
          )}
        </div>
      </div>

      {/* Local Video Preview & File Info */}
      {selectedFile && previewUrl && (
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#EADAC9] bg-[#FBF8F4] p-3.5 lg:grid-cols-12 lg:p-4 dark:border-[#3F2C24] dark:bg-[#1B120E]">
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-[#D7B48C]/60 bg-black dark:border-[#4A352C]">
              <video
                key={previewUrl}
                controls
                playsInline
                preload="metadata"
                src={previewUrl}
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration;
                  if (Number.isFinite(dur) && dur > 0) {
                    setDurationSec(Math.round(dur * 10) / 10);
                  }
                }}
                className="aspect-video w-full bg-black"
              />
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#EADAC9] bg-white p-4 lg:col-span-5 dark:border-[#3F2C24] dark:bg-[#241713]">
            <div>
              <span className="inline-flex items-center rounded-full bg-[#F5ECE3] px-2.5 py-0.5 text-[11px] font-bold text-[#A66E43] dark:bg-[#34231C] dark:text-[#D7B48C]">
                File Lokal Dipilih
              </span>
              <h3 className="mt-2 break-words text-sm font-bold text-[#3E2723] dark:text-[#FBF8F4]">
                {selectedFile.name}
              </h3>

              <div className="mt-3 space-y-2 border-t border-[#EADAC9] pt-3 text-xs text-[#6D4C41] dark:border-[#3D2B24] dark:text-[#D7B48C]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <HardDrive className="h-3.5 w-3.5 text-[#A66E43]" />
                    Ukuran File
                  </span>
                  <span className="font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
                    {formatBytes(selectedFile.size)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#A66E43]" />
                    Durasi Terdeteksi
                  </span>
                  <span className="font-mono font-bold text-[#3E2723] dark:text-[#FBF8F4]">
                    {durationSec > 0 ? formatTime(durationSec) : "Membaca durasi..."}
                  </span>
                </div>
              </div>
            </div>

            {uploadPercent !== null && (
              <div className="mt-4 rounded-xl bg-[#F5ECE3] p-3 dark:bg-[#31211A]">
                <div className="flex items-center justify-between text-xs font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
                  <span>Mengunggah video...</span>
                  <span>{uploadPercent}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EADAC9] dark:bg-[#1B120E]">
                  <div
                    className="h-full rounded-full bg-[#A66E43] transition-all duration-200"
                    style={{ width: `${uploadPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Duration Picker */}
      <div>
        <label className="mb-2 block text-sm font-bold text-[#3E2723] dark:text-[#FBF8F4]">
          Durasi Potong Per Part
        </label>
        <DurationSelector
          valueSeconds={segmentSeconds}
          onChange={onChangeSegmentSeconds}
          disabled={busy}
        />
      </div>

      {/* Instant Timeline & Parts Preview */}
      {durationSec > 0 && (
        <SegmentPreview
          durationSec={durationSec}
          segmentSeconds={segmentSeconds}
          title={selectedFile?.name}
        />
      )}

      {/* Action Button */}
      <div className="flex flex-col gap-3 border-t border-[#EADAC9] pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#3D2B24]">
        <p className="text-xs text-[#6D4C41] dark:text-[#D7B48C]">
          File dikirim ke Worker lalu dipotong otomatis FULL sampai detik terakhir.
        </p>

        <button
          type="button"
          disabled={busy || !selectedFile}
          onClick={() => {
            if (selectedFile) {
              void onStartUploadSplit(selectedFile, segmentSeconds);
            }
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#A66E43] px-6 py-3.5 text-sm font-bold text-white shadow-md shadow-[#A66E43]/25 transition hover:bg-[#8D5A34] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Scissors className="h-4 w-4" />
          )}
          {cutButtonLabel}
        </button>
      </div>
    </div>
  );
}
