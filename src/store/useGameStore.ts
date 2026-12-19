// State tunggal klien (Zustand) untuk petualangan Arka World.
//
// Store memegang ATURAN MAIN (misi, XP, koin, Penjaga). Penilaian jawaban
// diserahkan ke `Penilai` (lib/penilai.ts): lokal di Mode Latihan, server di
// mode kelas. Komponen 3D hanya melapor kejadian ("menginjak pijakan", "jatuh",
// "dekat NPC") dan membaca hasilnya. Posisi pemain dan kamera TIDAK disimpan di
// sini: itu berubah setiap frame dan ada di ref milik Player.

import { create } from "zustand";
import { suara } from "@/lib/audio";
import { efek } from "@/lib/efek";
import type { CharacterId } from "@/lib/characters";
import { type SesiKelas, type StatusPulau, type StatusRoom, kirimMonster, tangkisMonster } from "@/lib/kelas";
import { type Laporan, daftarLaporan, namaPemain } from "@/lib/laporan";
import { type GameMode, infoMode } from "@/lib/mode";
import { IDX, paketAktif } from "@/lib/paket";
import { BIAYA, type HasilFinis, type Penilai, PenilaiKelas, PenilaiLatihan, type Skill, type SoalTampil } from "@/lib/penilai";
import { type AchievementId, type Profile, loadProfile, saveProfile, xpForAnswer } from "@/lib/progress";
import { pesanGalat } from "@/lib/supabase";
import { BRIDGE, REGIONS, WORLDS, type RegionId, type Vec3, type WorldId } from "@/lib/world/worlds";

export type Phase = "loading" | "ready" | "playing" | "paused" | "complete";
export type Quality = "low" | "mid" | "high";
type QuizSource = "gerbangKeberanian" | "gerbangKejujuran" | "penjaga" | "prasasti";

export type Dialog = { speaker: string; lines: string[]; index: number };
export type Quiz = {
  source: QuizSource;
  /** Prasasti Pulau Arka yang sedang dibaca (hanya untuk source "prasasti"). */
  prasastiId?: string;
  idx: number;
  picked: number | null;
  result: "correct" | "wrong" | null;
  /** Indeks jawaban benar bila sudah boleh ditunjukkan (benar, atau setelah 2 kali salah). */
  kunci: number | null;
  fakta: string;
  /** Pilihan yang dicoret skill Obor (indeks tampilan). */
  coret: number[];
};

/** Duel dengan monster liar: mengulang soal ke-idx yang sudah pernah dijawab benar. */
export type Duel = { monsterId: string; idx: number; picked: number | null; result: "correct" | "wrong" | null; kunci: number | null };

/** Monster kiriman teman yang sedang mengincar pemain (kelas live). */
export type Serangan = {
  id: number;
  dari: string;
  /** Batas waktu menangkis (ms jam lokal). */
  berakhir: number;
  prompt: string;
  choices: string[];
  picked: number | null;
  hasil: "blocked" | "hit" | null;
  kunci: number | null;
};

/** Teman sekelas yang terlihat di Pulau Arka. */
export type Teman = { id: string; nickname: string; character: string; score: number; x: number; z: number; busy: boolean };
/** Calon target Kirim Monster (poin lebih tinggi dari saya). */
export type Target = { id: string; nickname: string; score: number; busy: boolean };

export const HATI_MAKS = 3;

/** Info kelas live untuk HUD (hanya di mode kelas). */
export type KelasInfo = {
  pin: string;
  judul: string;
  status: "lobby" | "playing" | "finished";
  /** Mode permainan pilihan guru. */
  gameMode: GameMode;
  /** Waktu mulai & selesai dalam jam LOKAL (sudah dikoreksi selisih jam server). */
  mulai: number | null;
  selesai: number | null;
  score: number;
  rank: number;
  total: number;
  top: { nickname: string; score: number; me: boolean }[];
};

const DIALOG: Record<string, Dialog> = {
  kiArka: {
    speaker: "Ki Arka",
    index: 0,
    lines: [
      "Selamat datang di Arka World. Aku Ki Arka, penjaga alun-alun ini.",
      "Portal di utara membawamu ke Pulau Arka: pulau luas dengan hutan, kota, pesisir, dan candi. Portal di barat menuju Lembah Pahlawan.",
      "Bergerak dengan W A S D, lompat dengan Spasi, tekan E untuk berbicara. Tahan dan seret mouse untuk memutar kamera.",
      "Masuklah ke portal. Aku menunggu kabar baik darimu.",
    ],
  },
  kiArkaKelas: {
    speaker: "Ki Arka",
    index: 0,
    lines: [
      "Selamat datang di kelas hari ini. Teman-temanmu sedang berkumpul di alun-alun.",
      "Pakai waktu menunggu untuk berlatih: W A S D untuk berjalan, Spasi untuk melompat, E untuk berbicara.",
      "Begitu gurumu menekan Mulai, kalian semua langsung dibawa ke Pulau Arka. Jawaban benar menambah poinmu di papan guru.",
    ],
  },
  nyiSekar: {
    speaker: "Nyi Sekar",
    index: 0,
    lines: [
      "Untung kamu datang. Penjaga Candi di ujung lembah menutup jalan para peziarah.",
      "Ia hanya memberi jalan kepada orang yang tekun belajar.",
      "Gerbang di depan dikunci prasasti. Baca prasastinya dan jawab pertanyaannya, maka gerbang akan terbuka.",
      "Setelah itu ada jalur dan jembatan yang rapuh. Pilih dengan teliti. Koin di sekitar lembah boleh kamu ambil.",
    ],
  },
  kiArkaPulau: {
    speaker: "Ki Arka",
    index: 0,
    lines: [
      "Selamat datang di Pulau Arka. Penjaga Candi di puncak utara menutup jalan ke candi.",
      "Prasasti tersebar di Hutan Gerilya, Kota 1945, dan Pesisir Benteng. Lihat titik emas di peta mini.",
      "Setiap prasasti yang kamu jawab dengan benar akan menyala. Bila cukup banyak yang menyala, gerbang Puncak Candi terbuka.",
      "Hati-hati dengan monster di hutan dan pesisir. Selamat berpetualang.",
    ],
  },
  penjaga: {
    speaker: "Penjaga Candi",
    index: 0,
    lines: ["Kau ingin lewat? Jawab semua pertanyaanku. Setiap jawaban benar meredupkan kekuatanku."],
  },
};

type Run = {
  xp: number;
  coins: string[];
  answered: number; // jumlah soal yang terjawab benar
  firstTry: number; // yang benar pada percobaan pertama
  startedAt: number;
};

type GameState = {
  phase: Phase;
  mode: "latihan" | "kelas";
  world: WorldId;
  character: CharacterId;
  quality: Quality;
  muted: boolean;
  profile: Profile;
  run: Run;

  /** Judul kuis dan soal yang sudah diambil (indeks = urutan tantangan, lihat IDX). */
  judul: string;
  jumlahSoal: number;
  soal: (SoalTampil | null)[];
  /** Jumlah soal yang sudah benar = indeks soal yang sedang dikerjakan. */
  solved: number;
  /** Jawaban benar yang sudah diketahui per indeks soal (untuk menyalakan jalur/pijakan). */
  kunci: Record<number, number>;
  /** Percobaan per indeks soal (bertambah saat salah; dicatat saat benar). */
  attempts: number[];
  /** Pilihan yang sudah dijawab salah per indeks soal (dicoret di HUD & dunia). */
  salahDi: Record<number, number[]>;
  /** Menunggu jawaban server: cegah pijakan/jalur terpicu dua kali. */
  busy: boolean;

  // Progres misi Lembah Pahlawan (diturunkan dari `solved`, lihat progres()).
  talkedSekar: boolean;
  gate1Open: boolean;
  pathSolved: boolean;
  pathCollapsed: number[];
  bridgeRow: number; // baris jembatan yang sedang dijawab (0, 1, lalu 2 = selesai)
  bridgeFallen: string[]; // "baris-kolom" pijakan yang runtuh
  gate2Open: boolean;
  /** Pulau Arka: prasasti yang sudah menyala (terjawab benar). */
  prasastiLit: string[];
  /** Pulau Arka: gerbang Puncak Candi terbuka (semua soal prasasti sudah benar). */
  candiOpen: boolean;
  /** Pulau Arka: wilayah tempat pemain berada (untuk HUD). */
  region: RegionId | null;
  guardian: { active: boolean; hp: number; max: number; defeated: boolean };

  dialog: Dialog | null;
  dialogAfter: "battle" | null;
  quiz: Quiz | null;
  zone: "simpang" | "jembatan" | null;
  nearInteract: string | null;
  checkpoint: Vec3;
  respawnSeq: number;
  fact: string | null;
  toast: string | null;
  /** Penghitung efek: komponen 3D membandingkannya per frame tanpa re-render. */
  fx: { hit: number; attack: number; guardianHit: number; guardianAttack: number; cheer: number; kena: number };

  // --- Pulau Arka: energi, skill, monster, teman ---
  energi: number;
  tameng: boolean;
  semangat: boolean;
  hati: number;
  duel: Duel | null;
  serangan: Serangan | null;
  teman: Teman[];
  targets: Target[];
  /** Guru mengizinkan serangan antar siswa. */
  seranganAktif: boolean;
  /** Daftar target Kirim Monster sedang terbuka. */
  pilihTarget: boolean;
  /** Monster liar yang sedang kabur/tidur sampai waktu ini (ms). */
  monsterKO: Record<string, number>;
  /** Ditulis joystick layar sentuh, dibaca Player di useFrame. */
  input: { x: number; y: number; jump: boolean };
  newAchievements: AchievementId[];

  kelas: KelasInfo | null;
  /** Hasil akhir kelas (peringkat & bonus finis) atau waktu habis. */
  hasilKelas: (HasilFinis & { waktuHabis: boolean }) | null;
  /** Laporan belajar Mode Latihan (ditampilkan di layar hasil). */
  laporan: Laporan | null;

  init(character: CharacterId, quality: Quality, sesi: SesiKelas | null): void;
  start(): void;
  enterWorld(world: WorldId): void;
  masukPortal(world: WorldId): void;
  terapkanStatus(st: StatusRoom, terimaMs: number): void;
  pause(): void;
  resume(): void;
  setMuted(m: boolean): void;
  setNear(id: string | null): void;
  setZone(zone: GameState["zone"]): void;
  interact(): void;
  advanceDialog(): void;
  answerQuiz(choice: number): void;
  continueQuiz(): void;
  stepPath(index: number): void;
  stepBridge(row: number, col: number): void;
  setRegion(region: RegionId | null): void;
  pakaiSkill(s: Skill | "monster"): Promise<void>;
  kirimKe(targetId: string): Promise<void>;
  batalPilih(): void;
  /** Monster liar menangkap pemain. Mengembalikan true bila duel dimulai. */
  mulaiDuel(monsterId: string): boolean;
  jawabDuel(choice: number): Promise<void>;
  tutupDuel(): void;
  tangkis(choice: number): Promise<void>;
  collectCoin(id: string): void;
  reachCheckpoint(name: string): void;
  fellOff(): void;
  showToast(text: string): void;
};

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let factTimer: ReturnType<typeof setTimeout> | undefined;

// Penilai aktif. Bukan bagian state React (tidak perlu memicu render).
let penilai: Penilai = new PenilaiLatihan(paketAktif.snapshot());
let sesi: SesiKelas | null = null;
/** Progres siswa menurut server (untuk melanjutkan setelah refresh di tengah kelas). */
let solvedServer = 0;
/** Kabar serangan yang sudah diberitahukan (agar toast tidak berulang tiap polling). */
const kabarTerlihat = new Set<number>();
/** Serangan yang sudah dijawab di perangkat ini (menunggu server menutupnya). */
const seranganDijawab = new Set<number>();
let skillSibuk = false;

/**
 * Indeks soal pertama yang dijawab saat melawan Penjaga Candi.
 * Lembah Pahlawan: soal 5 dst. Pulau Arka: tiga soal terakhir (sisanya di prasasti).
 */
export function penjagaMulai(world: WorldId, jumlah: number) {
  return world === "pulau-arka" ? Math.max(0, jumlah - 3) : IDX.penjaga;
}

/** Status misi diturunkan dari jumlah soal yang sudah benar. */
function progres(solved: number, jumlah: number, world: WorldId) {
  const mulai = penjagaMulai(world, jumlah);
  return {
    gate1Open: solved > IDX.gerbangKeberanian,
    pathSolved: solved > IDX.simpangTiga,
    bridgeRow: Math.min(Math.max(solved - IDX.jembatan[0], 0), BRIDGE.rows.length),
    gate2Open: solved > IDX.gerbangKejujuran,
    candiOpen: solved >= mulai,
    guardianHp: Math.max(0, jumlah - Math.max(solved, mulai)),
    guardianMax: jumlah - mulai,
  };
}

const freshRun = (): Run => ({ xp: 0, coins: [], answered: 0, firstTry: 0, startedAt: Date.now() });
const freshQuest = (jumlah: number, world: WorldId) => {
  const p = progres(0, jumlah, world);
  return {
    soal: Array.from({ length: jumlah }, () => null) as (SoalTampil | null)[],
    solved: 0,
    kunci: {} as Record<number, number>,
    salahDi: {} as Record<number, number[]>,
    attempts: Array.from({ length: jumlah }, () => 0),
    busy: false,
    talkedSekar: false,
    gate1Open: false,
    pathSolved: false,
    pathCollapsed: [] as number[],
    bridgeRow: 0,
    bridgeFallen: [] as string[],
    gate2Open: false,
    prasastiLit: [] as string[],
    candiOpen: p.candiOpen,
    region: null as RegionId | null,
    hati: HATI_MAKS,
    duel: null as Duel | null,
    pilihTarget: false,
    monsterKO: {} as Record<string, number>,
    guardian: { active: false, hp: p.guardianHp, max: p.guardianMax, defeated: false },
    dialog: null,
    dialogAfter: null,
    quiz: null,
    zone: null,
    nearInteract: null,
    fact: null,
    newAchievements: [] as AchievementId[],
    hasilKelas: null,
    laporan: null,
  };
};

export const useGameStore = create<GameState>((set, get) => {
  const showFact = (fakta: string) => {
    if (!fakta) return; // fakta opsional di kuis buatan guru
    clearTimeout(factTimer);
    set({ fact: fakta });
    factTimer = setTimeout(() => set({ fact: null }), 6000);
  };

  /** Ambil soal ke-idx (bila belum ada). Di mode kelas server hanya mengizinkan soal sekarang + satu berikutnya. */
  const ambilSoal = (idx: number) => {
    const s = get();
    if (idx >= s.jumlahSoal || s.soal[idx]) return;
    penilai
      .ambil(idx)
      .then((q) => set((st) => ({ soal: st.soal.map((x, i) => (i === idx ? q : x)) })))
      .catch((e) => get().showToast(pesanGalat(e)));
  };

  /**
   * Kirim jawaban untuk soal ke-idx lalu terapkan hasilnya. Satu jalur untuk
   * semua tantangan (gerbang, jalur, pijakan, Penjaga).
   */
  const nilai = async (idx: number, choice: number) => {
    set({ busy: true });
    try {
      const h = await penilai.jawab(idx, choice);
      const s = get();
      const attempt = s.attempts[idx] + 1;
      const attempts = s.attempts.map((n, i) => (i === idx ? attempt : n));
      const kunci = h.kunci === null ? s.kunci : { ...s.kunci, [idx]: h.kunci };
      set({ energi: h.energi, ...(h.correct ? { semangat: false } : {}) });
      if (h.correct) {
        const xp = xpForAnswer(attempt) * (h.berlipat ? 2 : 1); // Semangat: XP ×2 (poin kelas ×2 dihitung server)
        const profile = { ...s.profile, xp: s.profile.xp + xp };
        saveProfile(profile);
        const solved = idx + 1;
        const p = progres(solved, s.jumlahSoal, s.world);
        set({
          busy: false,
          attempts,
          kunci,
          solved,
          profile,
          run: { ...s.run, xp: s.run.xp + xp, answered: s.run.answered + 1, firstTry: s.run.firstTry + (attempt === 1 ? 1 : 0) },
          kelas: s.kelas && h.score !== null ? { ...s.kelas, score: h.score } : s.kelas,
        });
        set((st) => ({ ...p, guardian: { ...st.guardian, hp: p.guardianHp } }));
        suara.benar();
        efek.kirim({ jenis: "benar", teks: h.points !== null ? `+${h.points}` : `+${xp} XP`, warna: h.berlipat ? "#F0BB5C" : "#F2C94C" });
        get().showToast((h.points !== null ? `+${h.points} poin` : `+${xp} XP`) + (h.berlipat ? " (Semangat ×2)" : ""));
        ambilSoal(solved);
        ambilSoal(solved + 1);
      } else {
        set({ busy: false, attempts, kunci, salahDi: { ...s.salahDi, [idx]: [...(s.salahDi[idx] ?? []), choice] } });
        suara.salah();
        efek.kirim({ jenis: "salah" });
      }
      return h;
    } catch (e) {
      set({ busy: false });
      get().showToast(pesanGalat(e));
      return null;
    }
  };

  /**
   * Bagian polling khusus Pulau Arka (poll_room): energi & skill dari server,
   * teman di peta, target Kirim Monster, monster yang mengincar saya, dan kabar serangan.
   */
  const terapkanPulau = (st: StatusPulau, rank: number, keLokal: (iso: string | null) => number | null) => {
    const me = st.me.player_id;
    const teman: Teman[] = st.players
      .filter((p) => p.id !== me && p.x !== null && p.z !== null)
      .map((p) => ({ id: p.id, nickname: p.nickname, character: p.character, score: p.score, x: p.x!, z: p.z!, busy: p.busy }));
    // Target sah: peringkat di atas saya, belum finis, sudah menjawab minimal satu soal (sama dengan syarat server).
    const targets: Target[] = st.players
      .slice(0, Math.max(0, rank - 1))
      .filter((p) => p.score > st.me.score && p.finish_rank === null && p.solved > 0)
      .map((p) => ({ id: p.id, nickname: p.nickname, score: p.score, busy: p.busy }));
    set({ energi: st.me.energy, tameng: st.me.shield, semangat: st.me.boost, seranganAktif: st.room.attacks_enabled, teman, targets });

    // Monster kiriman teman.
    const s = get();
    const inc = st.incoming;
    if (inc && !seranganDijawab.has(inc.id) && s.serangan?.id !== inc.id && s.phase === "playing") {
      // Tampilkan 10 detik; server memberi 12 detik sejak serangan terlihat (selisih untuk jeda jaringan).
      const berakhir = (keLokal(inc.expires_at) ?? Date.now() + 12000) - 2000;
      set({ serangan: { id: inc.id, dari: inc.from, berakhir, prompt: inc.prompt, choices: inc.choices, picked: null, hasil: null, kunci: null } });
      suara.salah();
    } else if (!inc && s.serangan && s.serangan.hasil === null) {
      set({ serangan: null }); // waktu habis: hasilnya datang lewat kabar di bawah
    }

    for (const k of st.news) {
      if (kabarTerlihat.has(k.id)) continue;
      kabarTerlihat.add(k.id);
      if (seranganDijawab.has(k.id) && !k.mine) continue; // sudah diberi tahu saat menangkis
      const pesan = k.mine
        ? { hit: `Monstermu mengenai ${k.target}: +${k.points} poin`, blocked: `${k.target} menangkis monstermu`, shielded: `Tameng ${k.target} menahan monstermu`, fizzled: `${k.target} tidak terlihat, monstermu kembali` }[k.status]
        : { hit: `Monster ${k.attacker} mengenaimu: -${k.points} poin`, blocked: `Kamu menangkis monster ${k.attacker}`, shielded: `Tamengmu menahan monster ${k.attacker}`, fizzled: "" }[k.status];
      if (pesan) get().showToast(pesan);
      if (!k.mine && k.status === "hit") {
        set((x) => ({ fx: { ...x.fx, kena: x.fx.kena + 1 } }));
        efek.kirim({ jenis: "kena", teks: `-${k.points}`, warna: "#E5533D" });
      }
    }
  };

  const completeWorld = async (waktuHabis = false) => {
    let finis: HasilFinis | null = null;
    if (!waktuHabis) {
      try {
        finis = await penilai.selesai();
      } catch (e) {
        get().showToast(pesanGalat(e));
      }
    }
    const s = get();
    if (s.phase === "complete") return;
    const earned: AchievementId[] = [];
    if (!waktuHabis) {
      if (s.run.answered > 0 && s.run.firstTry === s.run.answered) earned.push("tanpaRagu");
      const koin = WORLDS[s.world].coins.length;
      if (koin > 0 && s.run.coins.length === koin) earned.push("pemburuKoin");
      if (s.world !== "alun-alun") earned.push("penaklukPenjaga");
    }
    const fresh = earned.filter((a) => !s.profile.achievements.includes(a));
    const profile: Profile = {
      ...s.profile,
      completed: waktuHabis || s.profile.completed.includes(s.world) ? s.profile.completed : [...s.profile.completed, s.world],
      achievements: [...s.profile.achievements, ...fresh],
    };
    saveProfile(profile);
    suara.finis();
    efek.kirim({ jenis: "finis", warna: "#F2C94C" });

    let laporan: Laporan | null = null;
    if (penilai.mode === "latihan") {
      // Laporan belajar Mode Latihan: percobaan per soal, urut lintasan.
      laporan = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        nama: namaPemain.snapshot() || "Tanpa nama",
        paket: s.judul,
        selesai: Date.now(),
        durasi: Math.round((Date.now() - s.run.startedAt) / 1000),
        xp: s.run.xp,
        soal: s.soal.map((q, i) => [(q?.prompt ?? "").slice(0, 80), s.attempts[i]]),
      };
      daftarLaporan.tambah(laporan);
    }
    const hasilKelas = penilai.mode === "kelas" ? { rank: finis?.rank ?? 0, bonus: finis?.bonus ?? 0, score: finis?.score ?? s.kelas?.score ?? 0, waktuHabis } : null;
    set({ profile, phase: "complete", newAchievements: earned, laporan, hasilKelas, quiz: null, dialog: null });
  };

  return {
    phase: "loading",
    mode: "latihan",
    world: "alun-alun",
    character: "rogue",
    quality: "mid",
    muted: false,
    profile: { xp: 0, coins: 0, completed: [], achievements: [] },
    run: freshRun(),
    judul: "",
    jumlahSoal: 0,
    ...freshQuest(0, "alun-alun"),
    kelas: null,
    checkpoint: WORLDS["alun-alun"].spawn,
    respawnSeq: 0,
    toast: null,
    fx: { hit: 0, attack: 0, guardianHit: 0, guardianAttack: 0, cheer: 0, kena: 0 },
    input: { x: 0, y: 0, jump: false },
    energi: 0,
    tameng: false,
    semangat: false,
    serangan: null,
    teman: [],
    targets: [],
    seranganAktif: true,

    init(character, quality, sesiBaru) {
      sesi = sesiBaru;
      let judul: string;
      let jumlah: number;
      if (sesi) {
        // Jumlah soal & judul datang dari server pada status pertama (terapkanStatus).
        judul = "";
        jumlah = 0;
      } else {
        const paket = paketAktif.snapshot();
        penilai = new PenilaiLatihan(paket);
        judul = paket.judul;
        jumlah = penilai.jumlah;
      }
      set({
        character,
        quality,
        mode: sesi ? "kelas" : "latihan",
        profile: loadProfile(),
        phase: "ready",
        world: "alun-alun",
        checkpoint: WORLDS["alun-alun"].spawn,
        run: freshRun(),
        judul,
        jumlahSoal: jumlah,
        kelas: null,
        energi: 0,
        tameng: false,
        semangat: false,
        serangan: null,
        teman: [],
        targets: [],
        ...freshQuest(jumlah, "alun-alun"),
      });
    },

    start() {
      suara.mulai();
      set({ phase: "playing" });
    },

    enterWorld(world) {
      suara.gapura();
      set({ world, phase: "playing", checkpoint: WORLDS[world].spawn, run: freshRun(), ...freshQuest(get().jumlahSoal, world) });
      if (world === "alun-alun") return;
      // Mode kelas setelah refresh: lanjutkan dari progres yang tercatat di server.
      const n = get().mode === "kelas" ? Math.min(solvedServer, get().jumlahSoal) : 0;
      if (n > 0) {
        const s = get();
        const p = progres(n, s.jumlahSoal, world);
        const mulai = penjagaMulai(world, s.jumlahSoal);
        let checkpoint = s.checkpoint;
        if (world === "pulau-arka") {
          // Prasasti mana yang dulu dinyalakan tidak dicatat server; nyalakan n prasasti pertama.
          const ids = (WORLDS[world].prasasti ?? []).slice(0, Math.min(n, mulai)).map((x) => x.id);
          set({ prasastiLit: ids });
          if (n >= mulai) checkpoint = WORLDS[world].checkpoints.candi;
        } else {
          const cp = n >= IDX.penjaga ? "pelataran" : n >= IDX.gerbangKejujuran ? "seberang" : n >= IDX.jembatan[0] ? "jembatan" : "simpang";
          checkpoint = WORLDS[world].checkpoints[cp];
        }
        set((st) => ({ ...p, solved: n, talkedSekar: true, guardian: { ...st.guardian, hp: p.guardianHp }, checkpoint }));
      }
      ambilSoal(n);
      ambilSoal(n + 1);
    },

    masukPortal(world) {
      const s = get();
      if (s.mode === "kelas" && world !== "alun-alun") {
        const k = s.kelas;
        const dunia = k ? infoMode(k.gameMode).dunia : null;
        if (k && world !== dunia) return get().showToast(`Gurumu memilih ${infoMode(k.gameMode).nama}.`);
        if (!k || k.status === "lobby" || (k.mulai !== null && Date.now() < k.mulai)) return get().showToast("Tunggu gurumu menekan Mulai. Kalian akan berangkat bersama.");
        if (k.status === "finished") return get().showToast("Kelas sudah berakhir.");
      }
      get().enterWorld(world);
    },

    terapkanStatus(st, terimaMs) {
      const s = get();
      // Koreksi selisih jam: waktu server saat respons diterima ≈ terimaMs.
      const offset = terimaMs - Date.parse(st.server_now);
      const keLokal = (iso: string | null) => (iso ? Date.parse(iso) + offset : null);
      const urut = st.players;
      const rank = urut.findIndex((p) => p.id === st.me.player_id) + 1;
      const kelas: KelasInfo = {
        pin: st.room.pin,
        judul: st.room.title,
        status: st.room.status,
        gameMode: (st.room.game_mode ?? "petualangan") as GameMode,
        mulai: keLokal(st.room.started_at),
        selesai: keLokal(st.room.ends_at),
        score: st.me.score,
        rank,
        total: urut.length,
        top: urut.slice(0, 5).map((p) => ({ nickname: p.nickname, score: p.score, me: p.id === st.me.player_id })),
      };

      // Status pertama: siapkan penilai server dengan jumlah soal dari room.
      if (sesi && (penilai.mode !== "kelas" || s.jumlahSoal !== st.room.question_count)) {
        penilai = new PenilaiKelas(sesi.token, st.room.question_count);
        set({ judul: st.room.title, jumlahSoal: st.room.question_count, ...freshQuest(st.room.question_count, s.world) });
      }
      set({ kelas });
      solvedServer = st.me.solved;
      if ("incoming" in st) terapkanPulau(st as StatusPulau, rank, keLokal);

      // Guru menekan Mulai → semua siswa di alun-alun berangkat bersama setelah hitung mundur.
      const s2 = get();
      if (st.room.status === "playing" && s2.world === "alun-alun" && s2.phase === "playing" && kelas.mulai !== null) {
        const sisa = kelas.mulai - Date.now();
        setTimeout(() => {
          const s3 = get();
          if (s3.world === "alun-alun" && s3.phase === "playing" && s3.mode === "kelas") s3.enterWorld(infoMode(s3.kelas?.gameMode).dunia);
        }, Math.max(0, sisa));
      }
      // Sudah finis tetapi halaman dimuat ulang: langsung tampilkan hasil.
      if (st.me.finished_at && s2.phase === "playing" && s2.world !== "alun-alun") void completeWorld();
      // Waktu habis / guru mengakhiri kelas.
      else if (st.room.status === "finished" && s2.phase !== "complete" && s2.phase !== "loading" && s2.phase !== "ready") {
        if (st.me.finished_at) set({ hasilKelas: { rank: st.me.finish_rank ?? 0, bonus: 0, score: st.me.score, waktuHabis: false } });
        void completeWorld(!st.me.finished_at);
      }
    },

    pause() {
      if (get().phase === "playing") set({ phase: "paused" });
    },
    resume() {
      if (get().phase === "paused") set({ phase: "playing" });
    },
    setMuted(m) {
      suara.setMuted(m);
      set({ muted: m });
    },

    setNear(id) {
      if (get().nearInteract !== id) set({ nearInteract: id });
    },
    setZone(zone) {
      if (get().zone !== zone) set({ zone });
    },
    setRegion(region) {
      if (get().region === region) return;
      set({ region });
      // Masuk wilayah baru = titik muncul kembali bila jatuh ke laut.
      if (region && region !== "candi") get().reachCheckpoint(REGIONS[region].checkpoint);
    },

    interact() {
      const s = get();
      if (s.phase !== "playing" || s.dialog || s.quiz) return;
      const bukaSoal = (source: QuizSource, idx: number, prasastiId?: string) => {
        if (!s.soal[idx]) {
          ambilSoal(idx);
          return get().showToast("Prasasti sedang dibaca, coba sebentar lagi.");
        }
        set({ quiz: { source, prasastiId, idx, picked: null, result: null, kunci: null, fakta: "", coret: [] } });
        suara.gapura();
      };
      const near = s.nearInteract;
      if (near?.startsWith("prasasti-")) {
        if (s.prasastiLit.includes(near)) return get().showToast("Prasasti ini sudah menyala.");
        if (s.candiOpen) return get().showToast("Gerbang Puncak Candi sudah terbuka. Naik ke utara.");
        return bukaSoal("prasasti", s.solved, near);
      }
      const mulai = penjagaMulai(s.world, s.jumlahSoal);
      switch (near) {
        case "kiArka":
          // Di Pulau Arka, Ki Arka berperan sebagai pemandu (sama seperti Nyi Sekar di lembah).
          set({ dialog: { ...(s.world === "pulau-arka" ? DIALOG.kiArkaPulau : s.mode === "kelas" ? DIALOG.kiArkaKelas : DIALOG.kiArka) }, talkedSekar: s.talkedSekar || s.world === "pulau-arka" });
          break;
        case "nyiSekar":
          set({ dialog: { ...DIALOG.nyiSekar }, talkedSekar: true });
          break;
        case "gerbangKeberanian":
          if (s.gate1Open) return;
          if (!s.talkedSekar) return get().showToast("Prasastinya sulit dibaca. Coba bicara dulu dengan Nyi Sekar.");
          bukaSoal("gerbangKeberanian", IDX.gerbangKeberanian);
          break;
        case "gerbangKejujuran":
          if (s.gate2Open) return;
          if (s.solved < IDX.gerbangKejujuran) return get().showToast("Selesaikan dulu tantangan sebelumnya.");
          bukaSoal("gerbangKejujuran", IDX.gerbangKejujuran);
          break;
        case "penjaga":
          if (s.guardian.defeated || s.guardian.active) return;
          if (s.solved < mulai)
            return get().showToast(s.world === "pulau-arka" ? "Nyalakan dulu prasasti di seluruh pulau." : "Penjaga hanya mau melawan yang sudah melewati kedua gerbang.");
          set({ dialog: { ...DIALOG.penjaga }, dialogAfter: "battle" });
          break;
      }
    },

    advanceDialog() {
      const d = get().dialog;
      if (!d) return;
      if (d.index + 1 < d.lines.length) return set({ dialog: { ...d, index: d.index + 1 } });
      const after = get().dialogAfter;
      set({ dialog: null, dialogAfter: null });
      if (after === "battle") {
        const s = get();
        ambilSoal(s.solved);
        set({ guardian: { ...s.guardian, active: true }, quiz: { source: "penjaga", idx: s.solved, picked: null, result: null, kunci: null, fakta: "", coret: [] } });
        suara.mulai();
      }
    },

    async answerQuiz(choice) {
      const q = get().quiz;
      if (!q || q.result || get().busy) return;
      const soal = get().soal[q.idx];
      if (!soal || choice < 0 || choice >= soal.choices.length) return;
      set({ quiz: { ...q, picked: choice } });
      const h = await nilai(q.idx, choice);
      if (!h) return set({ quiz: { ...q, picked: null } });
      set({ quiz: { ...q, picked: choice, result: h.correct ? "correct" : "wrong", kunci: h.kunci, fakta: h.fakta } });
      if (h.correct && q.source === "prasasti" && q.prasastiId) {
        set((s) => ({ prasastiLit: [...s.prasastiLit, q.prasastiId!] }));
        const batu = WORLDS[get().world].prasasti?.find((b) => b.id === q.prasastiId);
        efek.kirim({ jenis: "prasasti", pos: batu ? [batu.pos[0], batu.pos[1] + 1.6, batu.pos[2]] : undefined, warna: "#F2C94C" });
      }
      if (q.source === "penjaga") {
        set((s) => ({ fx: h.correct ? { ...s.fx, attack: s.fx.attack + 1 } : { ...s.fx, guardianAttack: s.fx.guardianAttack + 1 } }));
      }
    },

    continueQuiz() {
      const s = get();
      const q = s.quiz;
      if (!q || !q.result) return;

      if (q.result === "wrong") {
        // Coba lagi soal yang sama; jawaban benar tetap tampil bila sudah dibuka (`kunci`).
        return set({ quiz: { ...q, picked: null, result: null } });
      }
      if (q.source === "prasasti") {
        set({ quiz: null, fx: { ...s.fx, cheer: s.fx.cheer + 1 } });
        return get().showToast(s.candiOpen ? "Gerbang Puncak Candi terbuka" : "Prasasti menyala");
      }
      if (q.source !== "penjaga") {
        set({ quiz: null, fx: { ...s.fx, cheer: s.fx.cheer + 1 } });
        return get().showToast("Gerbang terbuka");
      }

      // --- Pertarungan dengan Penjaga Candi: lanjut ke soal berikutnya sampai habis ---
      if (s.solved >= s.jumlahSoal) {
        set({ quiz: null, guardian: { ...s.guardian, active: false, defeated: true }, fx: { ...s.fx, cheer: s.fx.cheer + 1 } });
        setTimeout(() => void completeWorld(), 2600);
        return;
      }
      ambilSoal(s.solved);
      set({ quiz: { source: "penjaga", idx: s.solved, picked: null, result: null, kunci: null, fakta: "", coret: [] } });
    },

    async stepPath(index) {
      const s = get();
      if (s.pathSolved || s.busy || s.pathCollapsed.includes(index) || s.solved !== IDX.simpangTiga || !s.soal[IDX.simpangTiga]) return;
      const h = await nilai(IDX.simpangTiga, index);
      if (!h) return;
      if (h.correct) showFact(h.fakta);
      else set((st) => ({ pathCollapsed: [...st.pathCollapsed, index] }));
    },

    async stepBridge(row, col) {
      const s = get();
      const idx = IDX.jembatan[row];
      if (row !== s.bridgeRow || s.busy || s.bridgeFallen.includes(`${row}-${col}`) || s.solved !== idx || !s.soal[idx]) return;
      const h = await nilai(idx, col);
      if (!h) return;
      if (h.correct) {
        showFact(h.fakta);
        if (row + 1 >= BRIDGE.rows.length) get().reachCheckpoint("seberang");
      } else set((st) => ({ bridgeFallen: [...st.bridgeFallen, `${row}-${col}`] }));
    },

    async pakaiSkill(sk) {
      const s = get();
      if (s.phase !== "playing" || skillSibuk) return;
      if (s.world !== "pulau-arka") return get().showToast("Skill hanya bisa dipakai di Pulau Arka.");
      if (sk === "monster") {
        if (s.mode !== "kelas") return get().showToast("Kirim Monster hanya ada di kelas live, melawan teman sekelas.");
        if (!s.seranganAktif) return get().showToast("Gurumu mematikan serangan antar teman.");
        if (s.energi < BIAYA.monster) return get().showToast("Energi belum cukup.");
        return set({ pilihTarget: !s.pilihTarget });
      }
      if (s.energi < BIAYA[sk]) return get().showToast("Energi belum cukup.");
      let idx = s.solved;
      if (sk === "obor") {
        // Obor dipakai di panel soal prasasti / Penjaga yang sedang terbuka.
        const q = s.quiz;
        if (!q || q.result) return get().showToast("Pakai Obor saat membaca prasasti.");
        if (q.coret.length) return get().showToast("Obor sudah dipakai di soal ini.");
        idx = q.idx;
      }
      skillSibuk = true;
      try {
        const h = await penilai.skill(sk, idx);
        set({ energi: h.energi, tameng: h.tameng, semangat: h.semangat });
        const q = get().quiz;
        if (sk === "obor" && h.hapus !== null && q) set({ quiz: { ...q, coret: [...q.coret, h.hapus] } });
        suara.gapura();
        efek.kirim({ jenis: "skill", warna: { obor: "#F2A541", tameng: "#7FB7E0", semangat: "#F0BB5C" }[sk] });
        get().showToast({ obor: "Obor menyingkirkan satu jawaban salah", tameng: "Tameng siap menahan satu monster", semangat: "Semangat: jawaban benar berikutnya ×2" }[sk]);
      } catch (e) {
        get().showToast(pesanGalat(e));
      } finally {
        skillSibuk = false;
      }
    },

    async kirimKe(targetId) {
      const s = get();
      if (!sesi || skillSibuk) return;
      const t = s.targets.find((x) => x.id === targetId);
      skillSibuk = true;
      try {
        const r = await kirimMonster(sesi.token, targetId);
        set({ energi: r.energy, pilihTarget: false });
        suara.mulai();
        get().showToast(r.status === "shielded" ? `Tameng ${t?.nickname ?? "temanmu"} menahan monstermu` : `Monster berlari ke ${t?.nickname ?? "temanmu"}`);
        if (r.status === "shielded") kabarTerlihat.add(r.id);
      } catch (e) {
        get().showToast(pesanGalat(e));
      } finally {
        skillSibuk = false;
      }
    },

    batalPilih() {
      set({ pilihTarget: false });
    },

    mulaiDuel(monsterId) {
      const s = get();
      if (s.phase !== "playing" || s.duel || s.quiz || s.dialog || s.serangan || s.guardian.active || s.solved === 0) return false;
      // Monster mengulang soal yang sudah pernah dijawab benar (latihan mengingat).
      const pilihan = Array.from({ length: s.solved }, (_, i) => i);
      const idx = pilihan[Math.floor(Math.random() * pilihan.length)];
      ambilSoal(idx);
      set({ duel: { monsterId, idx, picked: null, result: null, kunci: null } });
      suara.salah();
      return true;
    },

    async jawabDuel(choice) {
      const d = get().duel;
      if (!d || d.result || get().busy) return;
      set({ duel: { ...d, picked: choice }, busy: true });
      try {
        const h = await penilai.duel(d.idx, choice);
        const s = get();
        set({ busy: false, energi: h.energi, duel: { ...d, picked: choice, result: h.correct ? "correct" : "wrong", kunci: h.kunci } });
        if (h.correct) {
          // Menang: monster kabur, dapat XP & koin. Poin kelas tidak berubah.
          const profile = { ...s.profile, xp: s.profile.xp + 10, coins: s.profile.coins + 1 };
          saveProfile(profile);
          set((x) => ({ profile, run: { ...x.run, xp: x.run.xp + 10 }, fx: { ...x.fx, attack: x.fx.attack + 1 } }));
          suara.benar();
          efek.kirim({ jenis: "monsterKalah", teks: "+10 XP", warna: "#9BD17A" });
        } else {
          set((x) => ({ hati: x.hati - 1, fx: { ...x.fx, kena: x.fx.kena + 1 } }));
          suara.salah();
          efek.kirim({ jenis: "kena", teks: "-1 hati", warna: "#E5533D" });
        }
      } catch (e) {
        set({ busy: false, duel: { ...d, picked: null } });
        get().showToast(pesanGalat(e));
      }
    },

    tutupDuel() {
      const s = get();
      const d = s.duel;
      if (!d || !d.result) return;
      const menang = d.result === "correct";
      // Monster yang kalah kabur 40 detik; yang menang mundur 5 detik supaya pemain sempat menjauh.
      set({ duel: null, monsterKO: { ...s.monsterKO, [d.monsterId]: Date.now() + (menang ? 40000 : 5000) } });
      if (menang) return get().showToast("Monster kabur: +10 XP, +1 koin");
      if (s.hati <= 0) {
        set((x) => ({ hati: HATI_MAKS, respawnSeq: x.respawnSeq + 1 }));
        get().showToast("Kamu pingsan dan kembali ke titik aman. Poinmu tetap.");
      }
    },

    async tangkis(choice) {
      const sr = get().serangan;
      if (!sr || sr.hasil || sr.picked !== null || !sesi) return;
      set({ serangan: { ...sr, picked: choice } });
      seranganDijawab.add(sr.id);
      try {
        const r = await tangkisMonster(sesi.token, sr.id, choice);
        set({ serangan: { ...sr, picked: choice, hasil: r.blocked ? "blocked" : "hit", kunci: r.kunci } });
        if (r.blocked) {
          suara.benar();
          efek.kirim({ jenis: "skill", teks: "Tertangkis", warna: "#7FB7E0" });
        } else {
          set((x) => ({ fx: { ...x.fx, kena: x.fx.kena + 1 } }));
          efek.kirim({ jenis: "kena", teks: `-${r.points}`, warna: "#E5533D" });
        }
        get().showToast(r.blocked ? `Monster ${sr.dari} tertangkis` : `Monster ${sr.dari} mengenaimu: -${r.points} poin`);
      } catch (e) {
        get().showToast(pesanGalat(e));
      }
      setTimeout(() => {
        if (get().serangan?.id === sr.id) set({ serangan: null });
      }, 1800);
    },

    collectCoin(id) {
      const s = get();
      if (s.run.coins.includes(id)) return;
      const profile = { ...s.profile, coins: s.profile.coins + 1 };
      saveProfile(profile);
      suara.lompat();
      const koin = WORLDS[s.world].coins.find((c) => c.id === id);
      efek.kirim({ jenis: "koin", teks: "+1", pos: koin?.pos, warna: "#F2C94C" });
      set({ profile, run: { ...s.run, coins: [...s.run.coins, id] } });
    },

    reachCheckpoint(name) {
      const cp = WORLDS[get().world].checkpoints[name];
      if (cp) set({ checkpoint: cp });
    },

    fellOff() {
      suara.jatuh();
      set((s) => ({ respawnSeq: s.respawnSeq + 1, fx: { ...s.fx, hit: s.fx.hit + 1 } }));
    },

    showToast(text) {
      clearTimeout(toastTimer);
      set({ toast: text });
      toastTimer = setTimeout(() => set({ toast: null }), 2600);
    },
  };
});

/** Langkah misi saat ini, dihitung dari progres (bukan disimpan). */
export function currentQuest(s: GameState): { title: string; detail?: string } {
  if (s.world === "alun-alun") {
    if (s.mode === "kelas") {
      if (!s.kelas || s.kelas.status === "lobby") return { title: "Menunggu guru memulai", detail: "Berlatih bergerak di alun-alun" };
      return { title: "Bersiap berangkat ke Pulau Arka" };
    }
    return { title: "Masuk ke portal Pulau Arka", detail: "Bicara dengan Ki Arka bila perlu petunjuk" };
  }
  if (s.world === "pulau-arka") {
    const perlu = penjagaMulai(s.world, s.jumlahSoal);
    if (!s.candiOpen) return { title: "Nyalakan prasasti", detail: `${Math.min(s.solved, perlu)}/${perlu} menyala` };
    if (!s.guardian.defeated) return { title: "Kalahkan Penjaga Candi", detail: `Sisa kekuatan ${s.guardian.hp}/${s.guardian.max}` };
    return { title: "Pulau selesai" };
  }
  if (!s.talkedSekar && !s.gate1Open) return { title: "Bicara dengan Nyi Sekar" };
  if (!s.gate1Open) return { title: "Buka Gerbang Keberanian", detail: "Tekan E di depan prasasti" };
  if (!s.pathSolved) return { title: "Pilih jalur yang benar di Simpang Tiga" };
  if (s.bridgeRow < BRIDGE.rows.length) return { title: "Seberangi Jembatan Persatuan", detail: `Pijakan ${s.bridgeRow}/${BRIDGE.rows.length}` };
  if (!s.gate2Open) return { title: "Buka Gerbang Kejujuran" };
  if (!s.guardian.defeated) return { title: "Kalahkan Penjaga Candi", detail: `Sisa kekuatan ${s.guardian.hp}/${s.guardian.max}` };
  return { title: "Wilayah selesai" };
}
