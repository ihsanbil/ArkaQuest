// Deteksi kasar kelas perangkat untuk memilih kualitas render awal.
// PerformanceMonitor (drei) dapat menurunkan kualitas lagi saat FPS jatuh.

import type { Quality } from "@/store/useGameStore";

export function isTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
}

export function detectQuality(): Quality {
  if (typeof navigator === "undefined") return "mid";
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (isTouchDevice()) return mem <= 3 || cores <= 4 ? "low" : "mid";
  return mem >= 8 && cores >= 8 ? "high" : "mid";
}
