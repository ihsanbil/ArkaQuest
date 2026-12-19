// Sesi kelas di sisi siswa: bergabung dengan PIN, menyimpan token, membaca
// status room (polling). Token mentah hanya ada di localStorage perangkat ini;
// server menyimpan hash-nya saja.

import type { CharacterId } from "./characters";
import { createLocalStore, safeJson } from "./storage";
import { rpc } from "./supabase";

export type SesiKelas = { token: string; pin: string; roomId: string; nickname: string };

export type PemainPeringkat = { id: string; nickname: string; score: number; solved: number; finish_rank: number | null };

export type StatusRoom = {
  server_now: string;
  room: { id: string; pin: string; title: string; status: "lobby" | "playing" | "finished"; question_count: number; game_mode?: string; started_at: string | null; ends_at: string | null };
  me: { player_id: string; nickname: string; score: number; solved: number; finished_at: string | null; finish_rank: number | null };
  players: PemainPeringkat[];
};

const store = createLocalStore<SesiKelas | null>("arka:kelas", (raw) => {
  const v = safeJson(raw) as SesiKelas | null;
  return v && typeof v.token === "string" && v.token.length === 64 ? v : null;
});

export const sesiKelas = {
  subscribe: store.subscribe,
  snapshot: store.snapshot,
  hapus: () => store.write(null),
};

/** Bergabung ke kelas. Token lama dikirim agar siswa yang refresh kembali sebagai orang yang sama. */
export async function gabungKelas(pin: string, nama: string, character: CharacterId): Promise<SesiKelas> {
  const lama = store.snapshot();
  const r = await rpc<{ room_id: string; player_id: string; nickname: string; token: string }>("join_room", {
    p_pin: pin.trim(),
    p_nickname: nama,
    p_character: character,
    p_rejoin_token: lama && lama.pin === pin.trim() ? lama.token : null,
  });
  const sesi: SesiKelas = { token: r.token, pin: pin.trim(), roomId: r.room_id, nickname: r.nickname };
  store.write(sesi);
  return sesi;
}

export function statusRoom(token: string) {
  return rpc<StatusRoom>("get_room_state", { p_token: token });
}

// ---------------------------------------------------------------------------
// Pulau Arka (migrasi 0003): polling dengan posisi, energi, dan serangan monster.
// ---------------------------------------------------------------------------

export type TemanPulau = PemainPeringkat & { character: string; x: number | null; z: number | null; busy: boolean };
export type KabarSerangan = { id: number; status: "blocked" | "hit" | "shielded" | "fizzled"; points: number; attacker: string; target: string; mine: boolean };
export type SeranganMasuk = { id: number; from: string; expires_at: string; prompt: string; choices: string[] };

export type StatusPulau = Omit<StatusRoom, "players" | "me" | "room"> & {
  room: StatusRoom["room"] & { attacks_enabled: boolean };
  me: StatusRoom["me"] & { energy: number; shield: boolean; boost: boolean; attack_ready_at: string | null };
  players: TemanPulau[];
  incoming: SeranganMasuk | null;
  news: KabarSerangan[];
};

/** Satu panggilan polling (±3 detik). x/z = posisi pemain di Pulau Arka, null bila di tempat lain. */
export function pollRoom(token: string, x: number | null, z: number | null) {
  return rpc<StatusPulau>("poll_room", { p_token: token, p_x: x, p_z: z });
}

/** Kirim monster ke teman yang poinnya lebih tinggi (server memeriksa semua syarat). */
export function kirimMonster(token: string, target: string) {
  return rpc<{ id: number; status: "pending" | "shielded"; energy: number }>("send_monster", { p_token: token, p_target: target });
}

/** Tangkis monster dengan menjawab soal lama. */
export function tangkisMonster(token: string, attackId: number, choice: number) {
  return rpc<{ blocked: boolean; points: number; kunci: number }>("defend_attack", { p_token: token, p_attack_id: attackId, p_choice: choice });
}
