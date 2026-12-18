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
