"use client";

import { useEffect, useRef, useState } from "react";
import { DownloadCloud, Timer } from "lucide-react";
import { countdownText, remainingMs, type AutoDeleteView } from "@/lib/autodelete";

interface AutoDeleteBannerProps {
  view: AutoDeleteView;
  deadlineAt: number | null;
  remainingParts: number;
  onExpire: () => void;
}

export function AutoDeleteBanner({
  view,
  deadlineAt,
  remainingParts,
  onExpire,
}: AutoDeleteBannerProps) {
  const [now, setNow] = useState<number>(() => Date.now());
  const firedForRef = useRef<number | null>(null);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (deadlineAt === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [deadlineAt]);

  const left = deadlineAt === null ? null : remainingMs(deadlineAt, now);

  useEffect(() => {
    if (deadlineAt === null || left === null || left > 0) return;
    if (firedForRef.current === deadlineAt) return;
    firedForRef.current = deadlineAt;
    onExpireRef.current();
  }, [deadlineAt, left]);

  if (view === "hidden") return null;

  if (view === "paused" || left === null) {
    return (
      <div
        role="status"
        className="mt-4 flex items-start gap-2 rounded-xl border border-[#D7B48C]/70 bg-[#F5ECE3] px-3 py-2.5 text-xs font-semibold text-[#6D4C41] dark:border-[#4A352C] dark:bg-[#34231C] dark:text-[#D7B48C]"
      >
        <DownloadCloud className="mt-0.5 h-4 w-4 shrink-0 text-[#A66E43]" />
        <span className="min-w-0 break-words">
          Unduhan berlangsung, hitung mundur dijeda. File dihapus otomatis setelah terkirim.
        </span>
      </div>
    );
  }

  const urgent = left <= 10000;
  return (
    <div
      role="timer"
      aria-live="off"
      className={`mt-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
        urgent
          ? "border-amber-400/80 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
          : "border-[#D7B48C]/70 bg-[#F5ECE3] text-[#6D4C41] dark:border-[#4A352C] dark:bg-[#34231C] dark:text-[#D7B48C]"
      }`}
    >
      <Timer className="mt-0.5 h-4 w-4 shrink-0 text-[#A66E43]" />
      <span className="min-w-0 break-words tabular-nums">
        {countdownText(left, remainingParts)}
      </span>
    </div>
  );
}
