// Klien Supabase tunggal untuk browser. Hanya memakai URL proyek + publishable
// key (aman dipublikasikan; semua aturan ditegakkan oleh RLS & RPC di server).
// Bila env belum diisi, `supabase` = null dan aplikasi tetap jalan di Mode Latihan.

import { type SupabaseClient, createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

/** Kode galat RPC (mis. "ROOM_NOT_FOUND") → kalimat untuk pengguna. */
const PESAN: Record<string, string> = {
  ROOM_NOT_FOUND: "PIN tidak ditemukan atau kelas sudah selesai.",
  ROOM_LOCKED: "Kelas sudah dikunci oleh guru.",
  ROOM_FULL: "Kelas sudah penuh.",
  NICKNAME_TAKEN: "Nama itu sudah dipakai teman sekelas. Coba tambahkan inisial.",
  NICKNAME_INVALID: "Nama harus 1–20 huruf.",
  PLAYER_KICKED: "Kamu dikeluarkan dari kelas oleh guru.",
  INVALID_TOKEN: "Sesi kelas tidak berlaku lagi. Gabung ulang dengan PIN.",
  ROOM_NOT_PLAYING: "Kelas belum dimulai atau sudah berakhir.",
  HOST_AUTH_REQUIRED: "Masuk sebagai guru terlebih dahulu.",
  QUIZ_SIZE: "Kuis harus berisi 8–12 soal.",
  QUIZ_NOT_FOUND: "Kuis tidak ditemukan.",
  ROOM_NOT_STARTABLE: "Kelas ini sudah dimulai atau sudah selesai.",
  ENERGY_LOW: "Energi belum cukup.",
  SKILL_ACTIVE: "Skill itu masih aktif.",
  SKILL_KELAS: "Tameng menahan monster kiriman teman, jadi hanya berguna di kelas live.",
  ATTACKS_OFF: "Gurumu mematikan serangan antar teman.",
  ATTACK_INVALID: "Monster hanya bisa dikirim ke teman yang poinnya lebih tinggi.",
  TARGET_BUSY: "Teman itu sedang dikejar monster lain.",
  ATTACK_GONE: "Monsternya sudah pergi.",
  COOLDOWN: "Tunggu sebentar, lalu coba lagi.",
  QUESTION_NOT_OPEN: "Buka prasastinya dulu.",
};

export function pesanGalat(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  const kode = Object.keys(PESAN).find((k) => m.includes(k));
  if (kode) return PESAN[kode];
  if (/fetch|network/i.test(m)) return "Koneksi ke server terputus. Periksa internet lalu coba lagi.";
  return m;
}

/** Memanggil RPC dan melempar Error bila gagal (supaya bisa dipakai dengan try/catch). */
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error("Server kelas belum dikonfigurasi.");
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
