"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, X } from "lucide-react";
import type { ConfirmDialogConfig } from "@/lib/types";

interface ConfirmModalProps {
  config: ConfirmDialogConfig | null;
  onClose: () => void;
}

export function ConfirmModal({ config, onClose }: ConfirmModalProps) {
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!config) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [config, onClose, submitting]);

  if (!config) return null;

  const isDanger = config.tone === "danger";

  const handleConfirm = async () => {
    try {
      setSubmitting(true);
      await config.onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#180F0C]/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#D7B48C]/60 bg-[#FBF8F4] p-6 shadow-2xl dark:border-[#4A352C] dark:bg-[#241713]">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              isDanger
                ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                : "bg-[#F5ECE3] text-[#A66E43] dark:bg-[#34231C] dark:text-[#D7B48C]"
            }`}
          >
            {isDanger ? <AlertTriangle className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <h3
              id="confirm-modal-title"
              className="text-base font-bold text-[#3E2723] dark:text-[#FBF8F4]"
            >
              {config.title}
            </h3>
            <p
              id="confirm-modal-desc"
              className="mt-1.5 text-sm leading-relaxed text-[#6D4C41] dark:text-[#D7B48C]"
            >
              {config.message}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1 text-[#6D4C41] transition hover:bg-[#F5ECE3] hover:text-[#3E2723] disabled:opacity-50 dark:text-[#D7B48C] dark:hover:bg-[#34231C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-xl border border-[#D7B48C]/70 bg-white px-4 py-2.5 text-sm font-semibold text-[#3E2723] transition hover:bg-[#F5ECE3] disabled:opacity-50 dark:border-[#4A352C] dark:bg-[#2F201A] dark:text-[#FBF8F4] dark:hover:bg-[#3A2820]"
          >
            {config.cancelLabel || "Batal"}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition disabled:opacity-60 ${
              isDanger
                ? "bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600"
                : "bg-[#A66E43] hover:bg-[#8D5A34] dark:bg-[#A66E43] dark:hover:bg-[#BE7F4F]"
            }`}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {config.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
