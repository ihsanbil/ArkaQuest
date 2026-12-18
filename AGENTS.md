# AGENTS.md — Panduan untuk Agen AI & Kontributor ArkaQuest

Baca file ini **sebelum** mengubah apa pun. File ini merangkum keputusan yang sudah diambil; detailnya ada di `docs/`. Jika sebuah permintaan bertentangan dengan aturan di bawah, **berhenti dan tanyakan ke pemilik proyek**. Jangan mengubah keputusan diam-diam.

## 1. Konteks Proyek

- **ArkaQuest** (repo `project-arsa`): kuis kelas sebagai *obstacle course* 3D di browser. Guru membuat kuis & room; siswa bergabung dengan PIN dan menjawab soal di **Gapura Soal** sepanjang lintasan **"Jalan Para Pahlawan"**.
- Dibuat untuk **PADECO 2026 — Cabang Vibe Coding**. Tema: *"Generasi Berkarakter, Wujudkan Semangat Lewat Karya Digital"* (studi kasus Pahlawan) + tema proyek **Produktivitas**.
- **Tenggat pengumpulan: 23 Des 2026, 23.59 WIB.** Code freeze 23 Des 18.00 WIB. Setelah itu **jangan push fitur ke branch yang dinilai**.
- Bahasa UI, komentar kode, dan dokumen: **Bahasa Indonesia**. Nama variabel/fungsi: Inggris.

## 2. Aturan yang Tidak Boleh Dilanggar

1. **100 % gratis, tanpa fitur AI di produk.** Jangan menambah layanan berbayar, API AI (OpenAI, Gemini, Claude, dll.), atau dependensi yang butuh kartu kredit. Layanan yang dipakai: Vercel Hobby, Supabase Free, GitHub Actions.
2. **Kunci jawaban tidak pernah dikirim ke browser pemain.** Pemain mendapat soal hanya dari RPC `open_gate` (tanpa `correct_index`). Di Mode Latihan (`LocalBackend`) kunci memang ada di klien; itu diterima karena tanpa skor resmi.
3. **Skor hanya diubah oleh server.** Semua perubahan gameplay lewat RPC `SECURITY DEFINER` di `supabase/migrations/`. Jangan menambah policy `INSERT/UPDATE` untuk pemain dan jangan menghitung skor resmi di klien.
4. **Pemain tidak memakai Supabase Auth.** Login anonim Supabase dibatasi 30/jam per IP (satu kelas = satu IP). Pemain memakai *player token* dari `join_room`, disimpan di `localStorage`; DB hanya menyimpan hash SHA-256. Guru memakai email + password.
5. **Hemat kuota Realtime (Free: 100 pesan/detik, kirim + terima dihitung).**
   - Skor, status room, leaderboard, lobi → **polling HTTP `get_room_state`** (±3 detik).
   - Realtime hanya untuk posisi kosmetik pemain lain lewat **relay host** dengan periode ≥ 2 detik (rumus di `docs/03` §6).
   - **Jangan** memakai Presence atau Postgres Changes, dan jangan broadcast posisi per pemain ke semua klien.
6. **Orisinalitas.** Semua kode ditulis selama 17–23 Des 2026; jangan menyalin kode proyek lain. Aset pihak ketiga hanya yang berlisensi bebas (CC0) **dan** wajib dicatat di `README.md` + `public/models/characters/CREDITS.md`.
7. **Performa mobile adalah syarat, bukan bonus.** Target ≥ 30 FPS di Android kelas bawah. Lihat aturan §4.

## 3. Arsitektur Singkat

```
src/app/                 page.tsx (join + Mode Latihan) · host/ (guru) · play/[roomId]/ (arena)
src/components/canvas/   GameScene, Player, Character, RemotePlayers, LevelTrack, QuizGate, Checkpoint, Podium
src/components/ui/       QuizModal, VirtualJoystick, LeaderboardHUD, BatikPattern, HUD
src/store/useGameStore   Zustand: phase, me, progress, activeQuiz, input, quality
src/lib/backend/         GameBackend interface → LocalBackend (latihan) | SupabaseBackend (kelas)
src/lib/level/           definisi level "Jalan Para Pahlawan" (data, bukan file model)
src/lib/audio.ts         bunyi gamelan disintesis Web Audio (tanpa file audio)
supabase/migrations/     skema + RLS + RPC (sumber kebenaran aturan main)
public/models/characters KayKit CC0, dioptimasi: <karakter>.glb (mesh+rig) + animations.glb (klip bersama)
tools/                   skrip optimasi aset
```

- Komponen 3D **tidak boleh** bergantung langsung pada Supabase. Semua akses jaringan lewat `GameBackend`.
- Menukar `LocalBackend` ↔ `SupabaseBackend` tidak boleh mengubah komponen di `components/canvas/`.

## 4. Konvensi Kode 3D (React Three Fiber)

- **Jangan `setState`/`set()` Zustand di dalam `useFrame`** untuk data per-frame. Baca input lewat `useGameStore.getState()` dan simpan posisi di `ref`.
- Jangan membuat objek baru per frame. Gunakan ulang `Vector3`/`Quaternion` yang dideklarasikan di level modul.
- Pemain lokal: Rapier `KinematicCharacterController`. Collider lintasan: primitif (`cuboid`), **bukan** trimesh. Gate, checkpoint, dan kill zone: **cek posisi** di `useFrame` Player (bukan sensor Rapier: body kinematik tidak memicu event sensor tanpa `ActiveCollisionTypes` khusus, dan cek posisi lebih murah serta mudah dijelaskan).
- Pemain lain **tidak masuk dunia fisika**; hanya karakter yang diinterpolasi.
- Karakter: muat dengan `useGLTF` (meshopt aktif), `SkeletonUtils.clone` per instance, klip dari `animations.glb`. Nama klip yang tersedia: `Unarmed_Idle, Running_A, Walking_A, Jump_Start, Jump_Idle, Jump_Land, Hit_A, Cheer, Death_A, Interact, Sit_Floor_Idle`. Klip lain **tidak ada**; untuk menambahnya, jalankan ulang `tools/optimize-characters.mjs`.
- Bayangan real-time hanya di tier `high`. Tanpa post-processing di tier `low`/`mid`.
- Halaman `/` tidak boleh mengimpor three.js. Canvas dimuat dengan `dynamic(..., { ssr: false })`.

## 5. Desain Visual (jangan diganti tanpa persetujuan)

| Token Tailwind | Hex | Pemakaian |
|---|---|---|
| `sogan-950` / `sogan-900` | `#2C1A11` / `#3B2314` | frame, header, panel gelap, **teks di atas emas** |
| `kayu-700` / `kayu-600` | `#6B4423` / `#8B5A2B` | tombol sekunder, kartu |
| `mori-50` / `mori-100` | `#F5EFE6` / `#EAE0D5` | latar modal soal |
| `arka-500` / `arka-400` | `#D4AF37` / `#E09F3E` | aksen, skor, CTA, glow |
| `pisang-700` | `#2D6A4F` | jawaban benar |
| `terakota-700` | `#9B2226` | jawaban salah |

- **Teks putih di atas emas dilarang** (kontras 2,1:1). Gunakan `sogan-950`.
- Ornamen batik (Kawung di modal soal, Parang saat salah/cooldown) berupa SVG di kode, opacity 5–8 %.
- Dunia 3D: golden hour `#FFE4B5`, fog krem `#F3E5AB`, kayu jati/terakota/batu candi dengan lis emas.

## 6. Aturan Gameplay (sumber: `docs/02-gdd.md`)

- Gate dibuka **berurutan**; finis hanya setelah semua gate benar.
- Benar → gapura terbuka, speed boost +30 % selama 4 detik, checkpoint tersimpan.
- Salah → terpental ±3 m, cooldown `5 + 2 × (percobaan − 1)` detik (maks. 11).
- Poin = `points × (1 − 0,5 × min(waktu/batas, 1)) × faktor_percobaan(1 / 0,5 / 0,25)` + bonus streak `min(streak, 5) × 100` (hanya percobaan pertama). Bonus finis 500/300/200/100.
- **Rumus di klien (LocalBackend) harus identik dengan `submit_answer` di SQL.**

## 7. Database

- Ubah skema **hanya** dengan file migrasi baru `supabase/migrations/NNNN_*.sql`. Jangan mengedit migrasi yang sudah diterapkan ke proyek Supabase.
- Setiap RPC baru: `security definer`, `set search_path = ''`, nama tabel ditulis lengkap `public.x`, `grant execute` eksplisit, error berupa kode string (`'ROOM_NOT_FOUND'`, dst.).
- Setelah mengubah SQL, uji di Postgres lokal (lihat skenario di `docs/03` §7).

## 8. Alur Kerja

- Branch kerja: lihat instruksi sesi. Jangan push ke `main` tanpa izin pemilik.
- Sebelum commit: `npm run lint` dan `npm run build` harus lolos.
- Perubahan yang menyentuh aturan di §2–§7 → perbarui juga dokumen di `docs/` pada commit yang sama.
- Jangan commit `.env*` atau kunci rahasia. Hanya `NEXT_PUBLIC_SUPABASE_URL` dan publishable/anon key yang boleh ada di klien.
- Pemilik proyek harus bisa **menjelaskan setiap baris kode** saat code review juri, jadi utamakan kode yang sederhana dan diberi komentar daripada yang pintar tapi gelap.

## 9. Dokumen Rujukan

| Dokumen | Isi |
|---|---|
| `docs/00-kesesuaian-padeco.md` | aturan lomba, checklist berkas, kebijakan gratis |
| `docs/01-arsitektur-sistem.md` | arsitektur, folder, store, keamanan |
| `docs/02-gdd.md` | game design, skor, alur layar, visual & audio |
| `docs/03-skema-database.md` | tabel, RLS, kontrak RPC, anggaran kuota |
| `docs/04-optimasi-performa.md` | anggaran performa mobile |
| `docs/05-roadmap.md` | sprint harian 18–23 Des & prioritas P0/P1/P2 |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
