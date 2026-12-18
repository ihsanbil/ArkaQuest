"use client";

// Layar pembuka (sebelum mulai) dan layar finis "Penjaga Cahaya Arka".

import Link from "next/link";
import { useGameStore } from "@/store/useGameStore";
import { BatikPattern } from "./BatikPattern";

export function StartOverlay({ loading, touch }: { loading: boolean; touch: boolean }) {
  const phase = useGameStore((s) => s.phase);
  const gateCount = useGameStore((s) => s.gateCount);
  const start = useGameStore((s) => s.start);
  if (phase !== "ready" && phase !== "loading") return null;

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-sogan-950/70 p-4 backdrop-blur-[2px]">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border-2 border-arka-500 bg-sogan-900 p-6 text-center shadow-2xl">
        <BatikPattern motif="kawung" color="#D4AF37" opacity={0.07} />
        <div className="relative">
          <p className="text-xs uppercase tracking-[0.3em] text-mori-100/70">Mode Latihan</p>
          <h1 className="kilau-arka mt-1 font-judul text-3xl">Jalan Para Pahlawan</h1>
          <p className="mt-3 text-sm leading-relaxed text-mori-100">
            Tempuh lintasan menuju puncak. Setiap <b className="text-arka-500">gapura</b> hanya terbuka bila soalnya dijawab benar. Ada {gateCount} gapura.
          </p>
          <ul className="mt-4 space-y-1 text-left text-sm text-mori-100/90">
            {touch ? (
              <>
                <li>🕹️ Geser joystick di kiri untuk bergerak</li>
                <li>⬆️ Tombol LOMPAT di kanan</li>
              </>
            ) : (
              <>
                <li>⌨️ WASD / panah untuk bergerak</li>
                <li>⬆️ Spasi untuk lompat · 1–4 untuk menjawab</li>
              </>
            )}
            <li>✕ Jawaban salah = terpental + jeda, lalu boleh mencoba lagi</li>
          </ul>
          <button
            type="button"
            disabled={loading}
            onClick={start}
            className="mt-6 w-full rounded-xl bg-arka-500 py-3 text-lg font-bold text-sogan-950 shadow-lg transition hover:bg-arka-400 disabled:opacity-60"
          >
            {loading ? "Memuat dunia…" : "Mulai Petualangan"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function FinishScreen({ onRestart }: { onRestart: () => void }) {
  const phase = useGameStore((s) => s.phase);
  const score = useGameStore((s) => s.score);
  const gateCount = useGameStore((s) => s.gateCount);
  const correctFirstTry = useGameStore((s) => s.correctFirstTry);
  const startedAt = useGameStore((s) => s.startedAt);
  const finishedAt = useGameStore((s) => s.finishedAt);
  if (phase !== "finished") return null;

  const seconds = Math.round((finishedAt - startedAt) / 1000);
  const accuracy = gateCount ? Math.round((correctFirstTry / gateCount) * 100) : 0;

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-sogan-950/55 p-4">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border-2 border-arka-500 bg-sogan-900 p-6 text-center shadow-2xl" role="dialog" aria-label="Hasil">
        <BatikPattern motif="kawung" color="#D4AF37" opacity={0.08} />
        <div className="relative">
          <p className="text-xs uppercase tracking-[0.3em] text-mori-100/70">Gelar diraih</p>
          <h2 className="kilau-arka mt-1 font-judul text-3xl">Penjaga Cahaya Arka</h2>
          <div className="mt-5 font-judul text-5xl text-arka-500" data-testid="skor-akhir">
            {score.toLocaleString("id-ID")}
          </div>
          <div className="text-sm text-mori-100/80">poin</div>
          <dl className="mt-5 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-sogan-950/60 p-3">
              <dt className="text-mori-100/70">Benar sekali coba</dt>
              <dd className="text-xl font-bold text-mori-50">
                {correctFirstTry}/{gateCount} <span className="text-sm text-arka-400">({accuracy}%)</span>
              </dd>
            </div>
            <div className="rounded-xl bg-sogan-950/60 p-3">
              <dt className="text-mori-100/70">Waktu tempuh</dt>
              <dd className="text-xl font-bold text-mori-50">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
              </dd>
            </div>
          </dl>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <button type="button" onClick={onRestart} className="rounded-xl bg-arka-500 py-3 font-bold text-sogan-950 hover:bg-arka-400">
              Main Lagi
            </button>
            <Link href="/" className="rounded-xl border-2 border-arka-500 py-3 font-bold text-arka-500 hover:bg-sogan-950">
              Beranda
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
