// Rumus skor ArkaQuest. HARUS identik dengan fungsi SQL `submit_answer` dan
// `reach_finish` di supabase/migrations/0001_init.sql (lihat docs/02-gdd.md §6).

export const GRACE_MS = 1500; // toleransi latensi jaringan

/** Faktor percobaan: 1 → 100 %, 2 → 50 %, ≥ 3 → 25 %. */
export function attemptFactor(attempt: number): number {
  if (attempt <= 1) return 1;
  if (attempt === 2) return 0.5;
  return 0.25;
}

/**
 * Poin untuk jawaban BENAR.
 * @param streakBefore jumlah gate sebelumnya yang benar berturut-turut di percobaan pertama
 */
export function pointsForCorrect(
  basePoints: number,
  responseMs: number,
  timeLimitS: number,
  attempt: number,
  streakBefore: number,
): number {
  const timeFactor = 1 - 0.5 * Math.min(responseMs / (timeLimitS * 1000), 1);
  const streakBonus = attempt === 1 ? Math.min(streakBefore, 5) * 100 : 0;
  return Math.round(basePoints * timeFactor * attemptFactor(attempt)) + streakBonus;
}

/** Lama cooldown setelah jawaban salah ke-n: 5, 7, 9, 11, 11, ... detik. */
export function cooldownSeconds(attempt: number): number {
  return Math.min(5 + 2 * (attempt - 1), 11);
}

/** Bonus mencapai garis finis berdasarkan peringkat. */
export function finishBonus(rank: number): number {
  if (rank === 1) return 500;
  if (rank === 2) return 300;
  if (rank === 3) return 200;
  return 100;
}
