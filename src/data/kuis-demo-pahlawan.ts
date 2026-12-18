// Kuis bawaan Mode Latihan: Pahlawan Nasional Indonesia.
// correctIndex HANYA ada di sini (klien) karena Mode Latihan tidak punya skor resmi.
// Di mode kelas, kunci jawaban tetap di server (tabel questions + RPC open_gate).

export type QuizQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
  timeLimitS: number;
  points: number;
};

export type QuizSet = {
  title: string;
  subject: string;
  questions: QuizQuestion[];
};

export const KUIS_DEMO_PAHLAWAN: QuizSet = {
  title: "Pahlawan Nasional Indonesia",
  subject: "IPS / Sejarah",
  questions: [
    {
      id: "demo-1",
      prompt: "Siapa yang membacakan teks Proklamasi Kemerdekaan Indonesia pada 17 Agustus 1945?",
      choices: ["Ir. Soekarno", "Mohammad Hatta", "Sutan Sjahrir", "Ki Hajar Dewantara"],
      correctIndex: 0,
      timeLimitS: 20,
      points: 1000,
    },
    {
      id: "demo-2",
      prompt: "Ki Hajar Dewantara dikenal sebagai Bapak ...",
      choices: ["Proklamator", "Pendidikan Nasional", "Koperasi Indonesia", "Pers Nasional"],
      correctIndex: 1,
      timeLimitS: 20,
      points: 1000,
    },
    {
      id: "demo-3",
      prompt: "Pahlawan perempuan dari Aceh yang terus memimpin perlawanan terhadap Belanda setelah suaminya, Teuku Umar, gugur adalah ...",
      choices: ["R.A. Kartini", "Dewi Sartika", "Cut Nyak Dhien", "Martha Christina Tiahahu"],
      correctIndex: 2,
      timeLimitS: 20,
      points: 1000,
    },
    {
      id: "demo-4",
      prompt: "Perang Jawa yang dipimpin Pangeran Diponegoro berlangsung pada tahun ...",
      choices: ["1825–1830", "1873–1904", "1945–1949", "1817–1818"],
      correctIndex: 0,
      timeLimitS: 20,
      points: 1000,
    },
    {
      id: "demo-5",
      prompt: "Kumpulan surat R.A. Kartini yang memperjuangkan pendidikan bagi perempuan dibukukan dengan judul ...",
      choices: ["Indonesia Menggugat", "Habis Gelap Terbitlah Terang", "Di Bawah Bendera Revolusi", "Max Havelaar"],
      correctIndex: 1,
      timeLimitS: 20,
      points: 1000,
    },
    {
      id: "demo-6",
      prompt: "Bung Tomo membakar semangat rakyat dalam pertempuran 10 November 1945 yang kini diperingati sebagai Hari Pahlawan. Pertempuran itu terjadi di kota ...",
      choices: ["Bandung", "Semarang", "Surabaya", "Medan"],
      correctIndex: 2,
      timeLimitS: 20,
      points: 1000,
    },
    {
      id: "demo-7",
      prompt: "Panglima Besar yang tetap memimpin perang gerilya melawan Belanda walaupun dalam keadaan sakit adalah ...",
      choices: ["Jenderal A.H. Nasution", "Jenderal Soedirman", "Jenderal Gatot Soebroto", "Letkol Slamet Riyadi"],
      correctIndex: 1,
      timeLimitS: 20,
      points: 1000,
    },
    {
      id: "demo-8",
      prompt: "Siapa pencipta lagu kebangsaan Indonesia Raya?",
      choices: ["Ismail Marzuki", "C. Simanjuntak", "Ibu Sud", "Wage Rudolf Supratman"],
      correctIndex: 3,
      timeLimitS: 20,
      points: 1000,
    },
  ],
};
