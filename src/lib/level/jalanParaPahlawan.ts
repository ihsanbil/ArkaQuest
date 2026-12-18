// Level "Jalan Para Pahlawan" — dibangun dari DATA (bukan file model 3D).
// Arah maju = sumbu -Z. Lintasan perlahan menanjak menuju puncak (cahaya Arka).
//
// Angka fisika yang menjadi acuan ukuran rintangan (lihat Player.tsx):
//   lari 6 m/s, lompat 9 m/s, gravitasi 24 m/s² → puncak lompatan ±1,7 m,
//   waktu di udara ±0,75 s → jangkauan datar ±4,5 m. Celah dibuat ≤ 2,6 m.

export type MaterialKind = "jati" | "bata" | "candi";

export type Block = {
  /** titik tengah balok */
  pos: [number, number, number];
  size: [number, number, number];
  material: MaterialKind;
};

export type GateDef = {
  index: number;
  name: string;
  /** posisi bidang gapura (lantai) */
  z: number;
  y: number;
};

export type Level = {
  blocks: Block[];
  gates: GateDef[];
  /** titik respawn: [0] = start, [i+1] = setelah gate i dijawab benar */
  checkpoints: [number, number, number][];
  finish: { z: number; y: number };
  killY: number;
  /** panjang lintasan (untuk minimap/progres) */
  length: number;
};

export const NILAI_PAHLAWAN = [
  "Keberanian",
  "Kejujuran",
  "Persatuan",
  "Pantang Menyerah",
  "Rela Berkorban",
  "Kebijaksanaan",
  "Kerja Keras",
  "Cinta Tanah Air",
];

export const TRACK_WIDTH = 4;
const THICK = 1; // tebal balok lantai

export function buildLevel(gateCount: number): Level {
  const blocks: Block[] = [];
  const gates: GateDef[] = [];
  const checkpoints: [number, number, number][] = [];

  let z = 3; // tepi depan (z terbesar) segmen berikutnya
  let y = 0; // tinggi permukaan lantai saat ini

  /** lantai sepanjang `len` mulai dari z sekarang, lalu memajukan kursor */
  const floor = (len: number, material: MaterialKind, width = TRACK_WIDTH, x = 0) => {
    blocks.push({ pos: [x, y - THICK / 2, z - len / 2], size: [width, THICK, len], material });
    z -= len;
  };
  const gap = (len: number) => {
    z -= len;
  };

  // Pelataran awal
  floor(9, "candi", 6);
  checkpoints.push([0, y + 0.1, 0]);

  const obstacles = [
    // 0: celah sederhana
    () => {
      gap(2.2);
      floor(5, "jati");
    },
    // 1: batu pijakan zig-zag yang naik
    () => {
      for (let i = 0; i < 4; i++) {
        gap(1.4);
        y += 0.35;
        floor(1.8, "candi", 1.8, i % 2 === 0 ? -1 : 1);
      }
      gap(1.4);
      floor(4, "jati");
    },
    // 2: titian sempit
    () => {
      gap(1.6);
      floor(9, "jati", 1.2);
      gap(1.6);
      floor(4, "bata");
    },
    // 3: tangga naik lalu celah lebar
    () => {
      for (let i = 0; i < 3; i++) {
        y += 0.4;
        floor(1.6, "bata");
      }
      gap(2.6);
      floor(4, "jati");
    },
  ];

  for (let i = 0; i < gateCount; i++) {
    if (i > 0) obstacles[(i - 1) % obstacles.length]();
    // Pelataran gapura: gapura di tengah, checkpoint tepat setelahnya.
    const start = z;
    floor(9, "bata", 5);
    const gateZ = start - 3.5;
    gates.push({ index: i, name: NILAI_PAHLAWAN[i % NILAI_PAHLAWAN.length], z: gateZ, y });
    checkpoints.push([0, y + 0.1, gateZ - 2.5]);
  }

  // Rintangan terakhir lalu pelataran puncak (finis)
  obstacles[(gateCount - 1) % obstacles.length]();
  y += 0.6;
  floor(0.8, "candi", 8);
  y += 0.6;
  const finishStart = z;
  floor(12, "candi", 10);
  const finish = { z: finishStart - 4, y };

  return { blocks, gates, checkpoints, finish, killY: -12, length: -z };
}
