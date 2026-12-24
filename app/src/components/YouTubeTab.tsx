"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ClipboardPaste,
  Clock,
  ExternalLink,
  Loader2,
  Scissors,
  Search,
  Sparkles,
  User,
  Youtube,
} from "lucide-react";
import { fetchVideoInfo } from "@/lib/api";
import {
  QUALITY_OPTIONS,
  buildYouTubeEmbedUrl,
  formatDurationLabel,
  formatTime,
  parseYouTubeId,
  type QualityValue,
} from "@/lib/segments";
import type { SplitRequestPayload, VideoInfo } from "@/lib/types";
import { DurationSelector } from "./DurationSelector";
import { SegmentPreview } from "./SegmentPreview";

interface YouTubeTabProps {
  workerUrl: string;
  segmentSeconds: number;
  quality: QualityValue;
  busy: boolean;
  onChangeSegmentSeconds: (seconds: number) => void;
  onChangeQuality: (quality: QualityValue) => void;
  onStartSplit: (payload: SplitRequestPayload) => Promise<void>;
  onNotify: (message: string, tone?: "info" | "error") => void;
}

export function YouTubeTab({
  workerUrl,
  segmentSeconds,
  quality,
  busy,
  onChangeSegmentSeconds,
  onChangeQuality,
  onStartSplit,
  onNotify,
}: YouTubeTabProps) {
  const [url, setUrl] = useState("");
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [videoInfo, setVideoInfo] = useState<VideoInfo | null>(null);
  const lastLoadedVideoIdRef = useRef<string | null>(null);

  const detectedVideoId = parseYouTubeId(url);
  const activeEmbedId = videoInfo?.id || detectedVideoId;

  const loadInfoForUrl = async (targetUrl: string) => {
    const trimmed = targetUrl.trim();
    const vid = parseYouTubeId(trimmed);
    if (!vid) {
      setInfoError(
        "Link YouTube tidak valid. Gunakan format youtube.com/watch?v=..., youtu.be/..., shorts/..., atau live/..."
      );
      return;
    }

    setLoadingInfo(true);
    setInfoError(null);
    try {
      const res = await fetchVideoInfo(workerUrl, trimmed, segmentSeconds);
      setVideoInfo(res.info);
      lastLoadedVideoIdRef.current = res.info.id || vid;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat info video YouTube.";
      setInfoError(msg);
      setVideoInfo(null);
    } finally {
      setLoadingInfo(false);
    }
  };

  // Auto-load metadata when a new valid YouTube link is entered/pasted
  useEffect(() => {
    if (!detectedVideoId) {
      setVideoInfo(null);
      lastLoadedVideoIdRef.current = null;
      return;
    }
    if (detectedVideoId === lastLoadedVideoIdRef.current) return;

    const timer = setTimeout(() => {
      void loadInfoForUrl(url);
    }, 350);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detectedVideoId, url, workerUrl]);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        onNotify("Clipboard kosong.", "error");
        return;
      }
      setUrl(text.trim());
      setInfoError(null);
      onNotify("Link ditempel dari clipboard.");
    } catch {
      onNotify("Akses clipboard ditolak browser. Tempel manual dengan Ctrl+V.", "error");
    }
  };

  const handleSubmitSplit = async () => {
    if (!detectedVideoId) {
      setInfoError("Masukkan link YouTube yang valid terlebih dahulu.");
      return;
    }

    await onStartSplit({
      url: url.trim(),
      segmentSeconds,
      quality,
      title: videoInfo?.title,
      channel: videoInfo?.channel,
      thumbnail: videoInfo?.thumbnail,
      durationSec: videoInfo?.duration,
    });
  };

  const cutButtonLabel = `Potong Per ${formatDurationLabel(segmentSeconds)}`;

  return (
    <div className="space-y-5">
      {/* Input Link Row */}
      <div>
        <label
          htmlFor="youtube-url-input"
          className="mb-2 flex items-center gap-2 text-sm font-bold text-[#3E2723] dark:text-[#FBF8F4]"
        >
          <Youtube className="h-4 w-4 text-[#A66E43]" />
          Tempel Link Video YouTube
        </label>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <input
              id="youtube-url-input"
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setInfoError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void loadInfoForUrl(url);
                }
              }}
              placeholder="https://www.youtube.com/watch?v=... / youtu.be/... / shorts/... / live/..."
              className="w-full rounded-xl border border-[#D7B48C]/85 bg-[#FBF8F4] px-4 py-3 text-sm text-[#3E2723] outline-none transition placeholder:text-[#6D4C41]/55 focus:border-[#A66E43] focus:bg-white focus:ring-2 focus:ring-[#A66E43]/25 dark:border-[#4A352C] dark:bg-[#1B120E] dark:text-[#FBF8F4] dark:placeholder:text-[#D7B48C]/45 dark:focus:bg-[#201611]"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePaste}
              disabled={busy}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D7B48C]/85 bg-[#F5ECE3] px-4 py-3 text-sm font-semibold text-[#3E2723] transition hover:bg-[#EADAC9] disabled:opacity-50 sm:flex-none dark:border-[#4A352C] dark:bg-[#32221B] dark:text-[#FBF8F4] dark:hover:bg-[#3F2B22]"
            >
              <ClipboardPaste className="h-4 w-4 text-[#A66E43] dark:text-[#D7B48C]" />
              Tempel
            </button>

            <button
              type="button"
              onClick={() => void loadInfoForUrl(url)}
              disabled={loadingInfo || !url.trim()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#3E2723] px-4 py-3 text-sm font-semibold text-[#FBF8F4] shadow-xs transition hover:bg-[#53352F] disabled:opacity-50 sm:flex-none dark:bg-[#A66E43] dark:hover:bg-[#8D5A34]"
            >
              {loadingInfo ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Muat Video
            </button>
          </div>
        </div>

        <p className="mt-1.5 text-xs text-[#6D4C41] dark:text-[#D7B48C]/85">
          Mendukung link biasa (<span className="font-mono">watch?v=</span>), pendek (
          <span className="font-mono">youtu.be</span>), <span className="font-mono">shorts</span>,
          dan <span className="font-mono">live</span>.
        </p>

        {infoError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{infoError}</span>
          </div>
        )}
      </div>

      {/* Instant Video Embed + Metadata Card */}
      {activeEmbedId && (
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#EADAC9] bg-[#FBF8F4] p-3.5 lg:grid-cols-12 lg:p-4 dark:border-[#3F2C24] dark:bg-[#1B120E]">
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-[#D7B48C]/60 bg-black shadow-xs dark:border-[#4A352C]">
              <iframe
                key={activeEmbedId}
                src={videoInfo?.embedUrl || buildYouTubeEmbedUrl(activeEmbedId)}
                title={videoInfo?.title || "Pratinjau Video YouTube"}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="aspect-video w-full"
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-col justify-between gap-3 lg:col-span-5">
            {loadingInfo && !videoInfo ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#D7B48C] bg-white/70 p-6 text-center dark:border-[#4A352C] dark:bg-[#241713]">
                <Loader2 className="h-6 w-6 animate-spin text-[#A66E43]" />
                <p className="text-sm font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
                  Mengambil detail video...
                </p>
                <p className="text-xs text-[#6D4C41] dark:text-[#D7B48C]">
                  Menghitung durasi total dan rencana part otomatis.
                </p>
              </div>
            ) : videoInfo ? (
              <div className="flex h-full flex-col justify-between rounded-xl border border-[#EADAC9] bg-white p-3.5 dark:border-[#3F2C24] dark:bg-[#241713]">
                <div>
                  <div className="flex items-start gap-3">
                    {videoInfo.thumbnail && (
                      <img
                        src={videoInfo.thumbnail}
                        alt={videoInfo.title}
                        className="h-14 w-24 shrink-0 rounded-lg border border-[#EADAC9] object-cover dark:border-[#4A352C]"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F5ECE3] px-2 py-0.5 text-[10px] font-bold text-[#A66E43] dark:bg-[#34231C] dark:text-[#D7B48C]">
                        <Sparkles className="h-3 w-3" />
                        Video Siap Dipotong
                      </span>
                      <h3 className="mt-1 line-clamp-2 text-sm font-bold text-[#3E2723] dark:text-[#FBF8F4]">
                        {videoInfo.title}
                      </h3>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5 border-t border-[#EADAC9] pt-3 text-xs text-[#6D4C41] dark:border-[#3D2B24] dark:text-[#D7B48C]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-[#A66E43]" />
                        Channel
                      </span>
                      <span className="truncate font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
                        {videoInfo.channel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#A66E43]" />
                        Durasi Total
                      </span>
                      <span className="font-mono font-bold text-[#3E2723] dark:text-[#FBF8F4]">
                        {videoInfo.durationFormatted || formatTime(videoInfo.duration)}
                      </span>
                    </div>
                  </div>
                </div>

                {videoInfo.webpageUrl && (
                  <a
                    href={videoInfo.webpageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D7B48C]/70 bg-[#FBF8F4] px-3 py-1.5 text-xs font-semibold text-[#6D4C41] transition hover:border-[#A66E43] hover:text-[#3E2723] dark:border-[#4A352C] dark:bg-[#1C130F] dark:text-[#D7B48C]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Buka di YouTube
                  </a>
                )}
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#D7B48C] bg-white/70 p-5 text-center dark:border-[#4A352C] dark:bg-[#241713]">
                <p className="text-xs font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
                  Video terdeteksi! Klik &ldquo;Muat Video&rdquo; untuk melihat durasi dan rencana part.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Duration & Quality Controls */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <label className="mb-2 block text-sm font-bold text-[#3E2723] dark:text-[#FBF8F4]">
            Durasi Potong Per Part
          </label>
          <DurationSelector
            valueSeconds={segmentSeconds}
            onChange={onChangeSegmentSeconds}
            disabled={busy}
          />
        </div>

        <div className="lg:col-span-5">
          <label className="mb-2 block text-sm font-bold text-[#3E2723] dark:text-[#FBF8F4]">
            Pilihan Resolusi Video
          </label>
          <div className="flex flex-wrap gap-2">
            {QUALITY_OPTIONS.map((opt) => {
              const active = quality === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={busy}
                  onClick={() => onChangeQuality(opt.value)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? "bg-[#3E2723] text-[#FBF8F4] shadow-xs dark:bg-[#A66E43] dark:text-white"
                      : "border border-[#D7B48C]/75 bg-white text-[#6D4C41] hover:border-[#A66E43] hover:text-[#3E2723] dark:border-[#4A352C] dark:bg-[#2B1D17] dark:text-[#D7B48C] dark:hover:border-[#A66E43]"
                  } disabled:opacity-50`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2.5 text-xs text-[#6D4C41] dark:text-[#D7B48C]/85">
            Default <span className="font-semibold">720p</span> seimbang antara ketajaman gambar dan
            kecepatan proses potong.
          </p>
        </div>
      </div>

      {/* Instant Recalculated Timeline & Parts Preview */}
      {videoInfo && videoInfo.duration > 0 && (
        <SegmentPreview
          durationSec={videoInfo.duration}
          segmentSeconds={segmentSeconds}
          title={videoInfo.title}
        />
      )}

      {/* Primary Action Button */}
      <div className="flex flex-col gap-3 border-t border-[#EADAC9] pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#3D2B24]">
        <p className="text-xs text-[#6D4C41] dark:text-[#D7B48C]">
          Semua bagian dipotong <span className="font-semibold text-[#3E2723] dark:text-[#FBF8F4]">FULL 100%</span>{" "}
          sampai detik terakhir tanpa batas jumlah part.
        </p>

        <button
          type="button"
          disabled={busy || !detectedVideoId}
          onClick={() => void handleSubmitSplit()}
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
