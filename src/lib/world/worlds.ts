// Tata letak dunia sebagai DATA (bukan file model): kotak-kotak tanah/tebing
// dengan collider primitif, posisi koin, NPC, titik interaksi, dan checkpoint.
// Sumbu: Y ke atas, pemain maju ke arah -Z. Permukaan tanah di y = 0.

export type Vec3 = [number, number, number];
export type Material = "rumput" | "tanah" | "tebing" | "candi" | "plaza";

export type Box = { pos: Vec3; size: Vec3; material: Material };
export type Interactable = { id: string; pos: Vec3; radius: number; label: string };
export type Portal = { id: string; pos: Vec3; worldId: WorldId | null; nama: string };

export type WorldId = "alun-alun" | "lembah-pahlawan" | "kota-kurir" | "sungai-arung" | "menara-merdeka" | "benteng-pesisir";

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
  // Lima portal mode permainan membentuk busur di utara alun-alun.
  portals: [
    { id: "p-lembah", pos: [-12, 0, -8], worldId: "lembah-pahlawan", nama: "Lembah Pahlawan" },
    { id: "p-kurir", pos: [-6.5, 0, -13.5], worldId: "kota-kurir", nama: "Lari Kurir" },
    { id: "p-menara", pos: [0, 0, -15.5], worldId: "menara-merdeka", nama: "Menara Merdeka" },
    { id: "p-sungai", pos: [6.5, 0, -13.5], worldId: "sungai-arung", nama: "Arung Sungai" },
    { id: "p-benteng", pos: [12, 0, -8], worldId: "benteng-pesisir", nama: "Benteng Pesisir" },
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

/**
 * Dunia mode arcade (kurir, sungai, menara, benteng) tidak memakai fisika
 * Rapier maupun data kotak: adegannya dibangun komponen di components/modes/.
 * Entri di sini hanya agar store bisa memperlakukan semua dunia dengan seragam.
 */
const arena = (id: WorldId, nama: string): World => ({
  id, nama, spawn: [0, 0, 0], killY: -100, boxes: [], trees: [], coins: [], interactables: [], portals: [], checkpoints: { start: [0, 0, 0] },
});

export const WORLDS: Record<WorldId, World> = {
  "alun-alun": ALUN_ALUN,
  "lembah-pahlawan": LEMBAH,
  "kota-kurir": arena("kota-kurir", "Kota 1945"),
  "sungai-arung": arena("sungai-arung", "Sungai Logistik"),
  "menara-merdeka": arena("menara-merdeka", "Menara Merdeka"),
  "benteng-pesisir": arena("benteng-pesisir", "Benteng Pesisir"),
};

/** Dunia yang dimainkan dengan komponen mode arcade (bukan Player + Rapier). */
export const isArena = (w: WorldId) => w !== "alun-alun" && w !== "lembah-pahlawan";
