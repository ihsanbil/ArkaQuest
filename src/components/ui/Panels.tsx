"use client";

// Panel yang muncul karena interaksi: dialog NPC, prasasti/soal Penjaga,
// dan bilah pertarungan. Panel soal menempel di bawah agar dunia tetap terlihat.

import { useEffect } from "react";
import { useGameStore } from "@/store/useGameStore";
import { BatikPattern } from "./BatikPattern";
import { Icon } from "./Icon";

const LETTERS = ["A", "B", "C", "D"];

export function DialogBox() {
  const dialog = useGameStore((s) => s.dialog);
  const advance = useGameStore((s) => s.advanceDialog);
  if (!dialog) return null;
  const last = dialog.index === dialog.lines.length - 1;
  return (
    <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <button type="button" onClick={advance} className="panel-sogan relative w-full max-w-2xl overflow-hidden px-5 py-4 text-left" data-testid="dialog">
        <BatikPattern motif="kawung" color="#D4AF37" opacity={0.06} />
        <div className="relative">
          <div className="font-judul text-lg text-arka-500">{dialog.speaker}</div>
          <p className="mt-1 text-base leading-relaxed text-mori-50">{dialog.lines[dialog.index]}</p>
          <div className="mt-2 flex items-center justify-end gap-2 text-xs text-mori-100/70">
            {dialog.index + 1}/{dialog.lines.length}
            <span className="rounded border border-mori-100/40 px-1.5">E</span>
            {last ? "selesai" : "lanjut"}
          </div>
        </div>
      </button>
    </div>
  );
}

export function QuizPanel() {
  const quiz = useGameStore((s) => s.quiz);
  const answer = useGameStore((s) => s.answerQuiz);
  const next = useGameStore((s) => s.continueQuiz);
  const bank = useGameStore((s) => s.bank);

  // Tombol 1–4 untuk menjawab, Enter/E untuk lanjut.
  useEffect(() => {
    if (!quiz) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^Digit[1-4]$/.test(e.code) && !quiz.result) answer(Number(e.code.slice(5)) - 1);
      else if ((e.code === "Enter" || e.code === "KeyE") && quiz.result) next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quiz, answer, next]);

  if (!quiz) return null;
  const soal = bank[quiz.soalId];
  const title = quiz.source === "penjaga" ? "Pertanyaan Penjaga Candi" : quiz.source === "gerbangKeberanian" ? "Prasasti Gerbang Keberanian" : "Prasasti Gerbang Kejujuran";
  const wrong = quiz.result === "wrong";

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <div className="panel-mori relative w-full max-w-2xl overflow-hidden" role="dialog" aria-label={title} data-testid="soal">
        <BatikPattern motif={wrong ? "parang" : "kawung"} color={wrong ? "#9B2226" : "#2C1A11"} opacity={0.06} />
        <div className="relative flex items-center justify-between bg-sogan-900 px-4 py-2">
          <span className="font-judul text-arka-500">{title}</span>
          {quiz.source === "penjaga" && <BattleBar />}
        </div>
        <div className="relative p-4">
          <p className="text-lg font-semibold leading-snug text-sogan-950">{soal.prompt}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {soal.choices.map((c, i) => {
              const picked = quiz.picked === i;
              const isAnswer = i === soal.correctIndex;
              const showCorrect = (quiz.result === "correct" && picked) || (wrong && quiz.reveal && isAnswer);
              const tone = showCorrect
                ? "border-pisang-700 bg-pisang-700 text-white"
                : wrong && picked
                  ? "border-terakota-700 bg-terakota-700 text-white"
                  : "border-kayu-600/40 bg-white/70 text-sogan-950 hover:border-arka-500 hover:bg-white";
              return (
                <button
                  key={i}
                  type="button"
                  disabled={quiz.result !== null}
                  onClick={() => answer(i)}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left font-semibold transition ${tone}`}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sogan-900 text-sm text-arka-500">{LETTERS[i]}</span>
                  <span className="flex-1">{c}</span>
                  {showCorrect && <Icon name="benar" />}
                  {wrong && picked && <Icon name="salah" />}
                </button>
              );
            })}
          </div>
          {quiz.result && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className={`text-sm ${quiz.result === "correct" ? "text-pisang-700" : "text-terakota-700"}`}>
                {quiz.result === "correct"
                  ? soal.fakta || "Benar!"
                  : quiz.reveal
                    ? `Jawabannya ${soal.choices[soal.correctIndex]}. ${soal.fakta}`.trim()
                    : quiz.source === "penjaga"
                      ? "Belum tepat. Penjaga menyerang balik."
                      : "Belum tepat. Baca lagi pertanyaannya, lalu coba sekali lagi."}
              </p>
              <button type="button" onClick={next} autoFocus className="rounded-xl bg-arka-500 px-5 py-2 font-bold text-sogan-950 hover:bg-arka-400">
                {quiz.result === "correct" || quiz.source === "penjaga" ? "Lanjut" : "Coba lagi"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Energi Penjaga dan kesempatan pemain, tampil di kepala panel soal. */
function BattleBar() {
  const hp = useGameStore((s) => s.guardian.hp);
  const hearts = useGameStore((s) => s.guardian.hearts);
  return (
    <div className="flex items-center gap-4 text-xs text-mori-100">
      <div className="flex items-center gap-1" aria-label={`Energi Penjaga ${hp} dari 3`}>
        Penjaga
        {[0, 1, 2].map((i) => (
          <span key={i} className={`h-2 w-5 rounded-sm ${i < hp ? "bg-terakota-700" : "bg-sogan-950"}`} />
        ))}
      </div>
      <div className="flex items-center gap-1" aria-label={`Kesempatan ${hearts} dari 3`}>
        Kamu
        {[0, 1, 2].map((i) => (
          <Icon key={i} name="arka" size={14} className={i < hearts ? "text-arka-500" : "text-sogan-950"} />
        ))}
      </div>
    </div>
  );
}
