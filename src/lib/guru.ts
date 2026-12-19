// Akses data untuk guru: login (Supabase Auth email + password), kuis, room,
// dan data monitor. Semua penulisan lewat RPC; pembacaan langsung dibatasi RLS
// (guru hanya melihat kuis & room miliknya).

import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import type { Soal } from "@/data/soal-lembah-pahlawan";
import { rpc, supabase } from "./supabase";

/** Sesi login guru; `undefined` = masih memeriksa. */
export function useSesiGuru(): Session | null | undefined {
  const [sesi, setSesi] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSesi(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesi(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return sesi;
}

export async function masukGuru(email: string, password: string, daftar: boolean) {
  if (!supabase) throw new Error("Server kelas belum dikonfigurasi.");
  const { data, error } = daftar ? await supabase.auth.signUp({ email, password }) : await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(terjemahAuth(error.message));
  if (daftar && !data.session) throw new Error("Akun dibuat. Periksa email untuk konfirmasi, lalu masuk.");
}

export async function keluarGuru() {
  await supabase?.auth.signOut();
}

function terjemahAuth(m: string) {
  if (/invalid login/i.test(m)) return "Email atau kata sandi salah.";
  if (/already registered/i.test(m)) return "Email sudah terdaftar. Pilih Masuk.";
  if (/password/i.test(m) && /6/.test(m)) return "Kata sandi minimal 6 karakter.";
  if (/not confirmed/i.test(m)) return "Email belum dikonfirmasi.";
  if (/rate limit/i.test(m)) return "Terlalu banyak percobaan. Tunggu sebentar.";
  return m;
}

// ---------------------------------------------------------------------------
// Kuis & room
// ---------------------------------------------------------------------------

export type KuisRingkas = { id: string; title: string; updated_at: string; jumlah: number };
export type RoomRingkas = { id: string; pin: string; title: string; status: string; created_at: string };

export async function daftarKuis(): Promise<KuisRingkas[]> {
  const { data, error } = await supabase!.from("quiz_sets").select("id,title,updated_at,questions(count)").order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((q) => ({ id: q.id, title: q.title, updated_at: q.updated_at, jumlah: (q.questions as unknown as { count: number }[])[0]?.count ?? 0 }));
}

export async function daftarRoom(): Promise<RoomRingkas[]> {
  const { data, error } = await supabase!.from("rooms").select("id,pin,title,status,created_at").order("created_at", { ascending: false }).limit(8);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Soal sebuah kuis (urut posisi), untuk diubah di editor. */
export async function soalKuis(id: string): Promise<Soal[]> {
  const { data, error } = await supabase!.from("questions").select("position,prompt,choices,correct_index,fakta").eq("quiz_set_id", id).order("position");
  if (error) throw new Error(error.message);
  return (data ?? []).map((q) => ({ id: `g${q.position + 1}`, prompt: q.prompt, choices: q.choices as string[], correctIndex: q.correct_index, fakta: q.fakta }));
}

export function simpanKuis(id: string | null, judul: string, soal: Soal[]) {
  return rpc<string>("save_quiz", {
    p_id: id,
    p_title: judul,
    p_questions: soal.map((s) => ({ prompt: s.prompt, choices: s.choices, correct_index: s.correctIndex, fakta: s.fakta })),
  });
}

export async function hapusKuis(id: string) {
  const { error } = await supabase!.from("quiz_sets").delete().eq("id", id);
  if (error) throw new Error(/foreign key/i.test(error.message) ? "Kuis ini sudah dipakai di kelas, jadi tidak bisa dihapus." : error.message);
}

export function bukaKelas(quizId: string, durasiMenit: number) {
  return rpc<{ id: string }>("create_room", { p_quiz_set_id: quizId, p_duration_s: durasiMenit * 60 });
}

// ---------------------------------------------------------------------------
// Monitor
// ---------------------------------------------------------------------------

export type SiswaMonitor = {
  id: string;
  nickname: string;
  character: string;
  score: number;
  solved: number;
  first_try: number;
  wrong: number;
  streak: number;
  finished_at: string | null;
  finish_rank: number | null;
  last_seen: string;
  attempts: number[];
  /** Pulau Arka (migrasi 0003) */
  energy: number;
  x: number | null;
  z: number | null;
};

/** Kabar serangan monster antar siswa untuk layar proyektor. */
export type SeranganMonitor = { id: number; status: "pending" | "blocked" | "hit" | "shielded" | "fizzled"; points: number; attacker: string; target: string; at: string };

export type SoalMonitor = {
  position: number;
  prompt: string;
  choices: string[];
  correct_index: number;
  answered: number;
  first_try: number;
  wrong: number;
  choice_counts: number[];
};

export type DataMonitor = {
  server_now: string;
  room: {
    id: string;
    pin: string;
    title: string;
    status: "lobby" | "playing" | "finished";
    question_count: number;
    duration_s: number;
    is_locked: boolean;
    started_at: string | null;
    ends_at: string | null;
    attacks_enabled: boolean;
  };
  players: SiswaMonitor[];
  questions: SoalMonitor[];
  attacks: SeranganMonitor[];
};

export const monitor = {
  ambil: (roomId: string) => rpc<DataMonitor>("room_monitor", { p_room_id: roomId }),
  mulai: (roomId: string) => rpc("start_room", { p_room_id: roomId, p_countdown_s: 5 }),
  akhiri: (roomId: string) => rpc("end_room", { p_room_id: roomId }),
  kunci: (roomId: string, locked: boolean) => rpc("set_room_lock", { p_room_id: roomId, p_locked: locked }),
  keluarkan: (playerId: string) => rpc("kick_player", { p_player_id: playerId }),
  serangan: (roomId: string, aktif: boolean) => rpc("set_room_attacks", { p_room_id: roomId, p_enabled: aktif }),
};

/** Nama tantangan untuk siswa yang sedang mengerjakan soal ke-`solved`. */
export function posisiSiswa(solved: number, jumlah: number, selesai: boolean): string {
  if (selesai) return "Selesai";
  if (solved >= jumlah) return "Menuju finis";
  // Pulau Arka: semua soal kecuali tiga terakhir ada di prasasti; tiga terakhir melawan Penjaga Candi.
  const prasasti = Math.max(0, jumlah - 3);
  return solved < prasasti ? `Prasasti ${solved + 1}/${prasasti}` : "Penjaga Candi";
}

/** Rekap CSV (pemisah titik koma untuk Excel/Sheets berbahasa Indonesia). */
export function csvMonitor(d: DataMonitor): string {
  const sel = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const n = d.room.question_count;
  const kepala = ["Peringkat", "Nama", "Poin", "Soal selesai", "Benar sekali coba", "Jawaban salah", "Urutan finis", ...Array.from({ length: n }, (_, i) => `Soal ${i + 1} (percobaan)`)];
  const baris = d.players.map((p, i) => [i + 1, p.nickname, p.score, p.solved, p.first_try, p.wrong, p.finish_rank ?? "-", ...Array.from({ length: n }, (_, k) => p.attempts[k] ?? 0)]);
  const soal = [[], ["Statistik soal"], ["No", "Pertanyaan", "Menjawab", "Benar sekali coba", "Jawaban salah"], ...d.questions.map((q) => [q.position + 1, q.prompt, q.answered, q.first_try, q.wrong])];
  return "\uFEFF" + [kepala, ...baris, ...soal].map((r) => r.map(sel).join(";")).join("\r\n");
}

export function unduhTeks(nama: string, isi: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([isi], { type: "text/csv;charset=utf-8" }));
  a.download = nama;
  a.click();
  URL.revokeObjectURL(a.href);
}
