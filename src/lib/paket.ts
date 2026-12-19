// Paket Soal: kumpulan soal yang dimainkan di Pulau Arka dan Lembah Pahlawan.
//
// Inti fitur Produktivitas: guru cukup MENULIS soal (format teks sederhana),
// lalu soal itu otomatis dipetakan ke setiap tantangan petualangan
// (gerbang, simpang tiga, jembatan, Penjaga Candi) dan dinilai otomatis.
// Tidak ada server: paket disimpan di localStorage dan bisa dibagikan
// sebagai tautan (isi paket dikodekan di URL).

import { SOAL, TANTANGAN, type Soal } from "@/data/soal-lembah-pahlawan";
import { createLocalStore, safeJson } from "./storage";

export type Tantangan = {
  gerbangKeberanian: string;
  simpangTiga: string;
  jembatan: string[]; // 2 baris pijakan
  gerbangKejujuran: string;
  penjaga: string[]; // sisa soal (minimal 3, karena Penjaga punya 3 nyawa)
};

export type Paket = {
  judul: string;
  bawaan: boolean;
  bank: Record<string, Soal>;
  tantangan: Tantangan;
};

export const MIN_SOAL = 8;
export const MAX_SOAL = 12;
const JUMLAH_PILIHAN = 3; // jalur dan jembatan punya 3 lajur, jadi setiap soal guru berisi 3 pilihan

export const PAKET_BAWAAN: Paket = {
  judul: "Pahlawan Nasional (bawaan)",
  bawaan: true,
  bank: SOAL,
  tantangan: { ...TANTANGAN, jembatan: [...TANTANGAN.jembatan], penjaga: [...TANTANGAN.penjaga] },
};

/** Urutan soal ke-1..N dipetakan ke tantangan sesuai urutan di lintasan. */
export function petakan(soal: Soal[]): Tantangan {
  const id = soal.map((s) => s.id);
  return {
    gerbangKeberanian: id[0],
    simpangTiga: id[1],
    jembatan: [id[2], id[3]],
    gerbangKejujuran: id[4],
    penjaga: id.slice(5),
  };
}

/**
 * Tempat soal ke-i di Pulau Arka (pratinjau Ruang Guru): semua soal kecuali tiga
 * terakhir ada di prasasti (siswa bebas memilih prasasti mana dulu), tiga terakhir
 * dijawab saat melawan Penjaga Candi. Di Lembah Pahlawan pemetaannya tetap `petakan`.
 */
export function namaTantangan(i: number, jumlah: number): string {
  return i < jumlah - 3 ? `Prasasti ${i + 1}` : "Penjaga Candi";
}

// ---------------------------------------------------------------------------
// Format teks untuk guru
//
//   Judul: Pahlawan Nasional Kelas 4        <- baris opsional di paling atas
//
//   Siapa yang membacakan teks Proklamasi?  <- baris pertama blok = pertanyaan
//   *Ir. Soekarno                           <- tanda * = jawaban benar
//   Mohammad Hatta
//   Sutan Sjahrir
//   Fakta: Dibacakan di Pegangsaan Timur 56 <- opsional, tampil setelah dijawab
//
// Antar soal dipisah satu baris kosong. Awalan "A." / "b)" pada pilihan boleh ada.
// ---------------------------------------------------------------------------

export type HasilParse = { ok: true; paket: Paket } | { ok: false; errors: string[] };

export function parsePaketTeks(teks: string): HasilParse {
  const errors: string[] = [];
  let judul = "Paket tanpa judul";
  const blok = teks
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((b) => b.length > 0);

  // Baris "Judul:" boleh berdiri sendiri atau menempel di atas soal pertama.
  if (blok[0] && /^judul\s*:/i.test(blok[0][0])) {
    judul = blok[0][0].replace(/^judul\s*:/i, "").trim() || judul;
    blok[0].shift();
    if (blok[0].length === 0) blok.shift();
  }

  const soal: Soal[] = [];
  blok.forEach((baris, b) => {
    const no = b + 1;
    const [prompt, ...sisa] = baris;
    let fakta = "";
    const choices: string[] = [];
    let correctIndex = -1;
    for (const l of sisa) {
      if (/^fakta\s*:/i.test(l)) {
        fakta = l.replace(/^fakta\s*:/i, "").trim();
        continue;
      }
      let c = l;
      const benar = c.startsWith("*");
      if (benar) c = c.slice(1).trim();
      c = c.replace(/^[a-dA-D][.)]\s*/, ""); // buang awalan "A." / "b)"
      if (benar) {
        if (correctIndex !== -1) errors.push(`Soal ${no}: tanda * hanya boleh di satu pilihan.`);
        correctIndex = choices.length;
      }
      choices.push(c);
    }
    if (choices.length !== JUMLAH_PILIHAN) errors.push(`Soal ${no}: harus ada tepat ${JUMLAH_PILIHAN} pilihan jawaban (sekarang ${choices.length}).`);
    if (correctIndex === -1) errors.push(`Soal ${no}: beri tanda * di depan jawaban yang benar.`);
    if (prompt.length > 160) errors.push(`Soal ${no}: pertanyaan terlalu panjang (maks. 160 huruf).`);
    if (choices.some((c) => c.length === 0 || c.length > 40)) errors.push(`Soal ${no}: setiap pilihan 1–40 huruf agar terbaca di papan 3D.`);
    soal.push({ id: `g${no}`, prompt, choices, correctIndex, fakta });
  });

  if (soal.length < MIN_SOAL || soal.length > MAX_SOAL) {
    errors.unshift(`Jumlah soal harus ${MIN_SOAL}–${MAX_SOAL} (sekarang ${soal.length}).`);
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, paket: { judul: judul.slice(0, 60), bawaan: false, bank: Object.fromEntries(soal.map((s) => [s.id, s])), tantangan: petakan(soal) } };
}

/** Kebalikan parse: paket → teks (untuk mengisi editor). */
export function paketKeTeks(p: Paket): string {
  const urut = urutanSoal(p);
  const isi = urut.map((s) =>
    [s.prompt, ...s.choices.map((c, i) => (i === s.correctIndex ? `*${c}` : c)), ...(s.fakta ? [`Fakta: ${s.fakta}`] : [])].join("\n"),
  );
  return [`Judul: ${p.judul}`, ...isi].join("\n\n");
}

/** Soal dalam urutan lintasan. */
export function urutanSoal(p: Paket): Soal[] {
  const t = p.tantangan;
  return [t.gerbangKeberanian, t.simpangTiga, ...t.jembatan, t.gerbangKejujuran, ...t.penjaga].map((id) => p.bank[id]);
}

// ---------------------------------------------------------------------------
// Bentuk ringkas untuk localStorage dan tautan berbagi
// ---------------------------------------------------------------------------

type Ringkas = { j: string; s: [string, string[], number, string][] };

function keRingkas(p: Paket): Ringkas {
  return { j: p.judul, s: urutanSoal(p).map((s) => [s.prompt, s.choices, s.correctIndex, s.fakta]) };
}

function dariRingkas(v: unknown): Paket | null {
  const r = v as Ringkas | null;
  if (!r || typeof r.j !== "string" || !Array.isArray(r.s)) return null;
  // Dibangun ulang lewat teks agar melewati validasi yang sama dengan editor.
  const teks = [`Judul: ${r.j}`, ...r.s.map(([q, c, k, f]) => [q, ...c.map((x, i) => (i === k ? `*${x}` : x)), ...(f ? [`Fakta: ${f}`] : [])].join("\n"))].join("\n\n");
  const hasil = parsePaketTeks(teks);
  return hasil.ok ? hasil.paket : null;
}

// Base64 URL-safe untuk teks UTF-8 (soal bisa berisi huruf non-ASCII).
function keBase64Url(teks: string): string {
  const bytes = new TextEncoder().encode(teks);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function dariBase64Url(kode: string): string | null {
  try {
    const bin = atob(kode.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

export const kodeData = { encode: keBase64Url, decode: dariBase64Url };

/** Kode paket untuk tautan `/petualangan?paket=KODE`. */
export function kodePaket(p: Paket): string {
  return keBase64Url(JSON.stringify(keRingkas(p)));
}
export function paketDariKode(kode: string): Paket | null {
  return dariRingkas(safeJson(dariBase64Url(kode)));
}

// Paket yang sedang aktif di perangkat ini (null = paket bawaan).
const store = createLocalStore<Paket>("arka:paket", (raw) => dariRingkas(safeJson(raw)) ?? PAKET_BAWAAN);

export const paketAktif = {
  subscribe: store.subscribe,
  snapshot: store.snapshot,
  pakai(p: Paket) {
    store.write(p.bawaan ? null : keRingkas(p));
  },
};

/**
 * Jika alamat halaman berisi `?paket=KODE` (tautan dari guru), pasang paket itu
 * sebagai paket aktif lalu hapus parameternya dari alamat. Dipanggil di useEffect.
 */
export function terimaPaketDariUrl(): Paket | null {
  const url = new URL(window.location.href);
  const kode = url.searchParams.get("paket");
  if (!kode) return null;
  const p = paketDariKode(kode);
  if (p) paketAktif.pakai(p);
  url.searchParams.delete("paket");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  return p;
}

/**
 * Indeks soal untuk tiap tantangan Lembah Pahlawan (urutan lintasan).
 * Dipakai bersama oleh store, komponen 3D, dan RPC server (kolom idx).
 */
export const IDX = { gerbangKeberanian: 0, simpangTiga: 1, jembatan: [2, 3], gerbangKejujuran: 4, penjaga: 5 } as const;
