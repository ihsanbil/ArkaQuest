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
  /** Energi sesudah menjawab (bertambah 1 bila benar). */
  energi: number;
  /** Jawaban ini mendapat bonus Semangat (poin/XP ×2). */
  berlipat: boolean;
};

/** Skill yang dipakai sendiri. Kirim Monster ada di lib/kelas.ts (hanya kelas live). */
export type Skill = "obor" | "tameng" | "semangat";
export const BIAYA: Record<Skill | "monster", number> = { obor: 1, tameng: 1, semangat: 2, monster: 2 };
export const ENERGI_MAKS = 5;

export type HasilSkill = { energi: number; tameng: boolean; semangat: boolean; /** Obor: indeks tampilan pilihan salah */ hapus: number | null };
export type HasilDuel = { correct: boolean; energi: number; kunci: number };

export type HasilFinis = { rank: number; bonus: number; score: number };

export interface Penilai {
  readonly mode: "latihan" | "kelas";
  readonly jumlah: number;
  ambil(idx: number): Promise<SoalTampil>;
  jawab(idx: number, choice: number): Promise<HasilJawab>;
  selesai(): Promise<HasilFinis | null>;
  /** Pakai skill. Obor berlaku untuk soal yang sedang dikerjakan (indeks idx). */
  skill(s: Skill, idx: number): Promise<HasilSkill>;
  /** Duel monster liar: mengulang soal ke-idx yang SUDAH dijawab benar. */
  duel(idx: number, choice: number): Promise<HasilDuel>;
}

const JEDA_ENERGI_DUEL_MS = 15000; // sama dengan duel_monster (SQL)

// ---------------------------------------------------------------------------

export class PenilaiLatihan implements Penilai {
  readonly mode = "latihan" as const;
  private soal;
  private salah: number[];
  // Energi & skill Mode Latihan disimpan di sini (tanpa server, tanpa poin resmi).
  private energi = 0;
  private semangat = false;
  private oborDi = -1;
  private duelTerakhir = 0;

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
    const berlipat = correct && this.semangat;
    if (correct) {
      this.energi = Math.min(ENERGI_MAKS, this.energi + 1);
      this.semangat = false;
    }
    return { correct, kunci: tampilkan ? s.correctIndex : null, fakta: tampilkan ? s.fakta : "", points: null, score: null, energi: this.energi, berlipat };
  }
  async selesai() {
    return null;
  }
  async skill(sk: Skill, idx: number): Promise<HasilSkill> {
    if (sk === "tameng") throw new Error("SKILL_KELAS"); // tameng menahan serangan teman: hanya di kelas live
    if (this.energi < BIAYA[sk]) throw new Error("ENERGY_LOW");
    let hapus: number | null = null;
    if (sk === "obor") {
      if (this.oborDi === idx) throw new Error("SKILL_ACTIVE");
      const benar = this.soal[idx].correctIndex;
      hapus = [0, 1, 2].filter((i) => i !== benar)[idx % 2];
      this.oborDi = idx;
    } else {
      if (this.semangat) throw new Error("SKILL_ACTIVE");
      this.semangat = true;
    }
    this.energi -= BIAYA[sk];
    return { energi: this.energi, tameng: false, semangat: this.semangat, hapus };
  }
  async duel(idx: number, choice: number): Promise<HasilDuel> {
    const s = this.soal[idx];
    const correct = choice === s.correctIndex;
    if (correct && Date.now() - this.duelTerakhir > JEDA_ENERGI_DUEL_MS) {
      this.energi = Math.min(ENERGI_MAKS, this.energi + 1);
      this.duelTerakhir = Date.now();
    }
    return { correct, energi: this.energi, kunci: s.correctIndex };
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
    const r = await rpc<{ correct: boolean; reveal: number | null; fakta: string | null; points: number; score: number; energy: number; boosted: boolean }>("submit_answer", {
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
      energi: r.energy,
      berlipat: r.boosted,
    };
  }

  async selesai() {
    return rpc<HasilFinis>("reach_finish", { p_token: this.token });
  }

  async skill(sk: Skill): Promise<HasilSkill> {
    // Obor tidak perlu indeks: server memakai soal yang sedang dikerjakan siswa.
    const r = await rpc<{ energy: number; shield: boolean; boost: boolean; hapus: number | null }>("use_skill", { p_token: this.token, p_skill: sk });
    return { energi: r.energy, tameng: r.shield, semangat: r.boost, hapus: r.hapus };
  }

  async duel(idx: number, choice: number): Promise<HasilDuel> {
    const r = await rpc<{ correct: boolean; energy: number; kunci: number }>("duel_monster", { p_token: this.token, p_idx: idx, p_choice: choice });
    return { correct: r.correct, energi: r.energy, kunci: r.kunci };
  }
}
