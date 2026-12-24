"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, RotateCcw, Server, Settings2, X } from "lucide-react";
import { fetchHealth } from "@/lib/api";
import {
  DEFAULT_WORKER_URL,
  QUALITY_OPTIONS,
  normalizeWorkerUrl,
  type QualityValue,
} from "@/lib/segments";
import type { AppSettings } from "@/lib/types";
import { DurationSelector } from "./DurationSelector";

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onRequestSave: (nextSettings: AppSettings) => void;
}

export function SettingsModal({ open, settings, onClose, onRequestSave }: SettingsModalProps) {
  const [segmentSeconds, setSegmentSeconds] = useState(settings.defaultSegmentSeconds);
  const [quality, setQuality] = useState<QualityValue>(settings.defaultQuality);
  const [workerUrl, setWorkerUrl] = useState(settings.workerUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      setSegmentSeconds(settings.defaultSegmentSeconds);
      setQuality(settings.defaultQuality);
      setWorkerUrl(settings.workerUrl);
      setTestResult(null);
    }
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleTestConnection = async () => {
    const cleanUrl = normalizeWorkerUrl(workerUrl);
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetchHealth(cleanUrl);
      setTestResult({
        ok: Boolean(res.ok),
        text: `Terhubung (${res.service || "worker"} • ${res.totalJobs ?? 0} riwayat)`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : "Worker tidak dapat dijangkau.",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRequestSave({
      defaultSegmentSeconds: Math.max(5, Math.floor(segmentSeconds || 300)),
      defaultQuality: quality,
      workerUrl: normalizeWorkerUrl(workerUrl),
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#180F0C]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#D7B48C]/60 bg-[#FBF8F4] p-5 shadow-2xl sm:p-6 dark:border-[#4A352C] dark:bg-[#241713]">
        <div className="flex items-center justify-between gap-3 border-b border-[#EADAC9] pb-4 dark:border-[#3D2B24]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5ECE3] text-[#A66E43] dark:bg-[#34231C] dark:text-[#D7B48C]">
              <Settings2 className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="settings-modal-title"
                className="text-base font-bold text-[#3E2723] dark:text-[#FBF8F4]"
              >
                Pengaturan Urus Potong
              </h2>
              <p className="text-xs text-[#6D4C41] dark:text-[#D7B48C]">
                Atur durasi default, resolusi default, dan alamat Worker API.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="rounded-lg p-1.5 text-[#6D4C41] transition hover:bg-[#F5ECE3] dark:text-[#D7B48C] dark:hover:bg-[#34231C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
              Durasi Potong Default
            </label>
            <DurationSelector valueSeconds={segmentSeconds} onChange={setSegmentSeconds} compact />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
              Resolusi Video Default
            </label>
            <div className="flex flex-wrap gap-2">
              {QUALITY_OPTIONS.map((opt) => {
                const active = quality === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setQuality(opt.value)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                      active
                        ? "bg-[#3E2723] text-[#FBF8F4] shadow-xs dark:bg-[#A66E43] dark:text-white"
                        : "border border-[#D7B48C]/70 bg-white text-[#6D4C41] hover:border-[#A66E43] hover:text-[#3E2723] dark:border-[#4A352C] dark:bg-[#2F201A] dark:text-[#D7B48C] dark:hover:border-[#A66E43]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="settings-worker-url"
                className="flex items-center gap-1.5 text-sm font-semibold text-[#3E2723] dark:text-[#FBF8F4]"
              >
                <Server className="h-4 w-4 text-[#A66E43]" />
                URL Worker API
              </label>
              <button
                type="button"
                onClick={() => {
                  setWorkerUrl(DEFAULT_WORKER_URL);
                  setTestResult(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#A66E43] hover:underline dark:text-[#D7B48C]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Default
              </button>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="settings-worker-url"
                type="url"
                value={workerUrl}
                onChange={(e) => setWorkerUrl(e.target.value)}
                placeholder={DEFAULT_WORKER_URL}
                className="min-w-0 flex-1 rounded-xl border border-[#D7B48C]/80 bg-white px-3.5 py-2.5 text-sm text-[#3E2723] outline-none transition focus:border-[#A66E43] focus:ring-2 focus:ring-[#A66E43]/25 dark:border-[#4A352C] dark:bg-[#1B120E] dark:text-[#FBF8F4]"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#D7B48C]/80 bg-[#F5ECE3] px-3.5 py-2.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#EADAC9] disabled:opacity-60 dark:border-[#4A352C] dark:bg-[#34231C] dark:text-[#FBF8F4] dark:hover:bg-[#412D24]"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Cek Koneksi
              </button>
            </div>
            {testResult && (
              <p
                className={`mt-2 text-xs font-medium ${
                  testResult.ok
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-red-600 dark:text-red-400"
                }`}
              >
                {testResult.text}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#EADAC9] pt-4 sm:flex-row sm:justify-end dark:border-[#3D2B24]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#D7B48C]/70 bg-white px-4 py-2.5 text-sm font-semibold text-[#3E2723] transition hover:bg-[#F5ECE3] dark:border-[#4A352C] dark:bg-[#2F201A] dark:text-[#FBF8F4] dark:hover:bg-[#3A2820]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#A66E43] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#8D5A34]"
            >
              Simpan Pengaturan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
