// Mode permainan kelas live. Kolom rooms.game_mode (migrasi 0002) menyimpan
// pilihan guru; saat ini satu mode utama dipakai: petualangan di Pulau Arka.
// Aturan soal, poin, dan finis tetap sama untuk semua mode (lihat 0001).

import type { WorldId } from "./world/worlds";

export type GameMode = "petualangan";

export type InfoMode = {
  id: GameMode;
  nama: string;
  dunia: WorldId;
  /** Satuan progres di monitor guru, mis. "Prasasti 3". */
  satuan: string;
};

export const MODES: InfoMode[] = [{ id: "petualangan", nama: "Pulau Arka", dunia: "pulau-arka", satuan: "Prasasti" }];

export const infoMode = (id: GameMode | string | null | undefined): InfoMode => MODES.find((m) => m.id === id) ?? MODES[0];
