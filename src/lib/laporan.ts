// Laporan belajar: dibuat otomatis setiap kali siswa menyelesaikan wilayah.
//
// Untuk guru, ini pengganti mengoreksi lembar jawaban: berapa kali siswa
// mencoba setiap soal, berapa yang benar sekali coba, dan berapa lama.
// Disimpan di perangkat (localStorage). Siswa di perangkat lain mengirim
// "kode hasil" (teks) yang ditempel guru di Ruang Guru. Tanpa server.

import { kodeData } from "./paket";
import { createLocalStore, safeJson } from "./storage";

export type Laporan = {
  id: string;
  nama: string;
  paket: string; // judul paket soal
  selesai: number; // waktu selesai (ms sejak epoch)
  durasi: number; // detik
  xp: number;
  /** Per soal, urut lintasan: [pertanyaan singkat, percobaan sampai benar]. */
  soal: [string, number][];
};

const MAKS_LAPORAN = 200;

function valid(v: unknown): v is Laporan {
  const l = v as Laporan;
  return !!l && typeof l.id === "string" && typeof l.nama === "string" && typeof l.paket === "string" && Array.isArray(l.soal);
}

const store = createLocalStore<Laporan[]>("arka:laporan", (raw) => {
  const v = safeJson(raw);
  return Array.isArray(v) ? v.filter(valid) : [];
});

export const daftarLaporan = {
  subscribe: store.subscribe,
  snapshot: store.snapshot,
  /** Menambah laporan; laporan dengan id sama tidak digandakan. Mengembalikan true bila baru. */
  tambah(l: Laporan): boolean {
    const semua = store.snapshot();
    if (semua.some((x) => x.id === l.id)) return false;
    store.write([l, ...semua].slice(0, MAKS_LAPORAN));
    return true;
  },
  hapusSemua() {
    store.write(null);
  },
};
export const LAPORAN_KOSONG: Laporan[] = [];

export const benarSekali = (l: Laporan) => l.soal.filter(([, n]) => n === 1).length;

// ---- Kode hasil (dikirim siswa ke guru lewat chat) ----
const AWALAN = "ARKA1-";

export function kodeHasil(l: Laporan): string {
  return AWALAN + kodeData.encode(JSON.stringify(l));
}

/** Membaca satu atau beberapa kode hasil dari teks tempelan (dipisah spasi/baris). */
export function bacaKodeHasil(teks: string): { laporan: Laporan[]; gagal: number } {
  const laporan: Laporan[] = [];
  let gagal = 0;
  for (const potong of teks.split(/\s+/).filter((t) => t.startsWith(AWALAN))) {
    const v = safeJson(kodeData.decode(potong.slice(AWALAN.length)));
    if (valid(v)) laporan.push(v);
    else gagal++;
  }
  return { laporan, gagal };
}

/** Ringkasan teks untuk ditempel ke chat/WhatsApp guru. */
export function ringkasanTeks(l: Laporan): string {
  const menit = Math.max(1, Math.round(l.durasi / 60));
  return [
    `ArkaQuest - ${l.paket}`,
    `Nama: ${l.nama}`,
    `Benar sekali coba: ${benarSekali(l)}/${l.soal.length} - Waktu: ${menit} menit - XP: ${l.xp}`,
    `Kode hasil: ${kodeHasil(l)}`,
  ].join("\n");
}

/** CSV untuk dibuka di Excel / Google Sheets. Pemisah titik koma (Excel berbahasa Indonesia). */
export function keCsv(daftar: Laporan[]): string {
  const maks = Math.max(0, ...daftar.map((l) => l.soal.length));
  const sel = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const kepala = ["Nama", "Paket", "Tanggal", "Durasi (menit)", "Benar sekali coba", "Jumlah soal", "XP", ...Array.from({ length: maks }, (_, i) => `Soal ${i + 1} (percobaan)`)];
  const baris = daftar.map((l) => [
    l.nama,
    l.paket,
    new Date(l.selesai).toLocaleString("id-ID"),
    (l.durasi / 60).toFixed(1).replace(".", ","),
    benarSekali(l),
    l.soal.length,
    l.xp,
    ...l.soal.map(([, n]) => n),
  ]);
  return "\uFEFF" + [kepala, ...baris].map((r) => r.map(sel).join(";")).join("\r\n");
}

// ---- Nama pemain (diisi di menu utama, ikut tercatat di laporan) ----
const namaStore = createLocalStore<string>("arka:nama", (raw) => {
  const v = safeJson(raw);
  return typeof v === "string" ? v : "";
});
export const namaPemain = {
  subscribe: namaStore.subscribe,
  snapshot: namaStore.snapshot,
  simpan: (nama: string) => namaStore.write(nama.slice(0, 40)),
};
