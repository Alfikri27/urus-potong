"use client";

import { Clock } from "lucide-react";
import { QUICK_DURATIONS_MINUTES } from "@/lib/segments";

interface DurationSelectorProps {
  valueSeconds: number;
  onChange: (nextSeconds: number) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function DurationSelector({
  valueSeconds,
  onChange,
  disabled = false,
  compact = false,
}: DurationSelectorProps) {
  const safeSeconds = Math.max(5, Math.floor(valueSeconds || 300));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  const handleMinutesChange = (raw: string) => {
    const parsed = Math.max(0, Math.min(600, Number.parseInt(raw || "0", 10) || 0));
    const total = parsed * 60 + seconds;
    onChange(Math.max(5, total));
  };

  const handleSecondsChange = (raw: string) => {
    const parsed = Math.max(0, Math.min(59, Number.parseInt(raw || "0", 10) || 0));
    const total = minutes * 60 + parsed;
    onChange(Math.max(5, total));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {QUICK_DURATIONS_MINUTES.map((min) => {
          const targetSec = min * 60;
          const active = safeSeconds === targetSec;
          return (
            <button
              key={min}
              type="button"
              disabled={disabled}
              onClick={() => onChange(targetSec)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                active
                  ? "bg-[#3E2723] text-[#FBF8F4] shadow-xs dark:bg-[#A66E43] dark:text-white"
                  : "border border-[#D7B48C]/75 bg-white text-[#6D4C41] hover:border-[#A66E43] hover:text-[#3E2723] dark:border-[#4A352C] dark:bg-[#2B1D17] dark:text-[#D7B48C] dark:hover:border-[#A66E43]"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {min} mnt
            </button>
          );
        })}
      </div>

      <div
        className={`flex flex-wrap items-center gap-2.5 rounded-xl border border-[#EADAC9] bg-[#F5ECE3]/65 px-3 py-2.5 dark:border-[#3F2C24] dark:bg-[#1E1410] ${
          compact ? "text-xs" : "text-sm"
        }`}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D4C41] dark:text-[#D7B48C]">
          <Clock className="h-3.5 w-3.5 text-[#A66E43]" />
          Kustom:
        </span>

        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            max={600}
            disabled={disabled}
            aria-label="Durasi potong kustom (menit)"
            value={minutes}
            onChange={(e) => handleMinutesChange(e.target.value)}
            className="w-16 rounded-lg border border-[#D7B48C]/80 bg-white px-2.5 py-1.5 text-center text-sm font-semibold text-[#3E2723] outline-none focus:border-[#A66E43] focus:ring-2 focus:ring-[#A66E43]/25 disabled:opacity-50 dark:border-[#4A352C] dark:bg-[#2B1D17] dark:text-[#FBF8F4]"
          />
          <span className="text-xs font-medium text-[#6D4C41] dark:text-[#D7B48C]">mnt</span>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            max={59}
            disabled={disabled}
            aria-label="Durasi potong kustom (detik)"
            value={seconds}
            onChange={(e) => handleSecondsChange(e.target.value)}
            className="w-16 rounded-lg border border-[#D7B48C]/80 bg-white px-2.5 py-1.5 text-center text-sm font-semibold text-[#3E2723] outline-none focus:border-[#A66E43] focus:ring-2 focus:ring-[#A66E43]/25 disabled:opacity-50 dark:border-[#4A352C] dark:bg-[#2B1D17] dark:text-[#FBF8F4]"
          />
          <span className="text-xs font-medium text-[#6D4C41] dark:text-[#D7B48C]">dtk</span>
        </div>

        <span className="ml-auto text-[11px] text-[#6D4C41] dark:text-[#D7B48C]/80">
          Min. 5 detik • Tanpa batas jumlah part
        </span>
      </div>
    </div>
  );
}
