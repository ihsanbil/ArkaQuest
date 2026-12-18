"use client";

// Modal soal: DOM biasa di atas kanvas (teks tajam, tanpa biaya 3D).
// Latar Mori + Kawung; teks Sogan (kontras 14,5:1). Tombol 1–4 di keyboard.

import { useEffect, useState } from "react";
import { NILAI_PAHLAWAN } from "@/lib/level/jalanParaPahlawan";
import { useGameStore } from "@/store/useGameStore";
import { BatikPattern } from "./BatikPattern";

const LABELS = ["A", "B", "C", "D"];

export function QuizModal() {
  const quiz = useGameStore((s) => s.activeQuiz);
  const gateCount = useGameStore((s) => s.gateCount);
  const answer = useGameStore((s) => s.answer);
  const [now, setNow] = useState(() => Date.now());

  // Timer lokal (tampilan saja; waktu resmi dihitung backend dari opened_at).
  useEffect(() => {
    if (!quiz || quiz.feedback) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [quiz]);

  const remainingMs = quiz ? quiz.question.timeLimitS * 1000 - (now - quiz.openedAtLocal) : 0;

  useEffect(() => {
    if (quiz && !quiz.feedback && !quiz.submitting && remainingMs <= 0) void answer(-1); // waktu habis
  }, [quiz, remainingMs, answer]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const i = ["1", "2", "3", "4"].indexOf(e.key);
      if (i >= 0 && quiz && i < quiz.question.choices.length) void answer(i);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quiz, answer]);

  if (!quiz) return null;
  const { question, feedback } = quiz;
  const result = feedback?.result;
  const ratio = Math.max(0, Math.min(1, remainingMs / (question.timeLimitS * 1000)));

  return (
    <div className="absolute inset-0 z-30 flex items-end justify-center bg-sogan-950/45 p-3 sm:items-center" role="dialog" aria-modal aria-label="Soal">
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border-2 border-arka-500 bg-mori-50 text-sogan-950 shadow-2xl">
        <BatikPattern motif={result && !result.isCorrect ? "parang" : "kawung"} opacity={result && !result.isCorrect ? 0.08 : 0.06} />

        <div className="relative flex items-center justify-between bg-sogan-900 px-4 py-2 text-sm text-mori-50">
          <span className="font-judul tracking-wide text-arka-500">Gapura {NILAI_PAHLAWAN[question.gateIndex % NILAI_PAHLAWAN.length]}</span>
          <span>
            Soal {question.gateIndex + 1}/{gateCount}
            {question.attempt > 1 && <span className="ml-2 text-arka-400">· percobaan {question.attempt}</span>}
          </span>
        </div>
        <div className="relative h-1.5 bg-mori-100">
          <div className="h-full bg-arka-500 transition-[width] duration-100 ease-linear" style={{ width: `${(feedback ? 0 : ratio) * 100}%` }} />
        </div>

        <div className="relative p-4 sm:p-6">
          <p className="mb-4 text-lg font-semibold leading-snug sm:text-xl">{question.prompt}</p>

          <div className="grid gap-2 sm:grid-cols-2">
            {question.choices.map((choice, i) => {
              const chosen = feedback?.chosenIndex === i;
              const reveal = result?.revealIndex === i;
              let style = "border-kayu-600/40 bg-white/70 hover:border-arka-500 hover:bg-white";
              if (chosen && result?.isCorrect) style = "border-pisang-700 bg-pisang-700 text-white";
              else if (chosen) style = "border-terakota-700 bg-terakota-700 text-white";
              else if (reveal) style = "border-pisang-700 bg-pisang-700/15";
              return (
                <button
                  key={i}
                  type="button"
                  disabled={!!feedback || quiz.submitting}
                  onClick={() => void answer(i)}
                  className={`flex min-h-12 items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-base font-medium transition-colors disabled:cursor-default ${style}`}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sogan-950 text-sm font-bold text-arka-500">{LABELS[i]}</span>
                  <span>{choice}</span>
                  {chosen && <span className="ml-auto text-lg" aria-hidden>{result?.isCorrect ? "✓" : "✕"}</span>}
                </button>
              );
            })}
          </div>

          {result && (
            <div className={`mt-4 rounded-xl px-4 py-3 text-center font-semibold ${result.isCorrect ? "bg-pisang-700 text-white" : "bg-terakota-700 text-white"}`} role="status">
              {result.isCorrect ? (
                <>
                  ✓ Benar! +{result.pointsAwarded} poin{result.streak > 1 && ` · beruntun ×${result.streak}`} — gapura terbuka!
                </>
              ) : feedback?.chosenIndex === -1 ? (
                <>✕ Waktu habis. Pantang menyerah — coba lagi setelah jeda.</>
              ) : (
                <>✕ Belum tepat. Pantang menyerah — coba lagi setelah jeda.</>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
