# 05 — Roadmap Pengembangan

Prinsip: setiap fase berakhir dengan sesuatu yang **bisa dimainkan dan diuji di HP sungguhan**. Estimasi untuk 1–2 developer.

## Fase 0 — Fondasi (± 1 minggu)

- [ ] Scaffold Next.js (App Router, TS, Tailwind, ESLint/Prettier), struktur folder sesuai `01-arsitektur-sistem.md`.
- [ ] Design tokens Batik Sogan & Arka Gold di Tailwind, `next/font`, komponen `BatikPattern` (Kawung/Parang SVG).
- [ ] `GameBackend` interface + `LocalBackend` (soal dari `public/quizzes/demo.json`).
- [ ] Zustand store dasar (`phase`, `input`, `me`, `progress`).
- [ ] Deteksi tier perangkat + overlay debug (`?debug=1`).
- **Selesai bila:** halaman `/` dan `/play/demo` ter-deploy di Vercel preview; canvas kosong 60 FPS di HP uji.

## Fase 1 — MVP Single-Player "Jalan Candi Arka" (± 3 minggu)

- [ ] `GameScene`: golden hour lighting, fog krem, langit gradien.
- [ ] `Player`: character controller Rapier (lari, lompat, coyote time, jump buffer), kamera follow.
- [ ] Kontrol: WASD/Spasi (`KeyboardControls`) + `VirtualJoystick` & tombol lompat.
- [ ] `LevelTrack` dari JSON: modul `straight`, `gap`, `stepping`, `moving`, `gate`, `finish` (low-poly placeholder → aset final menyusul).
- [ ] `QuizGate` (sensor → kunci input → `QuizModal`) + konsekuensi benar (gerbang terbuka, boost) / salah (terpental, cooldown).
- [ ] Checkpoint, `KillZone` + respawn.
- [ ] HUD skor & progres gate, layar finis dengan skor & akurasi.
- [ ] Audio dasar (gamelan loop, bonang, gong).
- **Selesai bila:** seorang siswa dapat memainkan 8 soal dari awal hingga finis di HP kelas bawah ≥ 30 FPS, tanpa instruksi lisan.
- **Validasi:** playtest dengan 5–10 siswa; ukur waktu selesai, titik jatuh terbanyak, kejelasan UI soal.

## Fase 2 — Backend & Dashboard Guru (± 2 minggu)

- [ ] Proyek Supabase (staging + produksi), terapkan `0001_init.sql`, `supabase gen types`.
- [ ] Auth host (magic link/Google) + Anonymous Sign-in untuk pemain (+ Turnstile).
- [ ] `/host`: CRUD kuis & soal, impor CSV, unggah gambar soal ke Storage.
- [ ] `SupabaseBackend` (`join_room`, `open_gate`, `submit_answer`, `reach_finish`) — tukar dari `LocalBackend` tanpa mengubah komponen 3D.
- [ ] pgTAP test untuk RLS & RPC di CI (`supabase test db`).
- **Selesai bila:** guru membuat kuis → room → satu siswa bermain dengan soal dari DB dan skor tervalidasi server.

## Fase 3 — Multiplayer Real-Time (± 3 minggu)

- [ ] `src/lib/multiplayer.ts`: kanal `room:{id}`, Presence (lobi), Broadcast posisi (kuantisasi, 8 Hz, buffer interpolasi 100 ms).
- [ ] Lobi 3D: avatar semua pemain, pilih avatar & warna.
- [ ] `RemotePlayers` (tanpa fisika, LOD, emote lompat/jatuh/gate terbuka).
- [ ] Alur host: layar proyektor PIN, mulai (countdown), monitor live per gate, kick, kunci room, akhiri.
- [ ] `LeaderboardHUD` dari Postgres Changes `room_players`.
- [ ] Podium 3D (top 3) + daftar lengkap.
- [ ] Reconnect & rejoin (refresh tidak menghilangkan progres).
- [ ] Uji beban 40 bot klien; sesuaikan Hz/area of interest terhadap kuota Realtime.
- **Selesai bila:** satu kelas (30 siswa, campuran HP & laptop) bermain bersamaan di Wi-Fi sekolah tanpa desync skor; FPS tetap ≥ 30 di HP kelas bawah.

## Fase 4 — Polish & Rilis Publik v1.0 (± 2–3 minggu)

- [ ] Aset final: gapura berukir, modul kayu jati/bata terakota/batu candi, 6 avatar Nusantara, efek cahaya Arka.
- [ ] Laporan guru: akurasi per soal, distraktor terpopuler, ekspor CSV.
- [ ] Aksesibilitas: mode tanpa rintangan sulit, kurangi gerakan, ukuran teks.
- [ ] PWA (ikon, splash, cache aset → pemuatan kedua instan; tetap tanpa instalasi wajib).
- [ ] Observabilitas: Sentry (error klien), log RPC Supabase, analitik event (join, gate, finish, drop-off).
- [ ] Auto-end room via `pg_cron`, rate limit `join_room`, filter nickname.
- [ ] Halaman landing & dokumentasi guru.

## Fase 5 — Pasca-Rilis (backlog)

- Level baru (Hutan Bambu, Pelabuhan Pinisi, Puncak Bromo) + editor level visual untuk guru.
- Tipe soal: benar/salah, isian singkat, urutkan, gambar.
- Mode tim (kelas dibagi kelompok), mode tugas mandiri (asinkron dengan tenggat).
- Kosmetik yang dibuka lewat prestasi (motif batik untuk kain avatar).
- Bank soal publik & kurasi per kurikulum (Kurikulum Merdeka).
- Integrasi Google Classroom / LMS.
- Bila perlu PvP/tabrakan antar-pemain atau > 60 pemain per room: evaluasi server game dedicated.

## Risiko Utama & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| FPS buruk di HP murah | Siswa tidak bisa bermain | Anggaran aset ketat, tier adaptif, uji perangkat nyata sejak Fase 0 |
| Wi-Fi sekolah lemah / NAT ketat | Lag, putus | Realtime via WebSocket 443; skor via RPC kecil; reconnect + rejoin; posisi boleh hilang |
| Kuota Realtime Supabase | Throttle saat kelas besar | Kuantisasi, Hz adaptif, area of interest, uji beban sebelum rilis |
| Siswa lebih fokus lari daripada belajar | Nilai edukasi turun | Skor didominasi jawaban benar; percobaan ulang bernilai lebih kecil; gate wajib berurutan |
| Kecurangan (inspeksi jaringan) | Leaderboard tidak adil | Kunci jawaban tidak pernah dikirim; validasi & waktu di server |
| Konten/nama tidak pantas | Masalah di kelas | Filter nickname, kick, kunci room |
