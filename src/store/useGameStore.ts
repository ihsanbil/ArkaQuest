// State tunggal klien (Zustand) untuk petualangan Arka World.
//
// Store memegang ATURAN MAIN (misi, soal, XP, koin, Penjaga). Komponen 3D
// hanya melapor kejadian ("menginjak pijakan", "jatuh", "dekat NPC") dan
// membaca hasilnya. Posisi pemain dan kamera TIDAK disimpan di sini: itu
// berubah setiap frame dan ada di ref milik Player.

import { create } from "zustand";
import type { Soal } from "@/data/soal-lembah-pahlawan";
import { suara } from "@/lib/audio";
import { type Laporan, daftarLaporan, namaPemain } from "@/lib/laporan";
import { PAKET_BAWAAN, type Tantangan, paketAktif, urutanSoal } from "@/lib/paket";
import type { CharacterId } from "@/lib/characters";
import { type AchievementId, type Profile, loadProfile, saveProfile, xpForAnswer } from "@/lib/progress";
import { BRIDGE, WORLDS, type Vec3, type WorldId } from "@/lib/world/worlds";

export type Phase = "loading" | "ready" | "playing" | "paused" | "complete";
export type Quality = "low" | "mid" | "high";
type QuizSource = "gerbangKeberanian" | "gerbangKejujuran" | "penjaga";

export type Dialog = { speaker: string; lines: string[]; index: number };
export type Quiz = {
  source: QuizSource;
  soalId: string;
  picked: number | null;
  result: "correct" | "wrong" | null;
  /** Jawaban benar ditunjukkan setelah 2 kali salah pada soal yang sama. */
  reveal: boolean;
};

const GUARDIAN_HP = 3;
const HEARTS = 3;

const DIALOG: Record<string, Dialog> = {
  kiArka: {
    speaker: "Ki Arka",
    index: 0,
    lines: [
      "Selamat datang di Arka World. Aku Ki Arka, penjaga alun-alun ini.",
      "Setiap portal membawamu ke wilayah pengetahuan yang berbeda. Saat ini baru Lembah Pahlawan yang terbuka.",
      "Bergerak dengan W A S D, lompat dengan Spasi, tekan E untuk berbicara. Tahan dan seret mouse untuk memutar kamera.",
      "Masuklah ke portal Lembah Pahlawan di sebelah utara. Aku menunggu kabar baik darimu.",
    ],
  },
  nyiSekar: {
    speaker: "Nyi Sekar",
    index: 0,
    lines: [
      "Untung kamu datang. Penjaga Candi di ujung lembah menutup jalan para peziarah.",
      "Ia hanya memberi jalan kepada orang yang mengenal sejarah bangsanya.",
      "Gerbang di depan dikunci prasasti. Baca prasastinya dan jawab pertanyaannya, maka gerbang akan terbuka.",
      "Setelah itu ada jalur dan jembatan yang rapuh. Pilih dengan teliti. Koin di sekitar lembah boleh kamu ambil.",
    ],
  },
  penjaga: {
    speaker: "Penjaga Candi",
    index: 0,
    lines: ["Kau ingin lewat? Jawab pertanyaanku. Setiap jawaban benar meredupkan kekuatanku."],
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
  world: WorldId;
  character: CharacterId;
  quality: Quality;
  muted: boolean;
  profile: Profile;
  run: Run;
  /** Paket soal yang dimainkan (bawaan atau buatan guru). Tetap selama satu sesi. */
  paketJudul: string;
  bank: Record<string, Soal>;
  tantangan: Tantangan;
  /** Laporan belajar terakhir (ditampilkan di layar hasil). */
  laporan: Laporan | null;

  // Progres misi Lembah Pahlawan
  talkedSekar: boolean;
  gate1Open: boolean;
  pathSolved: boolean;
  pathCollapsed: number[];
  bridgeRow: number; // baris jembatan yang sedang dijawab (0, 1, lalu 2 = selesai)
  bridgeFallen: string[]; // "baris-kolom" pijakan yang runtuh
  gate2Open: boolean;
  guardian: { active: boolean; hp: number; hearts: number; defeated: boolean; queue: string[] };
  attempts: Record<string, number>;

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

  init(character: CharacterId, quality: Quality): void;
  start(): void;
  enterWorld(world: WorldId): void;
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
  collectCoin(id: string): void;
  reachCheckpoint(name: string): void;
  fellOff(): void;
  showToast(text: string): void;
};

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let factTimer: ReturnType<typeof setTimeout> | undefined;

const freshRun = (): Run => ({ xp: 0, coins: [], answered: 0, firstTry: 0, startedAt: Date.now() });
const freshQuest = (t: Tantangan) => ({
  talkedSekar: false,
  gate1Open: false,
  pathSolved: false,
  pathCollapsed: [] as number[],
  bridgeRow: 0,
  bridgeFallen: [] as string[],
  gate2Open: false,
  guardian: { active: false, hp: GUARDIAN_HP, hearts: HEARTS, defeated: false, queue: [...t.penjaga] },
  attempts: {} as Record<string, number>,
  dialog: null,
  dialogAfter: null,
  quiz: null,
  zone: null,
  nearInteract: null,
  fact: null,
  newAchievements: [] as AchievementId[],
});

export const useGameStore = create<GameState>((set, get) => {
  /** Catat jawaban benar: XP ke profil (langsung tersimpan) dan ke ringkasan wilayah. */
  const award = (soalId: string) => {
    const attempt = (get().attempts[soalId] ?? 0) + 1;
    const xp = xpForAnswer(attempt);
    set((s) => {
      const profile = { ...s.profile, xp: s.profile.xp + xp };
      saveProfile(profile);
      return {
        profile,
        attempts: { ...s.attempts, [soalId]: attempt },
        run: { ...s.run, xp: s.run.xp + xp, answered: s.run.answered + 1, firstTry: s.run.firstTry + (attempt === 1 ? 1 : 0) },
      };
    });
    suara.benar();
    get().showToast(`+${xp} XP`);
  };
  const miss = (soalId: string) => {
    set((s) => ({ attempts: { ...s.attempts, [soalId]: (s.attempts[soalId] ?? 0) + 1 } }));
    suara.salah();
  };
  const showFact = (soalId: string) => {
    const fakta = get().bank[soalId].fakta;
    if (!fakta) return; // fakta opsional di paket guru
    clearTimeout(factTimer);
    set({ fact: fakta });
    factTimer = setTimeout(() => set({ fact: null }), 6000);
  };

  const completeWorld = () => {
    const s = get();
    const earned: AchievementId[] = [];
    if (s.run.answered > 0 && s.run.firstTry === s.run.answered) earned.push("tanpaRagu");
    if (s.run.coins.length === WORLDS["lembah-pahlawan"].coins.length) earned.push("pemburuKoin");
    earned.push("penaklukPenjaga");
    const fresh = earned.filter((a) => !s.profile.achievements.includes(a));
    const profile: Profile = {
      ...s.profile,
      completed: s.profile.completed.includes(s.world) ? s.profile.completed : [...s.profile.completed, s.world],
      achievements: [...s.profile.achievements, ...fresh],
    };
    saveProfile(profile);
    suara.finis();
    // Laporan belajar untuk guru: percobaan per soal, urut lintasan.
    const paket = { judul: s.paketJudul, bawaan: false, bank: s.bank, tantangan: s.tantangan };
    const laporan: Laporan = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      nama: namaPemain.snapshot() || "Tanpa nama",
      paket: s.paketJudul,
      selesai: Date.now(),
      durasi: Math.round((Date.now() - s.run.startedAt) / 1000),
      xp: s.run.xp,
      soal: urutanSoal(paket).map((q) => [q.prompt.slice(0, 80), s.attempts[q.id] ?? 0]),
    };
    daftarLaporan.tambah(laporan);
    set({ profile, phase: "complete", newAchievements: earned, laporan });
  };

  return {
    phase: "loading",
    world: "alun-alun",
    character: "rogue",
    quality: "mid",
    muted: false,
    profile: { xp: 0, coins: 0, completed: [], achievements: [] },
    run: freshRun(),
    paketJudul: PAKET_BAWAAN.judul,
    bank: PAKET_BAWAAN.bank,
    tantangan: PAKET_BAWAAN.tantangan,
    laporan: null,
    ...freshQuest(PAKET_BAWAAN.tantangan),
    checkpoint: WORLDS["alun-alun"].spawn,
    respawnSeq: 0,
    toast: null,
    fx: { hit: 0, attack: 0, guardianHit: 0, guardianAttack: 0, cheer: 0 },
    input: { x: 0, y: 0, jump: false },

    init(character, quality) {
      const paket = paketAktif.snapshot();
      set({
        paketJudul: paket.judul,
        bank: paket.bank,
        tantangan: paket.tantangan,
        laporan: null,
        character,
        quality,
        profile: loadProfile(),
        phase: "ready",
        world: "alun-alun",
        checkpoint: WORLDS["alun-alun"].spawn,
        run: freshRun(),
        ...freshQuest(paket.tantangan),
      });
    },

    start() {
      suara.mulai();
      set({ phase: "playing" });
    },

    enterWorld(world) {
      suara.gapura();
      set({ world, phase: "playing", checkpoint: WORLDS[world].spawn, run: freshRun(), laporan: null, ...freshQuest(get().tantangan) });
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

    interact() {
      const s = get();
      if (s.phase !== "playing" || s.dialog || s.quiz) return;
      switch (s.nearInteract) {
        case "kiArka":
          set({ dialog: { ...DIALOG.kiArka } });
          break;
        case "nyiSekar":
          set({ dialog: { ...DIALOG.nyiSekar }, talkedSekar: true });
          break;
        case "gerbangKeberanian":
          if (s.gate1Open) return;
          if (!s.talkedSekar) return get().showToast("Prasastinya sulit dibaca. Coba bicara dulu dengan Nyi Sekar.");
          set({ quiz: { source: "gerbangKeberanian", soalId: s.tantangan.gerbangKeberanian, picked: null, result: null, reveal: false } });
          suara.gapura();
          break;
        case "gerbangKejujuran":
          if (s.gate2Open) return;
          set({ quiz: { source: "gerbangKejujuran", soalId: s.tantangan.gerbangKejujuran, picked: null, result: null, reveal: false } });
          suara.gapura();
          break;
        case "penjaga":
          if (s.guardian.defeated || s.guardian.active) return;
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
        const g = get().guardian;
        set({
          guardian: { ...g, active: true },
          quiz: { source: "penjaga", soalId: g.queue[0], picked: null, result: null, reveal: false },
        });
        suara.mulai();
      }
    },

    answerQuiz(choice) {
      const q = get().quiz;
      if (!q || q.result) return;
      const soal = get().bank[q.soalId];
      if (choice < 0 || choice >= soal.choices.length) return;
      const correct = choice === soal.correctIndex;

      if (correct) {
        award(q.soalId);
        set({ quiz: { ...q, picked: choice, result: "correct" } });
        if (q.source === "penjaga") {
          set((s) => ({ guardian: { ...s.guardian, hp: s.guardian.hp - 1 }, fx: { ...s.fx, attack: s.fx.attack + 1 } }));
        }
      } else {
        miss(q.soalId);
        const reveal = (get().attempts[q.soalId] ?? 0) >= 2;
        set({ quiz: { ...q, picked: choice, result: "wrong", reveal } });
        if (q.source === "penjaga") {
          set((s) => ({ guardian: { ...s.guardian, hearts: s.guardian.hearts - 1 }, fx: { ...s.fx, guardianAttack: s.fx.guardianAttack + 1 } }));
        }
      }
    },

    continueQuiz() {
      const s = get();
      const q = s.quiz;
      if (!q || !q.result) return;

      if (q.source !== "penjaga") {
        if (q.result === "correct") {
          const open = q.source === "gerbangKeberanian" ? { gate1Open: true } : { gate2Open: true };
          set({ ...open, quiz: null, fx: { ...s.fx, cheer: s.fx.cheer + 1 } });
          get().showToast("Gerbang terbuka");
        } else {
          set({ quiz: { ...q, picked: null, result: null } }); // coba lagi; `reveal` tetap
        }
        return;
      }

      // --- Pertarungan dengan Penjaga Candi ---
      const g = s.guardian;
      // Soal yang dijawab salah dikembalikan ke belakang antrean untuk ditanyakan lagi.
      const rest = g.queue.slice(1);
      const queue = q.result === "correct" ? rest : [...rest, q.soalId];
      if (g.hp <= 0) {
        set({ quiz: null, guardian: { ...g, active: false, defeated: true, queue }, fx: { ...s.fx, cheer: s.fx.cheer + 1 } });
        setTimeout(completeWorld, 2600);
        return;
      }
      if (g.hearts <= 0) {
        set({ quiz: null, guardian: { ...g, active: false, hp: GUARDIAN_HP, hearts: HEARTS, queue } });
        get().showToast("Penjaga masih terlalu kuat. Tarik napas, lalu tantang lagi.");
        return;
      }
      set({ guardian: { ...g, queue }, quiz: { source: "penjaga", soalId: queue[0], picked: null, result: null, reveal: false } });
    },

    stepPath(index) {
      const s = get();
      if (s.pathSolved || s.pathCollapsed.includes(index)) return;
      const soalId = s.tantangan.simpangTiga;
      if (index === s.bank[soalId].correctIndex) {
        award(soalId);
        showFact(soalId);
        set({ pathSolved: true });
      } else {
        miss(soalId);
        set({ pathCollapsed: [...s.pathCollapsed, index] });
      }
    },

    stepBridge(row, col) {
      const s = get();
      if (row !== s.bridgeRow || s.bridgeFallen.includes(`${row}-${col}`)) return;
      const soalId = s.tantangan.jembatan[row];
      if (col === s.bank[soalId].correctIndex) {
        award(soalId);
        showFact(soalId);
        set({ bridgeRow: row + 1 });
        if (row + 1 >= BRIDGE.rows.length) get().reachCheckpoint("seberang");
      } else {
        miss(soalId);
        set({ bridgeFallen: [...s.bridgeFallen, `${row}-${col}`] });
      }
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
  if (s.world === "alun-alun") return { title: "Masuk ke portal Lembah Pahlawan", detail: "Bicara dengan Ki Arka bila perlu petunjuk" };
  if (!s.talkedSekar) return { title: "Bicara dengan Nyi Sekar" };
  if (!s.gate1Open) return { title: "Buka Gerbang Keberanian", detail: "Tekan E di depan prasasti" };
  if (!s.pathSolved) return { title: "Pilih jalur yang benar di Simpang Tiga" };
  if (s.bridgeRow < BRIDGE.rows.length) return { title: "Seberangi Jembatan Persatuan", detail: `Pijakan ${s.bridgeRow}/${BRIDGE.rows.length}` };
  if (!s.gate2Open) return { title: "Buka Gerbang Kejujuran" };
  if (!s.guardian.defeated) return { title: "Kalahkan Penjaga Candi", detail: "Dekati dan tekan E" };
  return { title: "Wilayah selesai" };
}
