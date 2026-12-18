// Penilai: satu-satunya pintu untuk mengambil soal dan menilai jawaban.
//
// Store petualangan tidak tahu apakah ia sedang di Mode Latihan atau kelas:
// ia hanya memanggil `ambil`, `jawab`, dan `selesai`.
//   - PenilaiLatihan: soal + kunci ada di browser (tanpa server, tanpa skor resmi).
//   - PenilaiKelas : soal diambil dari server TANPA kunci; server yang menilai
//                    dan menghitung poin (RPC get_question / submit_answer).

import type { Paket } from "./paket";
import { urutanSoal } from "./paket";
import { rpc } from "./supabase";

export type SoalTampil = { prompt: string; choices: string[] };

export type HasilJawab = {
  correct: boolean;
  /** Indeks tampilan jawaban benar: terisi bila benar, atau setelah 2 kali salah. */
  kunci: number | null;
  fakta: string;
  /** Poin resmi dari server (kelas) atau null (latihan). */
  points: number | null;
  score: number | null;
};

export type HasilFinis = { rank: number; bonus: number; score: number };

export interface Penilai {
  readonly mode: "latihan" | "kelas";
  readonly jumlah: number;
  ambil(idx: number): Promise<SoalTampil>;
  jawab(idx: number, choice: number): Promise<HasilJawab>;
  selesai(): Promise<HasilFinis | null>;
}

// ---------------------------------------------------------------------------

export class PenilaiLatihan implements Penilai {
  readonly mode = "latihan" as const;
  private soal;
  private salah: number[];

  constructor(paket: Paket) {
    this.soal = urutanSoal(paket);
    this.salah = this.soal.map(() => 0);
  }
  get jumlah() {
    return this.soal.length;
  }
  async ambil(idx: number) {
    const s = this.soal[idx];
    return { prompt: s.prompt, choices: s.choices };
  }
  async jawab(idx: number, choice: number): Promise<HasilJawab> {
    const s = this.soal[idx];
    const correct = choice === s.correctIndex;
    if (!correct) this.salah[idx]++;
    const tampilkan = correct || this.salah[idx] >= 2;
    return { correct, kunci: tampilkan ? s.correctIndex : null, fakta: tampilkan ? s.fakta : "", points: null, score: null };
  }
  async selesai() {
    return null;
  }
}

// ---------------------------------------------------------------------------

const JEDA_SALAH_MS = 2000; // sama dengan cooldown di submit_answer (SQL)
const tunggu = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class PenilaiKelas implements Penilai {
  readonly mode = "kelas" as const;
  private salahTerakhir = 0;

  constructor(
    private token: string,
    readonly jumlah: number,
  ) {}

  async ambil(idx: number) {
    const q = await rpc<{ prompt: string; choices: string[] }>("get_question", { p_token: this.token, p_idx: idx });
    return { prompt: q.prompt, choices: q.choices };
  }

  async jawab(idx: number, choice: number): Promise<HasilJawab> {
    // Server menolak jawaban < 2 detik setelah jawaban salah; tunggu sisa jedanya di sini.
    const sisa = this.salahTerakhir + JEDA_SALAH_MS + 150 - Date.now();
    if (sisa > 0) await tunggu(sisa);
    const r = await rpc<{ correct: boolean; reveal: number | null; fakta: string | null; points: number; score: number }>("submit_answer", {
      p_token: this.token,
      p_idx: idx,
      p_choice: choice,
    });
    if (!r.correct) this.salahTerakhir = Date.now();
    return {
      correct: r.correct,
      kunci: r.correct ? choice : r.reveal,
      fakta: r.fakta ?? "",
      points: r.points,
      score: r.score,
    };
  }

  async selesai() {
    return rpc<HasilFinis>("reach_finish", { p_token: this.token });
  }
}
