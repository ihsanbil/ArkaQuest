// State tunggal klien (Zustand) untuk petualangan Arka World.
//
// Store memegang ATURAN MAIN (misi, XP, koin, Penjaga). Penilaian jawaban
// diserahkan ke `Penilai` (lib/penilai.ts): lokal di Mode Latihan, server di
// mode kelas. Komponen 3D hanya melapor kejadian ("menginjak pijakan", "jatuh",
// "dekat NPC") dan membaca hasilnya. Posisi pemain dan kamera TIDAK disimpan di
// sini: itu berubah setiap frame dan ada di ref milik Player.

import { create } from "zustand";
import { suara } from "@/lib/audio";
import type { CharacterId } from "@/lib/characters";
import type { SesiKelas, StatusRoom } from "@/lib/kelas";
import { type Laporan, daftarLaporan, namaPemain } from "@/lib/laporan";
import { type GameMode, infoMode } from "@/lib/mode";
import { IDX, paketAktif } from "@/lib/paket";
import { type HasilFinis, type Penilai, PenilaiKelas, PenilaiLatihan, type SoalTampil } from "@/lib/penilai";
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
};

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
  fx: { hit: number; attack: number; guardianHit: number; guardianAttack: number; cheer: number };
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
      if (h.correct) {
        const xp = xpForAnswer(attempt);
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
        get().showToast(h.points !== null ? `+${h.points} poin` : `+${xp} XP`);
        ambilSoal(solved);
        ambilSoal(solved + 1);
      } else {
        set({ busy: false, attempts, kunci, salahDi: { ...s.salahDi, [idx]: [...(s.salahDi[idx] ?? []), choice] } });
        suara.salah();
      }
      return h;
    } catch (e) {
      set({ busy: false });
      get().showToast(pesanGalat(e));
      return null;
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
    fx: { hit: 0, attack: 0, guardianHit: 0, guardianAttack: 0, cheer: 0 },
    input: { x: 0, y: 0, jump: false },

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
        set({ quiz: { source, prasastiId, idx, picked: null, result: null, kunci: null, fakta: "" } });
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
        set({ guardian: { ...s.guardian, active: true }, quiz: { source: "penjaga", idx: s.solved, picked: null, result: null, kunci: null, fakta: "" } });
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
      if (h.correct && q.source === "prasasti" && q.prasastiId) set((s) => ({ prasastiLit: [...s.prasastiLit, q.prasastiId!] }));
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
      set({ quiz: { source: "penjaga", idx: s.solved, picked: null, result: null, kunci: null, fakta: "" } });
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

    collectCoin(id) {
      const s = get();
      if (s.run.coins.includes(id)) return;
      const profile = { ...s.profile, coins: s.profile.coins + 1 };
      saveProfile(profile);
      suara.lompat();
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
