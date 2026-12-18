// Pembungkus kecil localStorage untuk useSyncExternalStore.
// - `snapshot()` mengembalikan objek yang SAMA selama isi kunci tidak berubah
//   (syarat useSyncExternalStore agar tidak render tanpa henti).
// - `write()` menyimpan lalu memberi tahu semua komponen yang berlangganan.
// - Semua akses dibungkus try/catch: localStorage bisa diblokir (mode privat/iframe).

export function createLocalStore<T>(key: string, parse: (raw: string | null) => T) {
  const listeners = new Set<() => void>();
  let cache: { raw: string | null; value: T } | null = null;

  const read = (): string | null => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  };

  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    snapshot(): T {
      const raw = read();
      if (!cache || cache.raw !== raw) cache = { raw, value: parse(raw) };
      return cache.value;
    },
    /** Menyimpan nilai apa pun yang bisa di-JSON-kan; null = hapus kunci. */
    write(value: unknown) {
      try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // diabaikan: data hanya tidak tersimpan
      }
      listeners.forEach((l) => l());
    },
  };
}

/** JSON.parse yang tidak melempar error. */
export function safeJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
