// Backend Mode Latihan: seluruh aturan main berjalan di browser, tanpa server.
// Perilakunya meniru RPC SQL (open_gate, submit_answer, reach_finish) agar
// SupabaseBackend nanti bisa menggantikannya tanpa mengubah komponen game.

import type { QuizSet } from "@/data/kuis-demo-pahlawan";
import { GRACE_MS, cooldownSeconds, finishBonus, pointsForCorrect } from "@/lib/scoring";
import { GameError, type AnswerResult, type FinishResult, type GameBackend, type PublicQuestion } from "./types";

type GateState = {
  questionIndex: number;
  /** choiceOrder[indeksTampilan] = indeks asli */
  choiceOrder: number[];
  openedAt: number | null;
  attempts: number;
  solved: boolean;
};

function shuffled(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class LocalBackend implements GameBackend {
  readonly mode = "latihan" as const;
  private gates = new Map<number, GateState>();
  private score = 0;
  private streak = 0;
  private gatesSolved = 0;
  private cooldownUntil = 0;
  private finished = false;

  constructor(private quiz: QuizSet) {}

  gateCount(): number {
    return Math.min(this.quiz.questions.length, 20);
  }

  async openGate(gateIndex: number): Promise<PublicQuestion> {
    if (gateIndex < 0 || gateIndex >= this.gateCount()) throw new GameError("GATE_INVALID");
    if (gateIndex !== this.gatesSolved) throw new GameError("GATE_OUT_OF_ORDER");
    if (this.cooldownUntil > Date.now()) throw new GameError("COOLDOWN");

    let gate = this.gates.get(gateIndex);
    if (!gate) {
      const q = this.quiz.questions[gateIndex];
      gate = { questionIndex: gateIndex, choiceOrder: shuffled(q.choices.length), openedAt: null, attempts: 0, solved: false };
      this.gates.set(gateIndex, gate);
    }
    if (gate.solved) throw new GameError("GATE_ALREADY_SOLVED");
    gate.openedAt = Date.now(); // timer dimulai saat soal dibuka

    const q = this.quiz.questions[gate.questionIndex];
    return {
      gateIndex,
      questionId: q.id,
      prompt: q.prompt,
      choices: gate.choiceOrder.map((i) => q.choices[i]),
      timeLimitS: q.timeLimitS,
      attempt: gate.attempts + 1,
    };
  }

  async submitAnswer(gateIndex: number, choiceIndex: number): Promise<AnswerResult> {
    const gate = this.gates.get(gateIndex);
    if (!gate || gate.openedAt === null || gate.solved) throw new GameError("GATE_NOT_OPEN");
    if (choiceIndex < -1 || choiceIndex >= gate.choiceOrder.length) throw new GameError("CHOICE_INVALID");

    const q = this.quiz.questions[gate.questionIndex];
    const responseMs = Math.max(0, Date.now() - gate.openedAt);
    // choiceIndex = -1 berarti waktu habis.
    const original = choiceIndex >= 0 ? gate.choiceOrder[choiceIndex] : -1;
    const isCorrect = original === q.correctIndex && responseMs <= q.timeLimitS * 1000 + GRACE_MS;
    const attempt = gate.attempts + 1;
    gate.attempts = attempt;
    gate.openedAt = null; // satu pembukaan = satu percobaan

    if (isCorrect) {
      const points = pointsForCorrect(q.points, responseMs, q.timeLimitS, attempt, this.streak);
      this.streak = attempt === 1 ? this.streak + 1 : 0;
      this.score += points;
      this.gatesSolved += 1;
      this.cooldownUntil = 0;
      gate.solved = true;
      return { isCorrect, pointsAwarded: points, totalScore: this.score, streak: this.streak, attempt, responseMs, cooldownUntil: null, revealIndex: null };
    }

    this.streak = 0;
    this.cooldownUntil = Date.now() + cooldownSeconds(attempt) * 1000;
    const revealIndex = attempt >= 2 ? gate.choiceOrder.indexOf(q.correctIndex) : null;
    return { isCorrect, pointsAwarded: 0, totalScore: this.score, streak: 0, attempt, responseMs, cooldownUntil: this.cooldownUntil, revealIndex };
  }

  async reachFinish(): Promise<FinishResult> {
    if (this.gatesSolved < this.gateCount()) throw new GameError("GATES_INCOMPLETE");
    if (this.finished) return { rank: 1, bonus: 0, totalScore: this.score };
    this.finished = true;
    const bonus = finishBonus(1);
    this.score += bonus;
    return { rank: 1, bonus, totalScore: this.score };
  }
}
