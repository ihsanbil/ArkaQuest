/** Id karakter = nama file model di public/models/characters/<id>.glb */
export type CharacterId = "rogue" | "rogue-hooded" | "knight" | "mage" | "barbarian";

// Lima karakter KayKit (CC0) dengan nama bernuansa Nusantara.
export const CHARACTERS: { id: CharacterId; nama: string; peran: string; warna: string }[] = [
  { id: "rogue", nama: "Pengembara", peran: "lincah & ingin tahu", warna: "#2D6A4F" },
  { id: "knight", nama: "Kesatria", peran: "teguh & jujur", warna: "#8C7B66" },
  { id: "mage", nama: "Cendekia", peran: "bijak & tekun", warna: "#4B3A6B" },
  { id: "barbarian", nama: "Pendekar", peran: "berani & kuat", warna: "#3F5A6B" },
  { id: "rogue-hooded", nama: "Penjelajah", peran: "pantang menyerah", warna: "#1F6B3A" },
];

// Pilihan karakter disimpan di localStorage. Dibaca lewat useSyncExternalStore
// supaya aman untuk SSR (server selalu memakai DEFAULT_CHARACTER).
const STORAGE_KEY = "arka:karakter";
export const DEFAULT_CHARACTER: CharacterId = "rogue";
const listeners = new Set<() => void>();

export function getSavedCharacter(): CharacterId {
  const v = window.localStorage.getItem(STORAGE_KEY);
  return CHARACTERS.some((c) => c.id === v) ? (v as CharacterId) : DEFAULT_CHARACTER;
}

export function saveCharacter(id: CharacterId) {
  window.localStorage.setItem(STORAGE_KEY, id);
  listeners.forEach((l) => l());
}

export function subscribeCharacter(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
