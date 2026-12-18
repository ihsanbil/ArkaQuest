// Progres pemain (XP, level, koin, wilayah, pencapaian), disimpan di perangkat
// lewat localStorage. Tanpa akun dan tanpa server: cocok untuk MVP single-player.

export type Profile = {
  xp: number;
  coins: number;
  completed: string[]; // id wilayah yang sudah selesai
  achievements: string[];
};

export const XP_PER_LEVEL = 150;

/** XP yang didapat dari satu soal, menurut percobaan ke berapa jawaban benar ditemukan. */
export function xpForAnswer(attempt: number): number {
  return attempt === 1 ? 30 : attempt === 2 ? 15 : 5;
}

export function levelOf(xp: number) {
  const level = 1 + Math.floor(xp / XP_PER_LEVEL);
  return { level, into: xp % XP_PER_LEVEL, need: XP_PER_LEVEL };
}

export const ACHIEVEMENTS = {
  tanpaRagu: { nama: "Tanpa Ragu", syarat: "Semua soal di satu wilayah benar pada percobaan pertama" },
  pemburuKoin: { nama: "Pemburu Koin", syarat: "Kumpulkan semua koin di satu wilayah" },
  penaklukPenjaga: { nama: "Penakluk Penjaga", syarat: "Kalahkan Penjaga Candi" },
} as const;
export type AchievementId = keyof typeof ACHIEVEMENTS;

const KEY = "arka:profil";
const EMPTY: Profile = { xp: 0, coins: 0, completed: [], achievements: [] };

export function loadProfile(): Profile {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const p = JSON.parse(raw) as Partial<Profile>;
    return {
      xp: Number(p.xp) || 0,
      coins: Number(p.coins) || 0,
      completed: Array.isArray(p.completed) ? p.completed : [],
      achievements: Array.isArray(p.achievements) ? p.achievements : [],
    };
  } catch {
    return { ...EMPTY }; // localStorage bisa diblokir (mode privat/sandbox)
  }
}

export function saveProfile(p: Profile) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // diabaikan: progres hanya tidak tersimpan
  }
  profileListeners.forEach((l) => l());
}

// Untuk useSyncExternalStore di beranda.
const profileListeners = new Set<() => void>();
let cached: { raw: string | null; value: Profile } | null = null;
export function subscribeProfile(l: () => void) {
  profileListeners.add(l);
  return () => profileListeners.delete(l);
}
/** Snapshot stabil (objek sama selama isi localStorage tidak berubah). */
export function profileSnapshot(): Profile {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {}
  if (!cached || cached.raw !== raw) cached = { raw, value: loadProfile() };
  return cached.value;
}
export const EMPTY_PROFILE = EMPTY;
