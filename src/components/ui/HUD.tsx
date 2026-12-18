"use client";

// HUD permainan: skor, progres gapura (deret kawung yang menyala), cooldown, boost.

import Link from "next/link";
import { useEffect, useState } from "react";
import { useGameStore } from "@/store/useGameStore";

export function HUD() {
  const score = useGameStore((s) => s.score);
  const streak = useGameStore((s) => s.streak);
  const gatesSolved = useGameStore((s) => s.gatesSolved);
  const gateCount = useGameStore((s) => s.gateCount);
  const cooldownUntil = useGameStore((s) => s.cooldownUntil);
  const boostUntil = useGameStore((s) => s.boostUntil);
  const toast = useGameStore((s) => s.toast);
  const [now, setNow] = useState(() => Date.now());

  const timed = cooldownUntil > now || boostUntil > now;
  useEffect(() => {
    if (!timed) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [timed]);
  // Catatan: `now` bisa sedikit basi saat cooldown baru diset, tetapi cooldownUntil
  // selalu di masa depan sehingga `timed` tetap true dan interval segera memperbarui.

  const cooldownS = Math.ceil((cooldownUntil - now) / 1000);

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
      <div className="flex items-start justify-between gap-3">
        <div className="rounded-xl border border-arka-500/60 bg-sogan-950/75 px-4 py-2 backdrop-blur-sm">
          <div className="text-[10px] uppercase tracking-[0.2em] text-mori-100/80">Skor</div>
          <div className="font-judul text-2xl leading-none text-arka-500" data-testid="skor">
            {score.toLocaleString("id-ID")}
          </div>
          {streak > 1 && <div className="mt-0.5 text-xs text-arka-400">beruntun ×{streak}</div>}
        </div>

        <div className="flex flex-col items-center rounded-xl border border-arka-500/60 bg-sogan-950/75 px-3 py-2 backdrop-blur-sm">
          <div className="mb-1 text-[10px] uppercase tracking-[0.2em] text-mori-100/80">
            Gapura {gatesSolved}/{gateCount}
          </div>
          <div className="flex gap-1">
            {Array.from({ length: gateCount }, (_, i) => (
              <span
                key={i}
                className={`size-3 rotate-45 rounded-[40%] border ${
                  i < gatesSolved ? "border-arka-400 bg-arka-500 shadow-[0_0_8px_#E09F3E]" : i === gatesSolved ? "border-arka-500 bg-transparent" : "border-mori-100/30"
                }`}
              />
            ))}
          </div>
        </div>

        <Link
          href="/"
          className="pointer-events-auto rounded-xl border border-arka-500/60 bg-sogan-950/75 px-3 py-2 text-sm text-mori-50 backdrop-blur-sm hover:bg-sogan-900"
        >
          Keluar
        </Link>
      </div>

      <div className="mt-3 flex flex-col items-center gap-2">
        {cooldownUntil > now && (
          <div className="rounded-full bg-terakota-700 px-4 py-1.5 text-sm font-semibold text-white shadow-lg" role="status">
            Tarik napas… gapura bisa dicoba lagi dalam {cooldownS} dtk
          </div>
        )}
        {boostUntil > now && cooldownUntil <= now && (
          <div className="rounded-full bg-pisang-700 px-4 py-1.5 text-sm font-semibold text-white shadow-lg">⚡ Semangat pahlawan! Lari +30 %</div>
        )}
        {toast && <div className="rounded-full bg-sogan-900 px-4 py-1.5 text-sm text-mori-50 shadow-lg">{toast}</div>}
      </div>
    </div>
  );
}
