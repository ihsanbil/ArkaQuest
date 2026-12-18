# 01 — Arsitektur Sistem ArkaQuest

> Repositori: `project-arsa` · Platform: **ArkaQuest** — kuis sebagai perjalanan 3D menuju cahaya ilmu.

## 1. Gambaran Besar

```
┌──────────────────────── Browser (Next.js App Router) ────────────────────────┐
│                                                                               │
│  /  (Join)        /host (Dashboard Guru)        /play/[roomId] (Arena 3D)     │
│     │                   │                              │                      │
│     │            ┌──────┴───────┐        ┌─────────────┴──────────────┐       │
│     │            │ Host UI 2D   │        │ <Canvas> R3F + Rapier       │       │
│     │            │ (React+TW)   │        │  GameScene / Player /       │       │
│     │            └──────┬───────┘        │  QuizGate / LevelTrack      │       │
│     │                   │                └─────────────┬──────────────┘       │
│     │                   │                 UI overlay 2D: QuizModal,           │
│     │                   │                 VirtualJoystick, LeaderboardHUD     │
│     └─────────┬─────────┴──────────────────────┬───────┘                      │
│               │      Zustand: useGameStore     │  (state tunggal klien)       │
│               └───────────────┬────────────────┘                              │
│        src/lib/backend/* (Local | Supabase)  ·  src/lib/multiplayer.ts        │
└───────────────────────────────┼───────────────────────────────────────────────┘
                                │  HTTPS: RPC + polling 3 dtk
                                │  WebSocket: relay posisi pemain lain (opsional)
┌───────────────────────────────┼──────────────── Supabase Free ────────────────┐
│  Auth      → HANYA guru (email + password). Pemain: player token dari RPC.    │
│  Postgres + RLS → quiz_sets, questions, rooms, room_players, player_gates,    │
│                   answers                                                     │
│  RPC (SECURITY DEFINER) → join_room, get_room_state, open_gate,               │
│     submit_answer, reach_finish  ← SATU-SATUNYA jalur skor                    │
│     create_room, start_room, end_room, kick_player, room_report (guru)        │
│  Realtime  → Broadcast relay host (≤ ±60 pesan/dtk). Tanpa Presence &         │
│              Postgres Changes (hemat kuota 100 pesan/dtk paket gratis)        │
└───────────────────────────────────────────────────────────────────────────────┘
```

### Prinsip arsitektur

1. **Server berwenang atas skor, klien berwenang atas gerak.** Posisi karakter dihitung lokal (responsif, tanpa lag), tetapi *jawaban, poin, cooldown, dan finis* hanya bisa diubah lewat RPC Postgres. Kunci jawaban (`correct_index`) **tidak pernah** dikirim ke browser pemain.
2. **Dua jenis data jaringan, dua jalur berbeda.**
   - *Data penting & persisten* (skor, status room, jawaban) → tabel Postgres + RPC.
   - *Data efemeral* (posisi pemain lain) → Realtime **Broadcast** lewat relay host, frekuensi rendah, tidak pernah disimpan ke DB, dan murni kosmetik.
   - Detail anggaran pesan untuk paket gratis: `03-skema-database.md` §1 dan §6.
3. **Single-player dulu, multiplayer sebagai lapisan.** Semua gameplay berjalan melalui interface `GameBackend` (lihat §4). MVP memakai `LocalBackend` (soal JSON lokal); multiplayer cukup menukar ke `SupabaseBackend` tanpa menyentuh komponen 3D.
4. **100 % gratis, tanpa fitur AI.** Semua keputusan harus muat di paket gratis Vercel + Supabase (lihat `00-kesesuaian-padeco.md`). Lintasan, gapura, dan audio dibuat prosedural di kode; karakter memakai model ber-rig CC0 (KayKit) yang dioptimasi.
5. **Komponen 3D tidak re-render karena input atau jaringan.** Input joystick & posisi remote ditulis ke *ref*/store transien dan dibaca di `useFrame`, bukan lewat state React.

## 2. Tech Stack & Alasannya

| Lapisan | Pilihan | Catatan |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | Halaman 3D di-*client-render* (`dynamic(..., { ssr: false })`); halaman join/host tetap ringan. |
| 3D | `@react-three/fiber`, `@react-three/drei` | drei: `useGLTF` (+meshopt), `useAnimations`, `KeyboardControls`, `Instances`, `PerformanceMonitor`, `AdaptiveDpr`, `Text`. Karakter: `.glb` ber-rig + `AnimationMixer`; lintasan: geometri prosedural. |
| Fisika | `@react-three/rapier` | WASM, cepat. Pemain lokal = `KinematicCharacterController`; pemain remote **bukan** rigid body. |
| State | Zustand | Satu store, *slice* per domain; selector + `subscribe` transien untuk data per-frame. |
| Styling | Tailwind CSS | Token warna Batik Sogan & Arka Gold di `tailwind.config` (§5). |
| Backend | Supabase (Free) | Postgres + RLS, RPC, Auth (guru saja), Realtime Broadcast. Tanpa server game terpisah. |
| Audio | Web Audio API | Bunyi gamelan disintesis (oscillator + envelope), tanpa file. |
| Hosting | Vercel Hobby (gratis) | Keepalive Supabase lewat GitHub Actions terjadwal. |

## 3. Struktur Folder

```
project-arsa/
├─ .github/workflows/keepalive.yml   # ping Supabase harian (cegah jeda proyek gratis)
├─ public/
│  └─ models/characters/            # 5 karakter KayKit (±110 KB) + animations.glb (±340 KB), CC0
├─ tools/optimize-characters.mjs     # skrip optimasi aset karakter (gltf-transform)
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx
│  │  ├─ page.tsx                    # Join room: PIN → nama → avatar
│  │  ├─ host/page.tsx               # Dashboard guru: kuis, buat room, monitor
│  │  └─ play/[roomId]/page.tsx      # Arena 3D (lobi → main → podium)
│  ├─ data/kuis-demo-pahlawan.ts     # kuis bawaan Mode Latihan (tanpa server)
│  ├─ components/
│  │  ├─ Arena.tsx                   # perangkai kanvas 3D + lapisan UI; memilih backend
│  │  ├─ canvas/
│  │  │  ├─ GameScene.tsx            # Canvas, Physics, lighting golden hour, fog
│  │  │  ├─ Player.tsx               # Character controller lokal + kamera follow
│  │  │  ├─ Character.tsx            # Model KayKit + AnimationMixer (idle/lari/lompat/terpental/sorak)
│  │  │  ├─ RemotePlayers.tsx        # Karakter pemain lain (tanpa fisika, interpolasi sepanjang lintasan)
│  │  │  ├─ QuizGate.tsx             # Gapura + collider penghalang + animasi buka
│  │  │  ├─ LevelTrack.tsx           # Lintasan dari definisi level TS (instanced)
│  │  │  └─ Podium.tsx
│  │  └─ ui/
│  │     ├─ QuizModal.tsx
│  │     ├─ VirtualJoystick.tsx
│  │     ├─ LeaderboardHUD.tsx
│  │     └─ BatikPattern.tsx         # Ornamen kawung/parang opacity 5–8 %
│  ├─ store/
│  │  └─ useGameStore.ts
│  ├─ lib/
│  │  ├─ multiplayer.ts              # Relay posisi pemain lain (host ↔ pemain), throttle
│  │  ├─ backend/                    # GameBackend: LocalBackend, SupabaseBackend
│  │  ├─ supabase/client.ts
│  │  ├─ audio.ts                    # Sintesis bunyi gamelan (Web Audio)
│  │  ├─ level/                      # definisi level "Jalan Para Pahlawan" + tipe
│  │  └─ device.ts                   # deteksi tier perangkat (low/mid/high)
│  └─ types/
├─ supabase/
│  └─ migrations/0001_init.sql       # skema + RLS + RPC (lihat 03-skema-database)
└─ docs/
```

## 4. Lapisan Domain Klien

### 4.1 Interface backend

```ts
// src/lib/backend/types.ts
export interface GameBackend {
  joinRoom(pin: string, nickname: string, avatar: AvatarConfig): Promise<JoinResult>; // simpan token
  getState(): Promise<RoomState>;                                // dipanggil polling tiap 3 dtk
  openGate(gateIndex: number): Promise<PublicQuestion>;          // server mencatat opened_at
  submitAnswer(gateIndex: number, choiceIndex: number): Promise<AnswerResult>;
  reachFinish(): Promise<FinishResult>;
}

export type PublicQuestion = {
  questionId: string; prompt: string; choices: string[];
  timeLimitS: number; attempt: number;             // TANPA correctIndex
};
export type AnswerResult = {
  isCorrect: boolean; pointsAwarded: number; totalScore: number;
  streak: number; cooldownUntil?: string;           // ISO, bila salah
};
```

`LocalBackend` mengimplementasikan interface yang sama dengan soal dari JSON (validasi di klien — dapat diterima untuk mode latihan/MVP).

### 4.2 Zustand store (ringkas)

```ts
type Phase = 'join' | 'lobby' | 'countdown' | 'playing' | 'quiz' | 'finished' | 'podium';

interface GameState {
  phase: Phase;
  room: { id: string; pin: string; status: RoomStatus } | null;
  me: { playerId: string; nickname: string; avatar: AvatarConfig; score: number; streak: number };
  progress: { solvedGates: Set<number>; checkpointIndex: number; cooldownUntil: number | null };
  activeQuiz: { gateIndex: number; question: PublicQuestion; openedAt: number } | null;
  leaderboard: LeaderboardRow[];
  input: { move: { x: number; y: number }; jump: boolean };   // ditulis joystick/keyboard, dibaca useFrame
  quality: 'low' | 'mid' | 'high';
  // actions
  triggerGate(i: number): Promise<void>;
  answer(choice: number): Promise<void>;
  respawnAtCheckpoint(): void;
}
```

Aturan: komponen 2D memakai selector (`useGameStore(s => s.me.score)`); komponen 3D membaca `useGameStore.getState().input` di dalam `useFrame` — **tidak** berlangganan.

### 4.3 Siklus hidup room

```
host: create room ──► status=lobby ──(start_room)──► playing* ──(semua finis | waktu habis | end_room)──► finished
      * start_room mengisi started_at = now()+3s; klien menampilkan countdown sampai started_at
pemain:   join_room ─► polling lobi ─────────────────────────────► gerak + open_gate/submit_answer ─► reach_finish ─► podium
```

## 5. Design Tokens (Tailwind)

```ts
// tailwind.config.ts → theme.extend.colors
sogan:  { 950: '#2C1A11', 900: '#3B2314' },     // frame, header, panel gelap
kayu:   { 700: '#6B4423', 600: '#8B5A2B' },     // tombol sekunder, kartu
mori:   { 50:  '#F5EFE6', 100: '#EAE0D5' },     // latar modal soal
arka:   { 500: '#D4AF37', 400: '#E09F3E' },     // aksen, skor, CTA, glow
pisang: { 700: '#2D6A4F' },                     // benar
terakota:{ 700: '#9B2226' },                    // salah
```

- Teks soal: `text-sogan-950` di atas `bg-mori-50` (rasio kontras 14,5:1, lolos WCAG AAA).
- Teks di atas tombol emas `arka-500` memakai `sogan-950` (7,9:1) — bukan putih (hanya 2,1:1, gagal WCAG). Teks putih di atas hijau pisang (6,4:1) dan terakota (7,9:1) aman.
- Ornamen: `BatikPattern` sebagai SVG `pattern` inline (kawung untuk modal soal, parang untuk layar gagal/cooldown) dengan `opacity-[0.06]`, tanpa gambar raster.
- Tipografi: judul serif berkarakter (mis. *Cormorant Garamond*/*Marcellus*), isi sans yang mudah dibaca di layar kecil (mis. *Plus Jakarta Sans*), keduanya via `next/font` (self-hosted, tanpa CLS).

## 6. Keamanan & Integritas

| Ancaman | Mitigasi |
|---|---|
| Pemain membaca kunci jawaban dari network | Tabel `questions` tidak bisa di-`SELECT` pemain (RLS). Soal dikirim lewat `open_gate` tanpa `correct_index`. |
| Pemain memalsukan skor | Kolom skor hanya ditulis fungsi `SECURITY DEFINER`; RLS tidak memberi `UPDATE` ke pemain. |
| Memalsukan waktu respons | `opened_at` dicatat server di `open_gate`; waktu respons = `now() - opened_at` di server. |
| Lompat langsung ke finis | `reach_finish` menolak jika belum semua gate berstatus `solved`. |
| Spam jawaban (brute force pilihan) | Cooldown server-side (`cooldown_until`) setelah jawaban salah; poin menurun per percobaan. |
| Mencuri identitas pemain lain | Token 64 heksadesimal (±244 bit acak), DB hanya menyimpan hash SHA-256; RPC tidak pernah mengembalikan token pemain lain. |
| Posisi palsu di kanal broadcast | Posisi hanya kosmetik (tidak memengaruhi skor). Klien meng-*clamp* lompatan posisi tak wajar. |
| Tebak PIN / spam join | PIN 6 digit; `max_players` per room (dikunci `FOR UPDATE`); host bisa *kick* & mengunci room. |
| Nama tidak pantas | Host bisa *kick*; filter kata sederhana di klien. |

## 7. Keputusan yang Sengaja Ditunda

- **Server game dedicated (Colyseus/Node + WebSocket)** — tidak dibutuhkan selama fisika antar-pemain tidak saling memengaruhi (pemain tidak bisa saling dorong). Ditinjau ulang hanya jika ingin mode PvP/tabrakan antar-pemain atau >60 pemain per room.
- **Editor level visual** — v1 memakai level JSON buatan tim; editor masuk fase lanjutan.
