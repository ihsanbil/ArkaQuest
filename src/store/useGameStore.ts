// State tunggal klien (Zustand).
//
// ATURAN PERFORMA: komponen 3D membaca `input`, `boostUntil`, dll. lewat
// useGameStore.getState() di dalam useFrame — TIDAK berlangganan (subscribe),
// supaya input joystick tidak memicu re-render React 60x per detik.

import { create } from "zustand";
import type { AnswerResult, CharacterId, GameBackend, PublicQuestion } from "@/lib/backend/types";
import { GameError } from "@/lib/backend/types";
import { suara } from "@/lib/audio";

export type Phase = "loading" | "ready" | "playing" | "quiz" | "finished";
export type Quality = "low" | "mid" | "high";

export type QuizFeedback = {
  result: AnswerResult;
  chosenIndex: number;
};

type ActiveQuiz = {
  question: PublicQuestion;
  openedAtLocal: number;
  feedback: QuizFeedback | null;
  submitting: boolean;
};

type GameState = {
  backend: GameBackend | null;
  phase: Phase;
  character: CharacterId;
  quality: Quality;

  score: number;
  streak: number;
  correctFirstTry: number;
  gatesSolved: number;
  gateCount: number;
  checkpointIndex: number;
  cooldownUntil: number;
  boostUntil: number;
  startedAt: number;
  finishedAt: number;
  finishRank: number | null;

  activeQuiz: ActiveQuiz | null;
  toast: string | null;

  /** Ditulis joystick/keyboard, dibaca Player di useFrame. */
  input: { x: number; y: number; jump: boolean };
  /** Penghitung event untuk Player (dibandingkan per frame, tanpa re-render). */
  knockbackSeq: number;
  respawnSeq: number;
  cheerSeq: number;

  init(backend: GameBackend, character: CharacterId, quality: Quality): void;
  start(): void;
  triggerGate(gateIndex: number): Promise<void>;
  answer(choiceIndex: number): Promise<void>;
  closeQuiz(): void;
  reachCheckpoint(index: number): void;
  fellOff(): void;
  finish(): Promise<void>;
  showToast(text: string): void;
};

const BOOST_MS = 4000;
const FEEDBACK_MS = 1600;

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useGameStore = create<GameState>((set, get) => ({
  backend: null,
  phase: "loading",
  character: "rogue",
  quality: "mid",

  score: 0,
  streak: 0,
  correctFirstTry: 0,
  gatesSolved: 0,
  gateCount: 0,
  checkpointIndex: 0,
  cooldownUntil: 0,
  boostUntil: 0,
  startedAt: 0,
  finishedAt: 0,
  finishRank: null,

  activeQuiz: null,
  toast: null,

  input: { x: 0, y: 0, jump: false },
  knockbackSeq: 0,
  respawnSeq: 0,
  cheerSeq: 0,

  init(backend, character, quality) {
    set({
      backend,
      character,
      quality,
      phase: "ready",
      score: 0,
      streak: 0,
      correctFirstTry: 0,
      gatesSolved: 0,
      gateCount: backend.gateCount(),
      checkpointIndex: 0,
      cooldownUntil: 0,
      boostUntil: 0,
      startedAt: 0,
      finishedAt: 0,
      finishRank: null,
      activeQuiz: null,
      toast: null,
      input: { x: 0, y: 0, jump: false },
    });
  },

  start() {
    suara.mulai();
    set({ phase: "playing", startedAt: Date.now() });
  },

  async triggerGate(gateIndex) {
    const s = get();
    if (!s.backend || s.phase !== "playing") return;
    if (gateIndex !== s.gatesSolved) return; // gate lain bukan giliran
    if (s.cooldownUntil > Date.now()) return; // HUD sudah menampilkan cooldown

    set({ phase: "quiz", input: { x: 0, y: 0, jump: false } });
    try {
      const question = await s.backend.openGate(gateIndex);
      suara.gapura();
      set({ activeQuiz: { question, openedAtLocal: Date.now(), feedback: null, submitting: false } });
    } catch (e) {
      set({ phase: "playing" });
      if (e instanceof GameError && e.code === "COOLDOWN") return;
      get().showToast("Gagal membuka soal. Coba lagi.");
    }
  },

  async answer(choiceIndex) {
    const s = get();
    const quiz = s.activeQuiz;
    if (!s.backend || !quiz || quiz.feedback || quiz.submitting) return;
    set({ activeQuiz: { ...quiz, submitting: true } });

    try {
      const result = await s.backend.submitAnswer(quiz.question.gateIndex, choiceIndex);
      set((st) => ({
        activeQuiz: st.activeQuiz && { ...st.activeQuiz, submitting: false, feedback: { result, chosenIndex: choiceIndex } },
        score: result.totalScore,
        streak: result.streak,
      }));

      if (result.isCorrect) {
        suara.benar();
        set((st) => ({
          gatesSolved: st.gatesSolved + 1,
          correctFirstTry: st.correctFirstTry + (result.attempt === 1 ? 1 : 0),
          boostUntil: Date.now() + FEEDBACK_MS + BOOST_MS,
          cooldownUntil: 0,
          cheerSeq: st.cheerSeq + 1,
        }));
      } else {
        suara.salah();
        set({ cooldownUntil: result.cooldownUntil ?? 0 });
      }
      setTimeout(() => get().closeQuiz(), result.revealIndex !== null ? FEEDBACK_MS + 900 : FEEDBACK_MS);
    } catch {
      set((st) => ({ activeQuiz: st.activeQuiz && { ...st.activeQuiz, submitting: false } }));
      get().showToast("Jawaban gagal dikirim. Coba lagi.");
    }
  },

  closeQuiz() {
    const quiz = get().activeQuiz;
    if (!quiz) return;
    const wrong = quiz.feedback && !quiz.feedback.result.isCorrect;
    set((st) => ({
      activeQuiz: null,
      phase: "playing",
      // Salah → Player memantulkan karakter mundur (dibaca di useFrame).
      knockbackSeq: wrong ? st.knockbackSeq + 1 : st.knockbackSeq,
    }));
  },

  reachCheckpoint(index) {
    if (index > get().checkpointIndex) set({ checkpointIndex: index });
  },

  fellOff() {
    suara.jatuh();
    set((st) => ({ respawnSeq: st.respawnSeq + 1 }));
  },

  async finish() {
    const s = get();
    if (!s.backend || s.phase === "finished") return;
    try {
      const r = await s.backend.reachFinish();
      suara.finis();
      set((st) => ({ phase: "finished", score: r.totalScore, finishRank: r.rank, finishedAt: Date.now(), cheerSeq: st.cheerSeq + 1 }));
    } catch (e) {
      if (e instanceof GameError && e.code === "GATES_INCOMPLETE") get().showToast("Masih ada gapura yang belum terbuka.");
    }
  },

  showToast(text) {
    clearTimeout(toastTimer);
    set({ toast: text });
    toastTimer = setTimeout(() => set({ toast: null }), 2500);
  },
}));
