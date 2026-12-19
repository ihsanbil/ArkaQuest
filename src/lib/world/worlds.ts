// Tata letak dunia sebagai DATA (bukan file model): kotak-kotak tanah/tebing
// dengan collider primitif, posisi koin, NPC, titik interaksi, dan checkpoint.
// Sumbu: Y ke atas, pemain maju ke arah -Z. Permukaan tanah di y = 0.

export type Vec3 = [number, number, number];
export type Material = "rumput" | "tanah" | "tebing" | "candi" | "plaza" | "pasir" | "jalan" | "rumah" | "atap";

export type Box = { pos: Vec3; size: Vec3; material: Material };
export type Interactable = { id: string; pos: Vec3; radius: number; label: string };
export type Portal = { id: string; pos: Vec3; worldId: WorldId | null; nama: string };

export type WorldId = "alun-alun" | "lembah-pahlawan" | "pulau-arka";

/** Wilayah di peta besar (untuk peta mini & nama tempat di HUD). */
export type RegionId = "alun" | "hutan" | "kota" | "pesisir" | "candi";
export type Region = { id: RegionId; nama: string; warna: string; checkpoint: string };

/** Prasasti soal di Pulau Arka. Prasasti mana pun membuka soal BERIKUTNYA. */
export type Prasasti = { id: string; pos: Vec3; region: RegionId };

export type World = {
  id: WorldId;
  nama: string;
  spawn: Vec3;
  killY: number;
  boxes: Box[];
  trees: Vec3[]; // [x, z, skala]
  coins: { id: string; pos: Vec3 }[];
  interactables: Interactable[];
  portals: Portal[];
  checkpoints: Record<string, Vec3>;
  /** Tinggi permukaan air (default -10: air jauh di dasar jurang). */
  waterY?: number;
  /** Batas peta untuk peta mini: [xMin, xMax, zMin, zMax]. */
  bounds?: [number, number, number, number];
  prasasti?: Prasasti[];
};

// ---------------------------------------------------------------------------
// Alun-Alun Arka: hub untuk memilih wilayah.
// ---------------------------------------------------------------------------

export const ALUN_ALUN: World = {
  id: "alun-alun",
  nama: "Alun-Alun Arka",
  spawn: [0, 0, 8],
  killY: -8,
  boxes: [
    { pos: [0, -1, 0], size: [44, 2, 44], material: "rumput" },
    // Pagar batu keliling (collider) supaya pemain tidak keluar alun-alun.
    { pos: [0, 1, -22], size: [44, 2, 1], material: "candi" },
    { pos: [0, 1, 22], size: [44, 2, 1], material: "candi" },
    { pos: [-22, 1, 0], size: [1, 2, 44], material: "candi" },
    { pos: [22, 1, 0], size: [1, 2, 44], material: "candi" },
  ],
  trees: [
    [-16, -16, 1.2], [16, -17, 1.1], [-17, 4, 1], [17, 6, 1.2], [-15, 15, 1.1], [15, 16, 1],
    [-19, -6, 0.9], [19, -4, 1], [-8, 18, 0.9], [9, 18, 1.1], [-19, 12, 1], [19, 13, 0.9],
  ],
  coins: [],
  interactables: [{ id: "kiArka", pos: [3, 0, 0], radius: 2.8, label: "Bicara dengan Ki Arka" }],
  // Portal utama ke Pulau Arka, dan portal Lembah Pahlawan (petualangan klasik, Mode Latihan).
  portals: [
    { id: "p-pulau", pos: [0, 0, -15], worldId: "pulau-arka", nama: "Pulau Arka" },
    { id: "p-lembah", pos: [-12, 0, -9], worldId: "lembah-pahlawan", nama: "Lembah Pahlawan" },
  ],
  checkpoints: { start: [0, 0, 8] },
};

// ---------------------------------------------------------------------------
// Lembah Pahlawan: wilayah petualangan pertama.
//   z   12 … -40  Padang awal: Nyi Sekar, Gerbang Keberanian (z -22)
//   z  -40 … -70  Simpang Tiga: tiga jalur, dua di antaranya rapuh
//   z  -70 … -80  Pelataran
//   z  -80 … -94  Jembatan Persatuan: dua baris pijakan jawaban di atas jurang
//   z  -94 … -112 Gerbang Kejujuran (z -104)
//   z -112 … -142 Pelataran Penjaga Candi
// ---------------------------------------------------------------------------

/** Lebar celah gerbang dan posisi tembok di kiri-kanannya. */
export const GATE_HALF_OPENING = 1.6;
const gateWall = (z: number): Box[] => [
  { pos: [-(12 + GATE_HALF_OPENING) / 2, 2, z], size: [12 - GATE_HALF_OPENING, 4, 1.2], material: "candi" },
  { pos: [(12 + GATE_HALF_OPENING) / 2, 2, z], size: [12 - GATE_HALF_OPENING, 4, 1.2], material: "candi" },
];

/** Jalur di Simpang Tiga: x tengah tiap jalur; bagian rapuh di z -50 … -60. */
export const PATHS = { xs: [-9, 0, 9], width: 4, fragileFrom: -50, fragileTo: -60, labelZ: -45 };

/** Pijakan Jembatan Persatuan: dua baris, tiga pijakan per baris. */
export const BRIDGE = { rows: [-84, -90], xs: [-4, 0, 4], size: 3 };

export const LEMBAH: World = {
  id: "lembah-pahlawan",
  nama: "Lembah Pahlawan",
  spawn: [0, 0, 6],
  killY: -8,
  boxes: [
    // Padang awal
    { pos: [0, -1, -14], size: [24, 2, 52], material: "rumput" },
    { pos: [0, 3, 13], size: [28, 6, 2], material: "tebing" },
    { pos: [-13, 3, -14], size: [2, 6, 52], material: "tebing" },
    { pos: [13, 3, -14], size: [2, 6, 52], material: "tebing" },
    ...gateWall(-22),
    // Simpang Tiga: awal & ujung tiap jalur (bagian tengah dibuat komponen PathFork)
    ...PATHS.xs.flatMap((x): Box[] => [
      { pos: [x, -1, -45], size: [PATHS.width, 2, 10], material: "tanah" },
      { pos: [x, -1, -65], size: [PATHS.width, 2, 10], material: "tanah" },
    ]),
    // Pelataran
    { pos: [0, -1, -75], size: [24, 2, 10], material: "rumput" },
    // Seberang jembatan + Gerbang Kejujuran
    { pos: [0, -1, -103], size: [24, 2, 18], material: "rumput" },
    ...gateWall(-104),
    // Tebing samping dari Simpang Tiga sampai Gerbang Kejujuran (berdiri dari dasar jurang)
    { pos: [-13, -4, -77], size: [2, 20, 74], material: "tebing" },
    { pos: [13, -4, -77], size: [2, 20, 74], material: "tebing" },
    // Pelataran Penjaga Candi
    { pos: [0, -1, -127], size: [30, 2, 30], material: "plaza" },
    { pos: [-16, 3, -127], size: [2, 6, 30], material: "tebing" },
    { pos: [16, 3, -127], size: [2, 6, 30], material: "tebing" },
    { pos: [0, 3, -143], size: [34, 6, 2], material: "tebing" },
  ],
  trees: [
    [-9, 8, 1.1], [9, 6, 1], [-10, -2, 1.2], [10, -6, 0.9], [-9, -14, 1], [10, -16, 1.1],
    [-10, -30, 1], [9, -28, 1.2], [-6, -36, 0.8], [7, -38, 0.9], [-10, -74, 1], [10, -77, 1.1],
    [-9, -98, 1], [9, -110, 1.1], [-13, -116, 1.2], [13, -138, 1.1], [-13, -138, 1], [13, -116, 1],
  ],
  coins: [
    [-8, 1, -6], [8, 1, -10], [10, 1, 2], [-10, 1, -17], [-5, 1, -31], [6, 1, -35],
    [0, 1, -73], [-9, 1, -78], [9, 1, -72], [-8, 1, -108], [8, 1, -97], [12, 1, -121],
  ].map((pos, i) => ({ id: `koin-${i}`, pos: pos as Vec3 })),
  interactables: [
    { id: "nyiSekar", pos: [3, 0, -3], radius: 2.8, label: "Bicara dengan Nyi Sekar" },
    { id: "gerbangKeberanian", pos: [0, 0, -20.5], radius: 2.6, label: "Baca prasasti Gerbang Keberanian" },
    { id: "gerbangKejujuran", pos: [0, 0, -102.5], radius: 2.6, label: "Baca prasasti Gerbang Kejujuran" },
    { id: "penjaga", pos: [0, 0, -133], radius: 9, label: "Tantang Penjaga Candi" },
  ],
  portals: [],
  checkpoints: {
    start: [0, 0, 6],
    simpang: [0, 0, -36],
    jembatan: [0, 0, -77],
    seberang: [0, 0, -97],
    pelataran: [0, 0, -115],
  },
};


// ---------------------------------------------------------------------------
// Pulau Arka: satu peta besar yang bebas dijelajah (±180 × 185 m).
//
//                 Puncak Candi (dataran tinggi + Penjaga Candi)
//                              |  tangga
//   Hutan Gerilya  ———  Alun-Alun (tengah)  ———  Kota 1945
//                              |
//                       Pesisir Benteng
//
// Sembilan prasasti tersebar di tiga wilayah. Prasasti mana pun membuka soal
// BERIKUTNYA (server tetap menerima soal berurutan), jadi siswa bebas memilih
// rute. Tiga soal terakhir dijawab saat melawan Penjaga Candi.
// ---------------------------------------------------------------------------

/** Pengacak deterministik: dekorasi yang sama setiap kali dunia dimuat. */
export function acak(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export const REGIONS: Record<RegionId, Region> = {
  alun: { id: "alun", nama: "Alun-Alun", warna: "#C9B99B", checkpoint: "start" },
  hutan: { id: "hutan", nama: "Hutan Gerilya", warna: "#2F8A48", checkpoint: "hutan" },
  kota: { id: "kota", nama: "Kota 1945", warna: "#9B2226", checkpoint: "kota" },
  pesisir: { id: "pesisir", nama: "Pesisir Benteng", warna: "#1D6E8C", checkpoint: "pesisir" },
  candi: { id: "candi", nama: "Puncak Candi", warna: "#B5651D", checkpoint: "candi" },
};

/** Wilayah tempat titik (x, z) berada; null = padang di antara wilayah. */
export function regionAt(x: number, z: number): RegionId | null {
  if (Math.abs(x) <= 16 && Math.abs(z) <= 16) return "alun";
  if (z < -46) return "candi";
  if (z > 42) return "pesisir";
  if (x < -18) return "hutan";
  if (x > 22) return "kota";
  return null;
}

/** Tinggi dataran Puncak Candi dan letak gerbang di ujung tangga. */
export const CANDI = { top: 2.4, edgeZ: -52, gateZ: -54, halfWidth: 24 };
export const PENJAGA_PULAU: Vec3 = [0, CANDI.top, -76];

// Rumah-rumah Kota 1945 (grid dengan jalan di antaranya). Dua petak dikosongkan
// menjadi lapangan bendera.
const RUMAH_X = [34, 50, 66, 80];
const RUMAH_Z = [-36, -20, -4, 12, 28];
export const LAPANGAN_KOTA: Vec3 = [58, 0, -4];
const rumah: Box[] = RUMAH_X.flatMap((x) =>
  RUMAH_Z.filter((z) => !(z === -4 && (x === 50 || x === 66))).flatMap((z, i): Box[] => {
    const tinggi = 4 + ((((x + z + i) % 3) + 3) % 3); // tinggi rumah bervariasi 4–6 m
    return [
      { pos: [x, (tinggi - 1) / 2, z], size: [7.5, tinggi + 1, 7.5], material: "rumah" },
      { pos: [x, tinggi + 0.4, z], size: [8.5, 0.8, 8.5], material: "atap" },
    ];
  }),
);

// Tangga ke Puncak Candi: 5 anak tangga setinggi 0,4 m (autostep pemain 0,45 m).
const tangga: Box[] = [1, 2, 3, 4, 5].map((k) => {
  const top = 0.4 * k;
  const zDepan = CANDI.edgeZ + (6 - k) * 1.2; // anak tangga terendah paling selatan
  return { pos: [0, (top - 1) / 2, zDepan - 0.6], size: [8, top + 1, 1.2], material: "candi" };
});

export const PRASASTI_PULAU: Prasasti[] = [
  { id: "prasasti-0", pos: [-42, 0, -24], region: "hutan" },
  { id: "prasasti-1", pos: [-70, 0, 4], region: "hutan" },
  { id: "prasasti-2", pos: [-52, 0, 30], region: "hutan" },
  { id: "prasasti-3", pos: [42, 0, -12], region: "kota" },
  { id: "prasasti-4", pos: [58, 0, 20], region: "kota" },
  { id: "prasasti-5", pos: [73, 0, -28], region: "kota" },
  { id: "prasasti-6", pos: [-40, 0, 60], region: "pesisir" },
  { id: "prasasti-7", pos: [0, 0, 66], region: "pesisir" },
  { id: "prasasti-8", pos: [40, 0, 64], region: "pesisir" },
];

/** Pohon: rapat di Hutan Gerilya, jarang di tempat lain; menjauhi jalan & prasasti. */
function pohonPulau(): Vec3[] {
  const r = acak(1945);
  const hasil: Vec3[] = [];
  const bebas = (x: number, z: number) =>
    PRASASTI_PULAU.every((p) => Math.hypot(p.pos[0] - x, p.pos[2] - z) > 5) &&
    Math.abs(z - 4) > 4 && // jalan barat–timur
    Math.abs(x) > 6; // jalan utara–selatan
  for (let i = 0; i < 400 && hasil.length < 80; i++) {
    const x = -86 + r() * 66;
    const z = -44 + r() * 84;
    if (bebas(x, z)) hasil.push([x, z, 0.9 + r() * 0.5]);
  }
  // Pepohonan jarang di padang dan pesisir
  for (let i = 0; i < 300 && hasil.length < 110; i++) {
    const x = -85 + r() * 170;
    const z = -45 + r() * 130;
    const reg = regionAt(x, z);
    if ((reg === null || reg === "pesisir") && bebas(x, z) && !(Math.abs(x) < 24 && z > 72)) hasil.push([x, z, 0.8 + r() * 0.4]);
  }
  // Pepohonan di sekeliling dataran candi
  [[-30, -60], [30, -62], [-32, -80], [32, -84], [-28, -92], [28, -92]].forEach(([x, z]) => hasil.push([x, z, 1.2]));
  return hasil;
}

/** Monster liar: berkeliaran di sekitar sarangnya, mengejar pemain yang mendekat. */
export type MonsterLiar = { id: string; pos: Vec3; warna: string };
export const MONSTER_PULAU: MonsterLiar[] = [
  { id: "buto-0", pos: [-34, 0, -12], warna: "#7B2D8E" },
  { id: "buto-1", pos: [-60, 0, -30], warna: "#9B2226" },
  { id: "buto-2", pos: [-78, 0, 18], warna: "#7B2D8E" },
  { id: "buto-3", pos: [-40, 0, 22], warna: "#2D6A4F" },
  { id: "buto-4", pos: [-62, 0, 36], warna: "#9B2226" },
  { id: "buto-5", pos: [-28, 0, 66], warna: "#1D6E8C" },
  { id: "buto-6", pos: [24, 0, 58], warna: "#1D6E8C" },
  { id: "buto-7", pos: [52, 0, 72], warna: "#7B2D8E" },
];

export const PULAU: World = {
  id: "pulau-arka",
  nama: "Pulau Arka",
  spawn: [0, 0, 8],
  killY: -3,
  waterY: -0.6,
  bounds: [-92, 92, -97, 92],
  boxes: [
    // Pasir pantai mengelilingi pulau, lalu daratan rumput di atasnya.
    { pos: [0, -1.06, -2.5], size: [196, 2, 201], material: "pasir" },
    { pos: [0, -1, -2.5], size: [180, 2, 185], material: "rumput" },
    // Alun-Alun dan jalan tanah ke empat penjuru (permukaan 2 cm di atas rumput).
    { pos: [0, -0.98, 0], size: [30, 2, 30], material: "plaza" },
    { pos: [-37.5, -0.98, 4], size: [45, 2, 4], material: "tanah" },
    { pos: [20.5, -0.98, 4], size: [11, 2, 5], material: "tanah" },
    { pos: [0, -0.98, -30.5], size: [6, 2, 31], material: "tanah" },
    { pos: [0, -0.98, 31], size: [6, 2, 32], material: "tanah" },
    // Kota 1945: jalan batu + rumah beratap
    { pos: [57, -0.98, -2], size: [62, 2, 84], material: "jalan" },
    ...rumah,
    // Pesisir Benteng: pantai lebar + benteng batu berbentuk U
    { pos: [0, -0.98, 69], size: [160, 2, 42], material: "pasir" },
    { pos: [0, 1.5, 86], size: [40, 3, 1.5], material: "candi" },
    { pos: [-20, 1.5, 80], size: [1.5, 3, 12], material: "candi" },
    { pos: [20, 1.5, 80], size: [1.5, 3, 12], material: "candi" },
    { pos: [-20, 2.5, 74], size: [4, 5, 4], material: "candi" },
    { pos: [20, 2.5, 74], size: [4, 5, 4], material: "candi" },
    // Puncak Candi: dataran tinggi (tidak bisa dipanjat dari samping), tangga, tembok gerbang
    { pos: [0, (CANDI.top - 1) / 2, -73], size: [CANDI.halfWidth * 2, CANDI.top + 1, 42], material: "tebing" },
    ...tangga,
    { pos: [-(CANDI.halfWidth + GATE_HALF_OPENING) / 2, CANDI.top + 2, CANDI.gateZ], size: [CANDI.halfWidth - GATE_HALF_OPENING, 4, 1.2], material: "candi" },
    { pos: [(CANDI.halfWidth + GATE_HALF_OPENING) / 2, CANDI.top + 2, CANDI.gateZ], size: [CANDI.halfWidth - GATE_HALF_OPENING, 4, 1.2], material: "candi" },
    // Candi berundak di belakang Penjaga
    { pos: [0, CANDI.top + 1, -88], size: [16, 2, 10], material: "candi" },
    { pos: [0, CANDI.top + 3, -88], size: [11, 2, 7], material: "candi" },
    { pos: [0, CANDI.top + 5, -88], size: [6, 2, 4], material: "candi" },
  ],
  trees: pohonPulau(),
  coins: [
    [-8, 1, 10], [8, 1, -8], [-30, 1, 4], [-60, 1, 4], [-36, 1, -36], [-76, 1, -20], [-66, 1, 26], [-30, 1, 34],
    [42, 1, 4], [58, 1, -12], [73, 1, 12], [42, 1, -28], [73, 1, 36], [0, 1, 30], [-55, 1, 70], [-15, 1, 58],
    [15, 1, 78], [55, 1, 56], [0, 1, -36], [0, 3.4, -62], [-14, 3.4, -70], [14, 3.4, -70],
  ].map((pos, i) => ({ id: `koin-${i}`, pos: pos as Vec3 })),
  interactables: [
    { id: "kiArka", pos: [4, 0, -2], radius: 2.8, label: "Bicara dengan Ki Arka" },
    ...PRASASTI_PULAU.map((p) => ({ id: p.id, pos: p.pos, radius: 2.6, label: "Baca prasasti" })),
    { id: "penjaga", pos: PENJAGA_PULAU, radius: 9, label: "Tantang Penjaga Candi" },
  ],
  portals: [],
  checkpoints: {
    start: [0, 0, 8],
    hutan: [-38, 0, 4],
    kota: [42, 0, 4],
    pesisir: [0, 0, 52],
    candi: [0, CANDI.top, -58],
  },
  prasasti: PRASASTI_PULAU,
};

export const WORLDS: Record<WorldId, World> = {
  "alun-alun": ALUN_ALUN,
  "lembah-pahlawan": LEMBAH,
  "pulau-arka": PULAU,
};
