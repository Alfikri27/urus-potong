"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Cookie,
  FileUp,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { deleteCookies, fetchCookiesStatus, saveCookies } from "@/lib/api";
import type { ConfirmDialogConfig, CookiesStatus } from "@/lib/types";

interface CookiesPanelProps {
  workerUrl: string;
  workerOnline: boolean;
  onNotify: (message: string, tone?: "info" | "error") => void;
  onRequestConfirm: (config: ConfirmDialogConfig) => void;
}

function formatUpdatedAt(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CookiesPanel({ workerUrl, workerOnline, onNotify, onRequestConfirm }: CookiesPanelProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<CookiesStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [raw, setRaw] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const s = await fetchCookiesStatus(workerUrl);
      setStatus(s);
      setStatusError(null);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Gagal membaca status cookies.");
    } finally {
      setLoadingStatus(false);
    }
  }, [workerUrl]);

  useEffect(() => {
    void refreshStatus();
    const timer = setInterval(() => void refreshStatus(), 30000);
    return () => clearInterval(timer);
  }, [refreshStatus]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      setRaw(text);
      setFileName(file.name);
    } catch {
      onNotify("Gagal membaca file cookies.", "error");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const doSave = async () => {
    setBusy(true);
    try {
      const s = await saveCookies(workerUrl, raw);
      setStatus(s);
      setStatusError(null);
      setRaw("");
      setFileName(null);
      onNotify("Cookies YouTube berhasil disimpan (" + s.cookieCount + " cookie).");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan cookies.", "error");
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      const s = await deleteCookies(workerUrl);
      setStatus(s);
      setRaw("");
      setFileName(null);
      onNotify("Cookies YouTube berhasil dihapus.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus cookies.", "error");
    } finally {
      setBusy(false);
    }
  };

  const requestSave = () => {
    if (!raw.trim()) {
      onNotify("Tempel atau pilih file cookies terlebih dahulu.", "error");
      return;
    }
    onRequestConfirm({
      title: "Simpan Cookies YouTube",
      message: "Apakah Anda yakin ingin menyimpan perubahan cookies YouTube?",
      confirmLabel: "Ya, Simpan",
      tone: "primary",
      onConfirm: doSave,
    });
  };

  const requestDelete = () => {
    onRequestConfirm({
      title: "Hapus Cookies YouTube",
      message: "Apakah Anda yakin ingin menghapus cookies YouTube?",
      confirmLabel: "Ya, Hapus",
      tone: "danger",
      onConfirm: doDelete,
    });
  };

  const active = Boolean(status?.hasCookies);
  const updated = formatUpdatedAt(status?.updatedAt ?? null);

  const badge = statusError ? (
    <span
      data-testid="cookies-badge"
      className="inline-flex items-center gap-1.5 rounded-full border border-red-300/80 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300"
    >
      <XCircle className="h-3.5 w-3.5 shrink-0" />
      Status Tidak Terbaca
    </span>
  ) : !status ? (
    <span
      data-testid="cookies-badge"
      className="inline-flex items-center gap-1.5 rounded-full border border-[#D7B48C]/70 bg-[#F5ECE3] px-2.5 py-1 text-xs font-semibold text-[#6D4C41] dark:border-[#4A352C] dark:bg-[#2B1D17] dark:text-[#D7B48C]"
    >
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
      Mengecek Cookies...
    </span>
  ) : active ? (
    <span
      data-testid="cookies-badge"
      className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full border border-emerald-300/80 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300"
    >
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      <span>Cookies Aktif · {status.cookieCount} cookie</span>
      {updated && <span className="font-medium opacity-80">· {updated}</span>}
    </span>
  ) : (
    <span
      data-testid="cookies-badge"
      className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300"
    >
      <XCircle className="h-3.5 w-3.5 shrink-0" />
      Belum Ada Cookies
    </span>
  );

  return (
    <section
      data-testid="cookies-panel"
      className="overflow-hidden rounded-3xl border border-[#D7B48C]/70 bg-white shadow-sm dark:border-[#4A352C] dark:bg-[#241713]"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="cookies-panel-body"
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#FBF8F4] sm:px-6 dark:hover:bg-[#2B1D17]"
      >
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="flex items-center gap-2 text-sm font-bold text-[#3E2723] sm:text-base dark:text-[#FBF8F4]">
            <Cookie className="h-4.5 w-4.5 shrink-0 text-[#A66E43] dark:text-[#D7B48C]" />
            Cookies YouTube
          </span>
          {badge}
        </span>
        <ChevronDown
          className={"h-5 w-5 shrink-0 text-[#6D4C41] transition-transform dark:text-[#D7B48C] " + (open ? "rotate-180" : "")}
        />
      </button>

      {open && (
        <div id="cookies-panel-body" className="space-y-4 border-t border-[#EADAC9] px-4 py-4 sm:px-6 sm:py-5 dark:border-[#3A2820]">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-xs leading-relaxed text-[#6D4C41] sm:text-sm dark:text-[#D7B48C]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#A66E43] dark:text-[#D7B48C]" />
              <span>
                Tempel ekspor JSON dari ekstensi Cookie-Editor atau isi file <code>cookies.txt</code> (format Netscape).
                Cookies disimpan aman di worker dan tidak pernah ditampilkan kembali.
              </span>
            </p>
            <button
              type="button"
              onClick={() => void refreshStatus()}
              disabled={loadingStatus}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-[#D7B48C]/75 bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#F5ECE3] disabled:opacity-60 sm:self-auto dark:border-[#4A352C] dark:bg-[#2F201A] dark:text-[#FBF8F4] dark:hover:bg-[#3A2820]"
            >
              <RefreshCw className={"h-3.5 w-3.5 " + (loadingStatus ? "animate-spin" : "")} />
              Cek Status
            </button>
          </div>

          {statusError && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {statusError}
              {!workerOnline ? " Pastikan Worker online." : ""}
            </p>
          )}

          <div>
            <label htmlFor="cookies-raw" className="mb-1.5 block text-xs font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
              Isi Cookies (JSON Cookie-Editor atau cookies.txt)
            </label>
            <textarea
              id="cookies-raw"
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value);
                setFileName(null);
              }}
              rows={6}
              spellCheck={false}
              autoComplete="off"
              placeholder={'[{"domain":".youtube.com","name":"...","value":"..."}]\n\natau\n\n# Netscape HTTP Cookie File'}
              className="block w-full max-w-full resize-y rounded-2xl border border-[#D7B48C]/70 bg-[#FBF8F4] px-3 py-2.5 font-mono text-xs text-[#3E2723] outline-none transition placeholder:text-[#A1887F] focus:border-[#A66E43] focus:ring-2 focus:ring-[#A66E43]/25 dark:border-[#4A352C] dark:bg-[#1B120E] dark:text-[#FBF8F4]"
            />
            {fileName && (
              <p className="mt-1.5 truncate text-xs text-[#6D4C41] dark:text-[#D7B48C]">File dimuat: {fileName}</p>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.txt,application/json,text/plain"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D7B48C]/75 bg-white px-4 py-2.5 text-sm font-semibold text-[#3E2723] transition hover:bg-[#F5ECE3] disabled:opacity-60 dark:border-[#4A352C] dark:bg-[#2F201A] dark:text-[#FBF8F4] dark:hover:bg-[#3A2820]"
            >
              <FileUp className="h-4 w-4 text-[#A66E43] dark:text-[#D7B48C]" />
              Pilih File .json/.txt
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={requestSave}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#A66E43] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#8D5A34] disabled:opacity-60 dark:hover:bg-[#BE7F4F]"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Simpan Cookies
            </button>
            <button
              type="button"
              disabled={busy || !active}
              onClick={requestDelete}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
            >
              <Trash2 className="h-4 w-4" />
              Hapus Cookies
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
