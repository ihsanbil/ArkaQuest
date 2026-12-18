// Soal wilayah "Lembah Pahlawan" untuk siswa SD.
// Tepat 3 pilihan per soal (Simpang Tiga & Jembatan punya 3 lajur), sengaja pendek
// agar terbaca di papan/gapura 3D.
// `fakta` ditampilkan setelah soal terjawab: pemain tetap belajar walau sempat salah.
// Semua fakta sudah dicek: tanggal & nama sesuai sumber sejarah umum (buku IPS SD).

export type Soal = {
  id: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
  fakta: string;
};

export const SOAL: Record<string, Soal> = {
  proklamasi: {
    id: "proklamasi",
    prompt: "Siapa yang membacakan teks Proklamasi Kemerdekaan pada 17 Agustus 1945?",
    choices: ["Ir. Soekarno", "Ki Hajar Dewantara", "Bung Tomo"],
    correctIndex: 0,
    fakta: "Ir. Soekarno membacakan Proklamasi didampingi Mohammad Hatta di Jalan Pegangsaan Timur 56, Jakarta.",
  },
  hariPahlawan: {
    id: "hariPahlawan",
    prompt: "Hari Pahlawan diperingati setiap tanggal ...",
    choices: ["17 Agustus", "10 November", "2 Mei"],
    correctIndex: 1,
    fakta: "Hari Pahlawan mengenang Pertempuran Surabaya pada 10 November 1945.",
  },
  kiHajar: {
    id: "kiHajar",
    prompt: "Ki Hajar Dewantara dikenal sebagai Bapak ...",
    choices: ["Koperasi", "Pendidikan", "Pers"],
    correctIndex: 1,
    fakta: "Hari lahir Ki Hajar Dewantara, 2 Mei, diperingati sebagai Hari Pendidikan Nasional.",
  },
  indonesiaRaya: {
    id: "indonesiaRaya",
    prompt: "Siapa pencipta lagu Indonesia Raya?",
    choices: ["Ismail Marzuki", "W.R. Supratman", "Ibu Sud"],
    correctIndex: 1,
    fakta: "Indonesia Raya pertama kali diperdengarkan pada Kongres Pemuda II, 28 Oktober 1928.",
  },
  cutNyakDhien: {
    id: "cutNyakDhien",
    prompt: "Pahlawan perempuan dari Aceh yang memimpin perlawanan terhadap Belanda adalah ...",
    choices: ["R.A. Kartini", "Cut Nyak Dhien", "Dewi Sartika"],
    correctIndex: 1,
    fakta: "Cut Nyak Dhien terus berjuang walaupun suaminya, Teuku Umar, gugur dalam perang.",
  },
  soedirman: {
    id: "soedirman",
    prompt: "Panglima yang tetap memimpin perang gerilya walaupun sedang sakit adalah ...",
    choices: ["Jenderal Soedirman", "Pangeran Diponegoro", "Teuku Umar"],
    correctIndex: 0,
    fakta: "Jenderal Soedirman memimpin gerilya sambil ditandu karena sakit paru-paru.",
  },
  surabaya: {
    id: "surabaya",
    prompt: "Bung Tomo membakar semangat rakyat dalam pertempuran di kota ...",
    choices: ["Bandung", "Surabaya", "Medan"],
    correctIndex: 1,
    fakta: "Pidato Bung Tomo lewat radio menyemangati arek-arek Suroboyo pada November 1945.",
  },
  kartini: {
    id: "kartini",
    prompt: "Kumpulan surat R.A. Kartini dibukukan dengan judul ...",
    choices: ["Habis Gelap Terbitlah Terang", "Indonesia Menggugat", "Max Havelaar"],
    correctIndex: 0,
    fakta: "Hari lahir Kartini, 21 April, diperingati sebagai Hari Kartini.",
  },
  diponegoro: {
    id: "diponegoro",
    prompt: "Pangeran Diponegoro memimpin perang melawan Belanda yang disebut ...",
    choices: ["Perang Padri", "Perang Jawa", "Perang Aceh"],
    correctIndex: 1,
    fakta: "Perang Jawa berlangsung lima tahun, dari 1825 sampai 1830.",
  },
  sumpahPemuda: {
    id: "sumpahPemuda",
    prompt: "Sumpah Pemuda diikrarkan pada tahun ...",
    choices: ["1908", "1928", "1945"],
    correctIndex: 1,
    fakta: "Pada 28 Oktober 1928 para pemuda berikrar: satu tanah air, satu bangsa, satu bahasa.",
  },
};

/** Soal untuk tiap tantangan di Lembah Pahlawan. */
export const TANTANGAN = {
  gerbangKeberanian: "proklamasi",
  simpangTiga: "hariPahlawan",
  jembatan: ["kiHajar", "indonesiaRaya"],
  gerbangKejujuran: "cutNyakDhien",
  penjaga: ["soedirman", "surabaya", "kartini", "diponegoro", "sumpahPemuda"],
} as const;
