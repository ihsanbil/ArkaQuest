// Kontrak antara game dan "server". Komponen 3D hanya mengenal interface ini,
// sehingga LocalBackend (Mode Latihan) dan SupabaseBackend (mode kelas) bisa ditukar.

export type AvatarConfig = {
  character: CharacterId;
};

export type CharacterId = "rogue" | "rogue-hooded" | "knight" | "mage" | "barbarian";

/** Soal yang boleh dilihat pemain: TANPA kunci jawaban. */
export type PublicQuestion = {
  gateIndex: number;
  questionId: string;
  prompt: string;
  choices: string[];
  timeLimitS: number;
  attempt: number;
};

export type AnswerResult = {
  isCorrect: boolean;
  pointsAwarded: number;
  totalScore: number;
  streak: number;
  attempt: number;
  responseMs: number;
  /** Epoch ms; terisi bila jawaban salah. */
  cooldownUntil: number | null;
  /** Indeks tampilan jawaban benar; hanya setelah ≥ 2 kali salah. */
  revealIndex: number | null;
};

export type FinishResult = {
  rank: number;
  bonus: number;
  totalScore: number;
};

export interface GameBackend {
  readonly mode: "latihan" | "kelas";
  gateCount(): number;
  openGate(gateIndex: number): Promise<PublicQuestion>;
  submitAnswer(gateIndex: number, choiceIndex: number): Promise<AnswerResult>;
  reachFinish(): Promise<FinishResult>;
}

/** Error dengan kode yang sama seperti RPC SQL (mis. 'COOLDOWN'). */
export class GameError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? code);
  }
}
