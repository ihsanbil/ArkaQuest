# AGENTS.md — Panduan untuk Agen AI & Kontributor ArkaQuest

Baca file ini **sebelum** mengubah apa pun. File ini merangkum keputusan yang sudah diambil; detailnya ada di `docs/`. Jika sebuah permintaan bertentangan dengan aturan di bawah, **berhenti dan tanyakan ke pemilik proyek**. Jangan mengubah keputusan diam-diam.

## 1. Konteks Proyek

- **ArkaQuest** (package `project-arsa`): kuis kelas yang dimainkan sebagai petualangan 3D. **Guru** menulis kuis, membuka kelas dengan PIN, dan memantau poin seluruh siswa secara live di layar proyektor (monitor). **Siswa** bergabung dengan PIN tanpa akun dan menjawab soal sebagai tantangan di dunia terbuka **Pulau Arka** (prasasti, monster liar, skill, serangan antar teman, Penjaga Candi). **Lembah Pahlawan** tetap ada sebagai petualangan klasik. Ada juga **Mode Latihan** tanpa server.
- Dibuat untuk **PADECO 2026, Cabang Vibe Coding**. Tema: *"Generasi Berkarakter, Wujudkan Semangat Lewat Karya Digital"* (studi kasus Pahlawan) + tema proyek **Produktivitas** (efisiensi kerja guru: kuis sekali tulis, penilaian & rekap otomatis, monitor live).
- **Tenggat pengumpulan: 23 Des 2026, 23.59 WIB.** Code freeze 23 Des 18.00 WIB. Setelah itu **jangan push fitur ke branch yang dinilai**.
- Bahasa UI, komentar kode, dan dokumen: **Bahasa Indonesia**. Nama variabel/fungsi boleh Inggris atau Indonesia, konsisten per modul.

## 2. Aturan yang Tidak Boleh Dilanggar

1. **100 % gratis, tanpa fitur AI di produk.** Jangan menambah layanan berbayar, API AI (OpenAI, Gemini, Claude, dll.), atau dependensi yang butuh kartu kredit. Layanan yang dipakai: Vercel Hobby, Supabase Free, GitHub Actions.
2. **Anti "AI slop".** Tanpa emoji di UI maupun dokumen; pakai ikon SVG dari `components/ui/Icon.tsx`. Teks harus spesifik dan bermakna, bukan kalimat pengisi generik.
3. **Kunci jawaban tidak pernah dikirim ke browser siswa di kelas live.** Siswa mendapat soal hanya dari RPC `get_question` (tanpa `correct_index`, urutan pilihan diacak per siswa). Jawaban benar baru ditunjukkan setelah benar atau 2 kali salah. Di Mode Latihan (`PenilaiLatihan`) kunci memang ada di klien; itu diterima karena tanpa skor resmi.
4. **Poin hanya diubah oleh server.** Semua perubahan permainan kelas lewat RPC `SECURITY DEFINER` di `supabase/migrations/`. Jangan menambah policy `INSERT/UPDATE` untuk klien dan jangan menghitung poin resmi di klien.
5. **Siswa tidak memakai Supabase Auth.** Login anonim Supabase dibatasi 30/jam per IP (satu kelas = satu IP). Siswa memakai *player token* dari `join_room`, disimpan di `localStorage` (`arka:kelas`); DB hanya menyimpan hash SHA-256. Guru memakai email + kata sandi.
6. **Hemat kuota Realtime: tidak dipakai sama sekali.** Status kelas, poin, peringkat, posisi teman, serangan monster, dan monitor guru lewat **polling HTTP** (`poll_room` / `room_monitor`, ±3 detik). Jangan memakai Presence, Broadcast, atau Postgres Changes tanpa persetujuan.
7. **Orisinalitas.** Semua kode ditulis selama 17–23 Des 2026; jangan menyalin kode proyek lain. Aset pihak ketiga hanya yang berlisensi bebas (CC0) **dan** wajib dicatat di `README.md` + `public/models/characters/CREDITS.md`.
8. **Desktop dulu, HP tetap jalan.** Target utama laptop sekolah; HP harus tetap bisa dimainkan (joystick virtual, tier kualitas `low`).

## 3. Arsitektur Singkat

```
src/app/                 page.tsx (menu: gabung PIN + Mode Latihan) · petualangan/ (dunia 3D)
                         guru/ (Ruang Guru) · guru/kelas?id= (monitor) · guru/latihan (paket latihan lokal)
src/components/Adventure.tsx   memuat dunia, polling status kelas, keyboard global
src/components/canvas/   GameScene, Player, Character, Terrain, Environment, Interactives,
                         PulauProps (prasasti, kota, benteng), Monsters (Buto liar & kiriman), Teman
src/components/ui/       HUD, Panels (soal/dialog), Overlays (mulai, jeda, hasil), MainMenu, Icon, BatikPattern, Kilatan,
                         Skill (energi kawung, skill, hati, duel, tangkis, target), PetaMini, PetaPulau
src/components/guru/     RuangGuru (login, kuis, buka kelas), MonitorKelas, LatihanGuru
src/store/useGameStore   Zustand: fase, dunia, soal, progres tantangan, kuis aktif, info kelas
src/lib/penilai.ts       Penilai: PenilaiLatihan (lokal) | PenilaiKelas (RPC) — store tidak tahu bedanya
src/lib/paket.ts         format teks kuis, paket bawaan, pemetaan soal → tantangan (IDX)
src/lib/kelas.ts · guru.ts · supabase.ts   akses Supabase (siswa / guru / klien + pesan galat)
src/lib/world/worlds.ts  definisi dunia (data, bukan file model): ALUN_ALUN, LEMBAH, PULAU, prasasti, monster
src/lib/posisi.ts        posisi pemain per frame untuk peta mini & polling (tanpa three.js)
src/lib/audio.ts         bunyi gamelan disintesis Web Audio (tanpa file audio)
supabase/migrations/     skema + RLS + RPC (sumber kebenaran aturan main)
public/models/characters KayKit CC0, dioptimasi
```

- Komponen 3D **tidak boleh** memanggil Supabase. Semua akses jaringan lewat `Penilai` / `lib/kelas.ts` dari store atau `Adventure.tsx`.
- Menukar `PenilaiLatihan` ↔ `PenilaiKelas` tidak boleh mengubah komponen di `components/canvas/`.
- Pemetaan soal ke tantangan: **Pulau Arka** = soal 0 … n−4 di prasasti mana pun (prasasti membuka *soal berikutnya*), tiga terakhir melawan Penjaga Candi (`penjagaMulai` di store). **Lembah Pahlawan** (`IDX` di `lib/paket.ts`): Gerbang Keberanian = 0, Simpang Tiga = 1, Jembatan = 2 dan 3, Gerbang Kejujuran = 4, Penjaga Candi = 5 sampai akhir. Soal dikerjakan **berurutan**; server menolak soal yang belum terbuka.

## 4. Konvensi Kode 3D (React Three Fiber)

- **Jangan `setState`/`set()` Zustand di dalam `useFrame`** untuk data per-frame. Baca input lewat `useGameStore.getState()` dan simpan posisi di `ref`.
- Jangan membuat objek baru per frame. Gunakan ulang `Vector3`/`Quaternion` yang dideklarasikan di level modul.
- Pemain: Rapier `KinematicCharacterController`. Collider: primitif (`cuboid`), **bukan** trimesh. Interaksi, portal, jalur, pijakan, dan kill zone: **cek posisi** di `useFrame` Player (bukan sensor Rapier).
- Karakter: muat dengan `useGLTF` (meshopt aktif), `SkeletonUtils.clone` per instance, klip dari `animations.glb`. Klip yang tersedia: `Unarmed_Idle, Running_A, Walking_A, Jump_Start, Jump_Idle, Jump_Land, Hit_A, Cheer, Death_A, Interact, Sit_Floor_Idle`. Klip lain **tidak ada**; untuk menambahnya, jalankan ulang `tools/optimize-characters.mjs`.
- Bayangan real-time hanya di tier `high`. Tanpa post-processing di tier `low`/`mid`.
- Halaman `/` tidak boleh mengimpor three.js. Canvas dan halaman guru dimuat dengan `dynamic(..., { ssr: false })`.
- Aturan React Compiler (ESLint): jangan `setState` sinkron di dalam effect; pakai `useSyncExternalStore` atau callback asinkron.

## 5. Desain Visual: Diorama Tanah Liat (jangan diganti tanpa persetujuan)

Dipilih peserta pada 19 Des 2026 menggantikan gaya batik sogan + emas. Game tetap 3D:
Pulau Arka terlihat seperti mainan gerabah di atas meja. Nama token lama tetap dipakai
supaya komponen tidak perlu diganti; nilainya sekarang warna tanah liat.

| Token Tailwind | Hex | Pemakaian |
|---|---|---|
| `sogan-950` / `sogan-900` | `#3F2716` / `#553522` | panel gelap, **teks di atas kuning** |
| `kayu-700` / `kayu-600` | `#8A3F20` / `#B8875A` | bayangan alas panel, tombol sekunder |
| `mori-50` / `mori-100` | `#FFF7EC` / `#EED9BB` | latar panel soal (krem gerabah) |
| `arka-500` / `arka-400` | `#E8A83A` / `#F0BB5C` | aksen kuning kunyit, poin, CTA |
| `pisang-700` | `#4F6B2A` | jawaban benar (lumut) |
| `terakota-700` | `#A8402A` | jawaban salah |
| `lempung` / `langit` | `#C2643C` / `#CFE3E8` | alas pulau, langit pastel |

- **Teks putih di atas kuning dilarang.** Gunakan `sogan-950`.
- Huruf: Fredoka (judul) dan Nunito (isi), keduanya bulat.
- Panel: sudut bulat besar dan "alas" bayangan padat di bawah (`.panel-mori`, `.panel-sogan`); tombol utama tertekan saat diklik.
- Dunia 3D: `bahanTanahLiat()` (`src/components/canvas/tanahLiat.ts`) untuk tanah, pohon, monster, dan properti: doff, berbutir halus, sisi atas lebih terang. Cahaya studio lembut, kabut krem, kamera miring dari atas (pitch 0,6, FOV 50), tepi layar kabur (`.miniatur`) kecuali kualitas rendah.
- Ornamen batik (Kawung, Parang) tetap boleh sebagai SVG di kode, opacity 4–8 %.
- Rasa main lewat bus `src/lib/efek.ts`: partikel, angka melayang, guncangan, kilatan. Semua mati bila `prefers-reduced-motion`.

## 6. Aturan Permainan (sumber: `docs/02-gdd.md`)

- Kuis: **8–12 soal, tepat 3 pilihan** per soal.
- Kelas live: semua siswa berangkat bersama saat guru menekan Mulai (hitung mundur 5 detik). Kelas berakhir saat semua finis, waktu habis, atau guru menekan Akhiri.
- Poin soal (server, `submit_answer`): `100 × faktor_percobaan (1 / 0,5 / 0,25)` + bonus beruntun `min(streak_sebelumnya, 5) × 20` (hanya percobaan pertama). Salah: 0 poin, streak kembali 0, jeda 2 detik sebelum boleh menjawab lagi. Jawaban benar ditunjukkan setelah 2 kali salah.
- Bonus finis (`reach_finish`): 300 / 200 / 100 untuk tiga pertama, lalu 50.
- Mode Latihan memakai XP (30 / 15 / 5 per soal), bukan poin kelas, dan menyimpan laporan belajar di perangkat.
- **Konstanta jeda salah di klien (`JEDA_SALAH_MS`) harus sama dengan `cooldown_until` di SQL.**
- Pulau Arka (migrasi 0003, detail `docs/02-gdd.md` §4.3): energi 0–5 (+1 benar, +1 menang duel, sekali per 15 detik); Obor 1 / Tameng 1 / Semangat 2 (poin ×2) / Kirim Monster 2. Serangan hanya ke teman berpoin lebih tinggi; tangkis 12 detik di server (10 detik di layar); gagal → 40 poin pindah. Guru bisa mematikan serangan. Monster liar tidak pernah mengubah poin kelas. Biaya skill di klien (`BIAYA` di `lib/penilai.ts`) harus sama dengan SQL.

## 7. Database

- Ubah skema **hanya** dengan file migrasi baru `supabase/migrations/NNNN_*.sql`. `0001_init.sql` **sudah diterapkan** ke proyek Supabase: jangan diedit lagi.
- Setiap RPC baru: `security definer`, `set search_path = ''`, nama tabel ditulis lengkap `public.x`, `grant execute` eksplisit, error berupa kode string (`'ROOM_NOT_FOUND'`, dst.) yang diterjemahkan di `pesanGalat()` (`lib/supabase.ts`).
- Setelah mengubah SQL, uji di Postgres lokal (skenario di `docs/03` §7).

## 8. Alur Kerja

- Branch kerja: lihat instruksi sesi. Jangan push ke `main` tanpa izin pemilik.
- Sebelum commit: `npm run lint` dan `npm run build` harus lolos.
- Perubahan yang menyentuh aturan di §2–§7 → perbarui juga dokumen di `docs/` pada commit yang sama.
- Jangan commit `.env.local` atau kunci rahasia. Hanya `NEXT_PUBLIC_SUPABASE_URL` dan publishable/anon key yang boleh ada di klien. `.env.example` boleh di-commit (hanya placeholder).
- Pemilik proyek harus bisa **menjelaskan setiap baris kode** saat code review juri, jadi utamakan kode yang sederhana dan diberi komentar daripada yang pintar tapi gelap.

## 9. Dokumen Rujukan

| Dokumen | Isi |
|---|---|
| `docs/00-kesesuaian-padeco.md` | aturan lomba, checklist berkas, kebijakan gratis, tema |
| `docs/01-arsitektur-sistem.md` | arsitektur, folder, store, keamanan |
| `docs/02-gdd.md` | dunia, tantangan, poin, alur layar guru & siswa |
| `docs/03-skema-database.md` | tabel, RLS, kontrak RPC, anggaran kuota |
| `docs/04-optimasi-performa.md` | anggaran performa |
| `docs/05-roadmap.md` | sprint harian 18–23 Des & prioritas |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
