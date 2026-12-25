"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Moon,
  Scissors,
  Settings,
  Sun,
  UploadCloud,
  Wifi,
  WifiOff,
  XCircle,
  Youtube,
} from "lucide-react";
import {
  deleteAllJobs,
  deleteJob,
  fetchHealth,
  fetchJob,
  fetchJobs,
  isNotFoundError,
  startYouTubeSplit,
  uploadAndSplitVideo,
} from "@/lib/api";
import { computeDeadline, MSG_DELIVERED, MSG_EXPIRED } from "@/lib/autodelete";
import {
  DEFAULT_WORKER_URL,
  normalizeWorkerUrl,
  type QualityValue,
} from "@/lib/segments";
import type {
  AppSettings,
  ConfirmDialogConfig,
  HealthResponse,
  JobRecord,
  SplitRequestPayload,
} from "@/lib/types";
import { ConfirmModal } from "./ConfirmModal";
import { CookiesPanel } from "./CookiesPanel";
import { HistoryPanel } from "./HistoryPanel";
import { JobResultsGrid } from "./JobResultsGrid";
import { LocalUploadTab } from "./LocalUploadTab";
import { ProgressTracker } from "./ProgressTracker";
import { SettingsModal } from "./SettingsModal";
import { YouTubeTab } from "./YouTubeTab";

const SETTINGS_STORAGE_KEY = "urus-potong-settings";
const THEME_STORAGE_KEY = "urus-potong-theme";

const DEFAULT_SETTINGS: AppSettings = {
  defaultSegmentSeconds: 300,
  defaultQuality: "720",
  workerUrl: DEFAULT_WORKER_URL,
};

type ActiveTab = "youtube" | "upload";
type WorkerStatus = "checking" | "online" | "offline";

interface ToastState {
  id: number;
  message: string;
  tone: "info" | "error";
}

export function UrusPotongApp() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("youtube");

  // Shared active form preferences (initialized from settings)
  const [segmentSeconds, setSegmentSeconds] = useState<number>(300);
  const [quality, setQuality] = useState<QualityValue>("720");

  // Worker status
  const [workerStatus, setWorkerStatus] = useState<WorkerStatus>("checking");
  const [healthInfo, setHealthInfo] = useState<HealthResponse | null>(null);

  // Jobs & active processing
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [loadingJobs, setLoadingJobs] = useState<boolean>(false);
  const [activeJob, setActiveJob] = useState<JobRecord | null>(null);
  const [uploadState, setUploadState] = useState<{
    fileName: string;
    percent: number;
  } | null>(null);
  const [startingSplit, setStartingSplit] = useState<boolean>(false);

  // Modals & notifications
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [confirmConfig, setConfirmConfig] = useState<ConfirmDialogConfig | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Auto-Hapus 1 menit
  const [deadlineAt, setDeadlineAt] = useState<number | null>(null);
  const [removedNotice, setRemovedNotice] = useState<"expired" | "delivered" | null>(null);
  const downloadIntentRef = useRef<Set<string>>(new Set());
  const transferSeenRef = useRef<Set<string>>(new Set());

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resultsAnchorRef = useRef<HTMLDivElement | null>(null);

  const notify = useCallback((message: string, tone: "info" | "error" = "info") => {
    const id = Date.now();
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 4000);
  }, []);

  // Load persisted theme and settings on mount
  useEffect(() => {
    try {
      const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      const isDark =
        storedTheme === "dark" ||
        (!storedTheme && document.documentElement.classList.contains("dark"));
      setDarkMode(isDark);
      document.documentElement.classList.toggle("dark", isDark);
    } catch {
      // ignore storage errors
    }

    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppSettings>;
        const next: AppSettings = {
          defaultSegmentSeconds: Math.max(
            5,
            Math.floor(Number(parsed.defaultSegmentSeconds) || 300)
          ),
          defaultQuality: (["360", "480", "720", "1080", "best"].includes(
            String(parsed.defaultQuality)
          )
            ? parsed.defaultQuality
            : "720") as QualityValue,
          workerUrl: normalizeWorkerUrl(parsed.workerUrl || DEFAULT_WORKER_URL),
        };
        setSettings(next);
        setSegmentSeconds(next.defaultSegmentSeconds);
        setQuality(next.defaultQuality);
      }
    } catch {
      // ignore invalid stored settings
    }
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Worker Health Check + Periodic Refresh
  const refreshHealth = useCallback(async (url: string) => {
    try {
      const data = await fetchHealth(url);
      if (data.ok) {
        setWorkerStatus("online");
        setHealthInfo(data);
      } else {
        setWorkerStatus("offline");
        setHealthInfo(null);
      }
    } catch {
      setWorkerStatus("offline");
      setHealthInfo(null);
    }
  }, []);

  const refreshJobs = useCallback(async (url: string) => {
    setLoadingJobs(true);
    try {
      const res = await fetchJobs(url);
      setJobs(res.jobs || []);
    } catch {
      // keep existing jobs when temporarily offline
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    setWorkerStatus("checking");
    void refreshHealth(settings.workerUrl);
    void refreshJobs(settings.workerUrl);

    const healthInterval = setInterval(() => {
      void refreshHealth(settings.workerUrl);
      // Sinkronkan riwayat secara senyap (job yang dihapus otomatis hilang dari daftar).
      void fetchJobs(settings.workerUrl)
        .then((res) => setJobs(res.jobs || []))
        .catch(() => undefined);
    }, 20000);

    return () => clearInterval(healthInterval);
  }, [settings.workerUrl, refreshHealth, refreshJobs]);

  // Poll active job while processing
  useEffect(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    if (!activeJob || activeJob.status === "done" || activeJob.status === "error") {
      return;
    }

    const jobId = activeJob.id;
    const workerUrl = settings.workerUrl;

    const pollOnce = async () => {
      try {
        const res = await fetchJob(workerUrl, jobId);
        if (res.job) {
          setActiveJob(res.job);
          if (res.job.status === "done" || res.job.status === "error") {
            if (pollTimerRef.current) {
              clearInterval(pollTimerRef.current);
              pollTimerRef.current = null;
            }
            void refreshJobs(workerUrl);
            if (res.job.status === "done") {
              notify(`Selesai! ${res.job.parts?.length || 0} part siap diunduh.`);
            } else if (res.job.status === "error") {
              notify(res.job.error || "Pemotongan video gagal.", "error");
            }
          }
        }
      } catch {
        // transient network error; retry on next tick
      }
    };

    pollTimerRef.current = setInterval(() => {
      void pollOnce();
    }, 1500);

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [activeJob?.id, activeJob?.status, settings.workerUrl, refreshJobs, notify]);

  // --- Auto-Hapus 1 menit ---
  const markRemoved = useCallback(
    (jobId: string, kind: "expired" | "delivered") => {
      downloadIntentRef.current.delete(jobId);
      transferSeenRef.current.delete(jobId);
      setRemovedNotice(kind);
      setActiveJob((prev) => (prev && prev.id === jobId ? null : prev));
      setJobs((prev) => prev.filter((item) => item.id !== jobId));
      void refreshJobs(settings.workerUrl);
    },
    [refreshJobs, settings.workerUrl]
  );

  // Sinkronkan hitung mundur dengan jam worker setiap kali data job diperbarui.
  useEffect(() => {
    setDeadlineAt(computeDeadline(activeJob, Date.now()));
    if (activeJob && activeJob.status === "processing") setRemovedNotice(null);
  }, [activeJob]);

  // Polling job "done": sinkron sisa waktu, deteksi hapus otomatis (404) tanpa error merah.
  useEffect(() => {
    if (!activeJob || activeJob.status !== "done") return;
    const jobId = activeJob.id;
    const workerUrl = settings.workerUrl;
    const timer = setInterval(async () => {
      try {
        const res = await fetchJob(workerUrl, jobId);
        if (!res.job) return;
        if (res.job.autoDeleteInMs === null || res.job.transferActive) {
          transferSeenRef.current.add(jobId);
        }
        if (res.job.deliveredParts && res.job.deliveredParts.length > 0) {
          transferSeenRef.current.add(jobId);
        }
        setActiveJob((prev) => (prev && prev.id === jobId ? res.job : prev));
      } catch (err) {
        if (isNotFoundError(err)) {
          const delivered =
            downloadIntentRef.current.has(jobId) || transferSeenRef.current.has(jobId);
          markRemoved(jobId, delivered ? "delivered" : "expired");
        }
        // galat jaringan lain: abaikan, coba lagi pada tick berikutnya
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [activeJob?.id, activeJob?.status, settings.workerUrl, markRemoved]);

  const handleDownloadStart = useCallback((job: JobRecord) => {
    downloadIntentRef.current.add(job.id);
    setDeadlineAt(null); // jeda tampilan; worker menjeda timer saat transfer dimulai
  }, []);

  // Hitung mundur habis: hapus otomatis tanpa ConfirmModal (kecuali worker menandai transfer aktif).
  const handleAutoExpire = useCallback(
    async (job: JobRecord) => {
      const workerUrl = settings.workerUrl;
      try {
        const fresh = await fetchJob(workerUrl, job.id);
        const left = fresh.job?.autoDeleteInMs;
        if (fresh.job && (left === null || (typeof left === "number" && left > 1500))) {
          setActiveJob(fresh.job); // diunduh / dijeda / waktu diperbarui
          return;
        }
      } catch (err) {
        if (isNotFoundError(err)) {
          const delivered =
            downloadIntentRef.current.has(job.id) || transferSeenRef.current.has(job.id);
          markRemoved(job.id, delivered ? "delivered" : "expired");
        } else {
          setDeadlineAt(Date.now() + 3000); // coba lagi
        }
        return;
      }
      try {
        await deleteJob(workerUrl, job.id);
      } catch (err) {
        if (!isNotFoundError(err)) {
          setDeadlineAt(Date.now() + 3000);
          return;
        }
      }
      markRemoved(job.id, "expired");
    },
    [settings.workerUrl, markRemoved]
  );

  const scrollToResults = () => {
    setTimeout(() => {
      resultsAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  };

  // Start YouTube Split
  const handleStartYouTubeSplit = async (payload: SplitRequestPayload) => {
    setStartingSplit(true);
    setUploadState(null);
    try {
      const res = await startYouTubeSplit(settings.workerUrl, payload);
      setActiveJob(res.job);
      void refreshJobs(settings.workerUrl);
      notify("Proses pemotongan YouTube dimulai.");
      scrollToResults();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Gagal memulai pemotongan YouTube.",
        "error"
      );
    } finally {
      setStartingSplit(false);
    }
  };

  // Start Local Upload Split
  const handleStartUploadSplit = async (file: File, segSeconds: number) => {
    setStartingSplit(true);
    setActiveJob(null);
    setUploadState({ fileName: file.name, percent: 0 });
    scrollToResults();
    try {
      const res = await uploadAndSplitVideo(
        settings.workerUrl,
        file,
        segSeconds,
        (pct) => {
          setUploadState({ fileName: file.name, percent: pct });
        }
      );
      setUploadState(null);
      setActiveJob(res.job);
      void refreshJobs(settings.workerUrl);
      notify("Video terunggah! Memotong per part...");
    } catch (err) {
      setUploadState(null);
      notify(
        err instanceof Error ? err.message : "Gagal mengunggah atau memotong video lokal.",
        "error"
      );
    } finally {
      setStartingSplit(false);
    }
  };

  // Mandatory Confirmation Dialog #1: Delete single job/history
  const handleRequestDeleteJob = (job: JobRecord) => {
    setConfirmConfig({
      title: "Hapus Hasil Potongan",
      message: "Apakah Anda yakin ingin menghapus hasil potongan ini?",
      confirmLabel: "Ya, Hapus",
      cancelLabel: "Batal",
      tone: "danger",
      onConfirm: async () => {
        try {
          await deleteJob(settings.workerUrl, job.id);
          setJobs((prev) => prev.filter((item) => item.id !== job.id));
          setActiveJob((prev) => (prev && prev.id === job.id ? null : prev));
          notify("Hasil potongan berhasil dihapus.");
        } catch (err) {
          notify(
            err instanceof Error ? err.message : "Gagal menghapus hasil potongan.",
            "error"
          );
        }
      },
    });
  };

  // Mandatory Confirmation Dialog #2: Clear all history
  const handleRequestClearAll = () => {
    setConfirmConfig({
      title: "Bersihkan Semua Riwayat",
      message: "Apakah Anda yakin ingin menghapus semua riwayat pemotongan?",
      confirmLabel: "Ya, Hapus Semua",
      cancelLabel: "Batal",
      tone: "danger",
      onConfirm: async () => {
        try {
          await deleteAllJobs(settings.workerUrl);
          await refreshJobs(settings.workerUrl);
          setActiveJob((prev) =>
            prev && prev.status !== "processing" ? null : prev
          );
          notify("Semua riwayat pemotongan berhasil dibersihkan.");
        } catch (err) {
          notify(
            err instanceof Error ? err.message : "Gagal menghapus semua riwayat.",
            "error"
          );
        }
      },
    });
  };

  // Mandatory Confirmation Dialog #3: Save settings
  const handleRequestSaveSettings = (nextSettings: AppSettings) => {
    setConfirmConfig({
      title: "Simpan Pengaturan",
      message: "Apakah Anda yakin ingin menyimpan perubahan pengaturan?",
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Batal",
      tone: "primary",
      onConfirm: () => {
        setSettings(nextSettings);
        setSegmentSeconds(nextSettings.defaultSegmentSeconds);
        setQuality(nextSettings.defaultQuality);
        try {
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
        } catch {
          // ignore storage errors
        }
        setSettingsOpen(false);
        notify("Pengaturan Urus Potong berhasil disimpan.");
      },
    });
  };

  const handleSelectHistoryJob = async (job: JobRecord) => {
    setActiveJob(job);
    scrollToResults();
    try {
      const fresh = await fetchJob(settings.workerUrl, job.id);
      if (fresh.job) setActiveJob(fresh.job);
    } catch {
      // fallback to cached job item
    }
  };

  const isProcessingActive =
    startingSplit ||
    Boolean(uploadState) ||
    (activeJob !== null && activeJob.status === "processing");

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#FBF8F4] text-[#3E2723] dark:bg-[#180F0C] dark:text-[#FBF8F4]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#EADAC9] bg-[#FBF8F4]/92 backdrop-blur-md dark:border-[#3A2820] dark:bg-[#180F0C]/92">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/logo-mark.png"
              alt="Urus Potong"
              className="h-9 w-9 shrink-0 rounded-xl border border-[#D7B48C]/60 object-contain shadow-2xs sm:h-10 sm:w-10"
            />
            <div className="min-w-0">
              <span className="block truncate text-base font-extrabold tracking-tight text-[#3E2723] sm:text-lg dark:text-[#FBF8F4]">
                Urus Potong
              </span>
              <span className="hidden text-[11px] font-medium text-[#6D4C41] sm:block dark:text-[#D7B48C]">
                Potong Video YouTube &amp; Lokal Full Otomatis
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Real-time Worker Status Indicator */}
            <button
              type="button"
              onClick={() => void refreshHealth(settings.workerUrl)}
              title={
                workerStatus === "online"
                  ? `Worker Online (${healthInfo?.totalJobs ?? 0} riwayat)`
                  : "Klik untuk cek ulang status Worker"
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                workerStatus === "online"
                  ? "border-emerald-300/80 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : workerStatus === "offline"
                  ? "border-red-300/80 bg-red-50 text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300"
                  : "border-[#D7B48C]/70 bg-[#F5ECE3] text-[#6D4C41] dark:border-[#4A352C] dark:bg-[#2B1D17] dark:text-[#D7B48C]"
              }`}
            >
              {workerStatus === "online" ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <Wifi className="hidden h-3.5 w-3.5 sm:inline" />
                  <span>Online</span>
                </>
              ) : workerStatus === "offline" ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                  <WifiOff className="hidden h-3.5 w-3.5 sm:inline" />
                  <span>Offline</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#A66E43]" />
                  <span>Cek...</span>
                </>
              )}
            </button>

            {/* Settings Trigger */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Buka pengaturan"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D7B48C]/75 bg-white px-2.5 py-2 text-xs font-semibold text-[#3E2723] transition hover:bg-[#F5ECE3] sm:px-3 dark:border-[#4A352C] dark:bg-[#241713] dark:text-[#FBF8F4] dark:hover:bg-[#31211A]"
            >
              <Settings className="h-4 w-4 text-[#A66E43] dark:text-[#D7B48C]" />
              <span className="hidden sm:inline">Pengaturan</span>
            </button>

            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
              title={darkMode ? "Mode Terang" : "Mode Gelap"}
              className="inline-flex items-center justify-center rounded-xl border border-[#D7B48C]/75 bg-white p-2 text-[#3E2723] transition hover:bg-[#F5ECE3] dark:border-[#4A352C] dark:bg-[#241713] dark:text-[#D7B48C] dark:hover:bg-[#31211A]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-3 py-5 sm:px-6 sm:py-8">
        {/* Hero Card */}
        <section className="relative overflow-hidden rounded-3xl border border-[#D7B48C]/60 bg-gradient-to-br from-[#F5ECE3] via-[#FBF8F4] to-[#F1E2D2] p-5 shadow-xs sm:p-7 dark:border-[#453128] dark:from-[#2B1D17] dark:via-[#221612] dark:to-[#1B120E]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#3E2723] px-3 py-1 text-[11px] font-bold text-[#FBF8F4] dark:bg-[#A66E43]">
                <Scissors className="h-3.5 w-3.5" />
                Urus Potong • Full Sampai Detik Terakhir
              </div>
              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#3E2723] sm:text-3xl dark:text-[#FBF8F4]">
                Potong Video YouTube &amp; Lokal Jadi Beberapa Part Secara Otomatis
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#6D4C41] dark:text-[#D7B48C]">
                Tempel link YouTube atau pilih video dari perangkat Anda, tentukan durasi potong
                (1–10 menit atau kustom), lihat pratinjau timeline instan, lalu unduh per part atau
                sekaligus dalam 1 file ZIP.
              </p>
            </div>

            <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
              <div className="flex-1 rounded-2xl border border-[#D7B48C]/60 bg-white/85 px-3.5 py-2.5 text-center sm:min-w-[130px] dark:border-[#453128] dark:bg-[#1B120E]/80">
                <p className="text-[11px] font-semibold text-[#6D4C41] dark:text-[#D7B48C]">
                  Batas Part
                </p>
                <p className="text-sm font-extrabold text-[#3E2723] dark:text-[#FBF8F4]">
                  Tanpa Batas
                </p>
              </div>
              <div className="flex-1 rounded-2xl border border-[#D7B48C]/60 bg-white/85 px-3.5 py-2.5 text-center sm:min-w-[130px] dark:border-[#453128] dark:bg-[#1B120E]/80">
                <p className="text-[11px] font-semibold text-[#6D4C41] dark:text-[#D7B48C]">
                  Part Sisa
                </p>
                <p className="text-sm font-extrabold text-[#A66E43] dark:text-[#D7B48C]">
                  Tetap Masuk
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Kelola Cookies YouTube */}
        <CookiesPanel
          workerUrl={settings.workerUrl}
          workerOnline={workerStatus === "online"}
          onNotify={notify}
          onRequestConfirm={setConfirmConfig}
        />

        {/* Main Workspace Card with Tabs */}
        <section className="rounded-3xl border border-[#D7B48C]/70 bg-white p-4 shadow-sm sm:p-6 dark:border-[#4A352C] dark:bg-[#241713]">
          {/* Tab Switcher */}
          <div
            role="tablist"
            aria-label="Sumber video"
            className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F5ECE3] p-1.5 dark:bg-[#1B120E]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "youtube"}
              onClick={() => setActiveTab("youtube")}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition sm:text-sm ${
                activeTab === "youtube"
                  ? "bg-[#3E2723] text-[#FBF8F4] shadow-sm dark:bg-[#A66E43] dark:text-white"
                  : "text-[#6D4C41] hover:text-[#3E2723] dark:text-[#D7B48C] dark:hover:text-[#FBF8F4]"
              }`}
            >
              <Youtube className="h-4 w-4 shrink-0" />
              <span className="truncate">Link YouTube</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "upload"}
              onClick={() => setActiveTab("upload")}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition sm:text-sm ${
                activeTab === "upload"
                  ? "bg-[#3E2723] text-[#FBF8F4] shadow-sm dark:bg-[#A66E43] dark:text-white"
                  : "text-[#6D4C41] hover:text-[#3E2723] dark:text-[#D7B48C] dark:hover:text-[#FBF8F4]"
              }`}
            >
              <UploadCloud className="h-4 w-4 shrink-0" />
              <span className="truncate">Upload Video Lokal</span>
            </button>
          </div>

          <div className="mt-5">
            {activeTab === "youtube" ? (
              <YouTubeTab
                workerUrl={settings.workerUrl}
                segmentSeconds={segmentSeconds}
                quality={quality}
                busy={isProcessingActive}
                onChangeSegmentSeconds={setSegmentSeconds}
                onChangeQuality={setQuality}
                onStartSplit={handleStartYouTubeSplit}
                onNotify={notify}
              />
            ) : (
              <LocalUploadTab
                segmentSeconds={segmentSeconds}
                busy={isProcessingActive}
                uploadPercent={uploadState ? uploadState.percent : null}
                onChangeSegmentSeconds={setSegmentSeconds}
                onStartUploadSplit={handleStartUploadSplit}
              />
            )}
          </div>
        </section>

        {/* Active Job Progress & Results */}
        <div ref={resultsAnchorRef} className="space-y-5">
          <ProgressTracker job={activeJob} uploadProgress={uploadState} />

          {activeJob && activeJob.status === "done" && (
            <JobResultsGrid
              job={activeJob}
              workerUrl={settings.workerUrl}
              onRequestDeleteJob={handleRequestDeleteJob}
              deadlineAt={deadlineAt}
              onAutoExpire={(job) => void handleAutoExpire(job)}
              onDownloadStart={handleDownloadStart}
            />
          )}

          {removedNotice && !activeJob && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border border-[#D7B48C]/70 bg-[#F5ECE3] px-4 py-3 text-sm font-semibold text-[#6D4C41] dark:border-[#4A352C] dark:bg-[#34231C] dark:text-[#D7B48C]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#A66E43]" />
              <span className="min-w-0 flex-1 break-words">
                {removedNotice === "delivered" ? MSG_DELIVERED : MSG_EXPIRED}
              </span>
              <button
                type="button"
                onClick={() => setRemovedNotice(null)}
                aria-label="Tutup pemberitahuan"
                className="shrink-0 rounded-lg p-1 text-[#6D4C41] transition hover:bg-[#EADAC9] dark:text-[#D7B48C] dark:hover:bg-[#4A352C]"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* History Panel */}
        <HistoryPanel
          jobs={jobs}
          activeJobId={activeJob?.id || null}
          loading={loadingJobs}
          workerUrl={settings.workerUrl}
          onRefresh={() => void refreshJobs(settings.workerUrl)}
          onSelectJob={(job) => void handleSelectHistoryJob(job)}
          onRequestDeleteJob={handleRequestDeleteJob}
          onRequestClearAll={handleRequestClearAll}
        />
      </main>

      {/* Footer */}
      <footer className="mt-8 border-t border-[#EADAC9] bg-[#F5ECE3]/75 py-5 dark:border-[#3A2820] dark:bg-[#140C09]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-center text-xs text-[#6D4C41] sm:flex-row sm:text-left dark:text-[#D7B48C]">
          <div className="flex items-center gap-2 font-bold text-[#3E2723] dark:text-[#FBF8F4]">
            <img
              src="/logo-mark.png"
              alt="Urus Potong"
              className="h-5 w-5 rounded-md object-contain"
            />
            <span>Urus Potong</span>
          </div>
          <p>Potong video YouTube &amp; lokal secara penuh sampai detik terakhir.</p>
        </div>
      </footer>

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onRequestSave={handleRequestSaveSettings}
      />

      {/* Custom Confirmation Modal */}
      <ConfirmModal
        config={confirmConfig}
        onClose={() => setConfirmConfig(null)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 left-4 z-50 mx-auto flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-xl sm:left-auto sm:mx-0 sm:text-sm"
          style={{
            backgroundColor: toast.tone === "error" ? "#991B1B" : "#3E2723",
            borderColor: toast.tone === "error" ? "#F87171" : "#A66E43",
            color: "#FBF8F4",
          }}
        >
          {toast.tone === "error" ? (
            <XCircle className="h-4 w-4 shrink-0 text-red-200" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#D7B48C]" />
          )}
          <span className="min-w-0 flex-1">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
