// Bus kejadian efek visual ("juice"): store dan komponen 3D melapor kejadian
// (jawaban benar, terkena monster, ambil koin ...), lalu partikel, angka
// melayang, guncangan kamera, dan kilatan layar bereaksi. Tanpa three.js dan
// tanpa state React, jadi aman dipanggil dari mana saja (termasuk useFrame).

export type JenisEfek = "benar" | "salah" | "kena" | "koin" | "prasasti" | "skill" | "monsterKalah" | "mendarat" | "finis";
export type Efek = {
  jenis: JenisEfek;
  /** Teks angka melayang di atas kepala pemain, mis. "+120". */
  teks?: string;
  /** Posisi dunia; kosong = posisi pemain. */
  pos?: [number, number, number];
  /** Warna partikel / teks (hex). */
  warna?: string;
};

type Pendengar = (e: Efek) => void;
const pendengar = new Set<Pendengar>();

export const efek = {
  kirim(e: Efek) {
    pendengar.forEach((p) => p(e));
  },
  dengar(p: Pendengar) {
    pendengar.add(p);
    return () => {
      pendengar.delete(p);
    };
  },
};

/** Pengguna meminta gerak dikurangi (sistem operasi): matikan guncangan & kilatan. */
export const gerakDikurangi = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
