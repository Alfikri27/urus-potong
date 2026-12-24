"use client";

import { useState } from "react";
import { Film, Layers, Scissors } from "lucide-react";
import { formatTime, planSegments } from "@/lib/segments";

interface SegmentPreviewProps {
  durationSec: number;
  segmentSeconds: number;
  title?: string;
}

const BAR_SHADES = [
  "bg-[#A66E43]",
  "bg-[#8B5A35]",
  "bg-[#C48B5C]",
  "bg-[#6D4C41]",
  "bg-[#B67E52]",
];

export function SegmentPreview({ durationSec, segmentSeconds }: SegmentPreviewProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const parts = planSegments(durationSec, segmentSeconds);

  if (durationSec <= 0 || parts.length === 0) {
    return null;
  }

  const totalDuration = Math.max(durationSec, 1);
  const lastPart = parts[parts.length - 1];
  const activePart = hoveredIndex ? parts.find((p) => p.index === hoveredIndex) : null;

  // Cap visual bar blocks to 60 slices for ultra-long videos while keeping list 100% full
  const barParts = parts.length <= 60 ? parts : null;

  return (
    <div className="rounded-2xl border border-[#EADAC9] bg-[#F5ECE3]/75 p-4 dark:border-[#3F2C24] dark:bg-[#1E1410]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#A66E43]/15 text-[#A66E43] dark:bg-[#A66E43]/25 dark:text-[#D7B48C]">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#3E2723] dark:text-[#FBF8F4]">
              Timeline & Pratinjau Part Otomatis
            </h3>
            <p className="text-xs text-[#6D4C41] dark:text-[#D7B48C]">
              Total <span className="font-bold text-[#3E2723] dark:text-[#FBF8F4]">{parts.length} Part</span>{" "}
              • FULL sampai detik terakhir ({formatTime(durationSec)})
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#6D4C41] shadow-2xs ring-1 ring-[#D7B48C]/60 dark:bg-[#2B1D17] dark:text-[#D7B48C] dark:ring-[#4A352C]">
          <Scissors className="h-3 w-3 text-[#A66E43]" />
          {lastPart.isRemainder
            ? `Part terakhir (${formatTime(lastPart.durationSec)}) tetap masuk`
            : `Semua part pas ${formatTime(segmentSeconds)}`}
        </span>
      </div>

      {/* Visual Timeline Bar */}
      <div className="mt-3.5">
        <div className="flex h-8 w-full overflow-hidden rounded-xl border border-[#D7B48C]/60 bg-white p-1 dark:border-[#4A352C] dark:bg-[#2B1D17]">
          {barParts ? (
            <div className="flex h-full w-full gap-0.5">
              {barParts.map((part, idx) => {
                const widthPct = Math.max((part.durationSec / totalDuration) * 100, 1.2);
                const isHovered = hoveredIndex === part.index;
                return (
                  <button
                    key={part.index}
                    type="button"
                    onMouseEnter={() => setHoveredIndex(part.index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    onFocus={() => setHoveredIndex(part.index)}
                    onBlur={() => setHoveredIndex(null)}
                    style={{ width: `${widthPct}%` }}
                    title={`${part.fullLabel} (${part.rangeFormatted})`}
                    aria-label={`${part.fullLabel} (${part.rangeFormatted})`}
                    className={`relative h-full min-w-[4px] rounded-md transition-all ${
                      BAR_SHADES[idx % BAR_SHADES.length]
                    } ${
                      isHovered
                        ? "scale-y-105 brightness-110 ring-2 ring-[#3E2723] dark:ring-[#FBF8F4]"
                        : "opacity-90 hover:opacity-100"
                    }`}
                  >
                    {barParts.length <= 12 && (
                      <span className="pointer-events-none hidden truncate px-1 text-[10px] font-bold text-white sm:inline">
                        P{part.index}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-between rounded-md bg-gradient-to-r from-[#6D4C41] via-[#A66E43] to-[#C48B5C] px-3 text-[11px] font-semibold text-white">
              <span>Part 1 (00:00)</span>
              <span>{parts.length} segmen penuh</span>
              <span>Part {parts.length} ({formatTime(durationSec)})</span>
            </div>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#6D4C41] dark:text-[#D7B48C]">
          <span>00:00</span>
          <span className="truncate px-2 font-medium text-[#3E2723] dark:text-[#FBF8F4]">
            {activePart
              ? `${activePart.fullLabel} (${activePart.rangeFormatted}) • ${formatTime(activePart.durationSec)}`
              : `Arahkan ke segmen untuk melihat detail`}
          </span>
          <span>{formatTime(durationSec)}</span>
        </div>
      </div>

      {/* Scrollable full preview list */}
      <div className="mt-3 max-h-56 overflow-y-auto pr-1">
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {parts.map((part) => {
            const isHighlighted = hoveredIndex === part.index;
            return (
              <div
                key={part.index}
                onMouseEnter={() => setHoveredIndex(part.index)}
                onMouseLeave={() => setHoveredIndex(null)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                  isHighlighted
                    ? "border-[#A66E43] bg-white shadow-xs dark:border-[#D7B48C] dark:bg-[#2F201A]"
                    : "border-[#EADAC9] bg-white/85 dark:border-[#3A2820] dark:bg-[#261914]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#F5ECE3] text-[10px] font-bold text-[#3E2723] dark:bg-[#3A2820] dark:text-[#D7B48C]">
                    {part.index}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#3E2723] dark:text-[#FBF8F4]">
                      {part.fullLabel}
                    </p>
                    <p className="text-[11px] text-[#6D4C41] dark:text-[#D7B48C]">
                      {part.rangeFormatted}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {part.isRemainder && (
                    <span className="rounded-md bg-[#A66E43]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#A66E43] dark:bg-[#A66E43]/25 dark:text-[#D7B48C]">
                      Sisa
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#6D4C41] dark:text-[#D7B48C]">
                    <Film className="h-3 w-3 opacity-70" />
                    {formatTime(part.durationSec)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
