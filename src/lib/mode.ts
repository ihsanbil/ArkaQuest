// Mode permainan. Semua mode memakai kuis, penilai, dan aturan poin yang
// SAMA; yang berbeda hanya dunia 3D dan cara siswa memilih jawaban.
// Di kelas live guru memilih satu mode (rooms.game_mode, migrasi 0002).

import type { WorldId } from "./world/worlds";

export type GameMode = "petualangan" | "kurir" | "sungai" | "menara" | "benteng";

export type InfoMode = {
  id: GameMode;
  nama: string;
  dunia: WorldId;
  /** Satu kalimat untuk guru: cara siswa menjawab di mode ini. */
  cara: string;
  /** Kisah singkat untuk siswa. */
  kisah: string;
  /** Satuan progres di monitor guru, mis. "Gapura 3". */
  satuan: string;
  /** Warna aksen kartu mode. */
  warna: string;
};

export const MODES: InfoMode[] = [
  {
    id: "petualangan",
    nama: "Petualangan Lembah Pahlawan",
    dunia: "lembah-pahlawan",
    cara: "Menjelajah lembah: prasasti gerbang, Simpang Tiga, jembatan, lalu melawan Penjaga Candi.",
    kisah: "Buka jalan para peziarah yang ditutup Penjaga Candi.",
    satuan: "Tantangan",
    warna: "#2D6A4F",
  },
  {
    id: "kurir",
    nama: "Lari Kurir Proklamasi",
    dunia: "kota-kurir",
    cara: "Berlari otomatis di 3 lajur. Pindah ke lajur berisi jawaban benar sebelum melewati gapura.",
    kisah: "Agustus 1945. Bawa kabar Proklamasi ke seluruh penjuru kota secepat mungkin.",
    satuan: "Gapura",
    warna: "#9B2226",
  },
  {
    id: "sungai",
    nama: "Arung Sungai Logistik",
    dunia: "sungai-arung",
    cara: "Mendayung perahu. Arahkan ke arus yang berisi jawaban benar di setiap percabangan sungai.",
    kisah: "Antarkan bekal untuk para pejuang menyusuri sungai sebelum senja.",
    satuan: "Cabang",
    warna: "#1D6E8C",
  },
  {
    id: "menara",
    nama: "Panjat Menara Merdeka",
    dunia: "menara-merdeka",
    cara: "Melompat ke pijakan berisi jawaban benar. Jawaban salah membuat pijakan runtuh.",
    kisah: "Kibarkan Sang Merah Putih di puncak menara tertinggi kota.",
    satuan: "Lantai",
    warna: "#B5651D",
  },
  {
    id: "benteng",
    nama: "Pertahanan Benteng Pesisir",
    dunia: "benteng-pesisir",
    cara: "Pindah ke meriam berlabel jawaban benar lalu tembak kapal yang mendekat.",
    kisah: "Kapal-kapal asing mendekati pelabuhan. Jaga benteng sampai kapal terakhir mundur.",
    satuan: "Kapal",
    warna: "#5B4A8B",
  },
];

export const infoMode = (id: GameMode | string | null | undefined): InfoMode => MODES.find((m) => m.id === id) ?? MODES[0];
export const modeDariDunia = (w: WorldId): InfoMode | undefined => MODES.find((m) => m.dunia === w);
