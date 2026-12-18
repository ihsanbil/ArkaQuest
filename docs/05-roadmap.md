# 05 — Roadmap: Sprint PADECO 2026 (18–23 Desember)

Tenggat: **23 Des 2026 pukul 23.59 WIB**. Target *code freeze*: **23 Des pukul 18.00 WIB**.
Prinsip: **setiap akhir hari harus ada versi yang ter-deploy dan bisa dimainkan.** Kalau waktu habis, yang dikumpulkan adalah versi hari sebelumnya, bukan versi setengah jadi.

Prioritas: **P0** wajib untuk dikumpulkan · **P1** sangat menambah nilai · **P2** hanya bila sempat.

## Hari 1 — Kamis 18 Des: Fondasi ✅ dokumen

- [x] Dokumen desain (`docs/00`–`05`), skema DB + RPC teruji.
- [ ] **P0** Scaffold Next.js + TS + Tailwind, token warna, font, `BatikPattern` (SVG Kawung/Parang).
- [ ] **P0** Zustand store, `GameBackend` + `LocalBackend`, kuis demo `src/data/kuis-demo-pahlawan.ts`.
- [ ] **P0** `GameScene` (golden hour, fog, langit gradien) + `Player` (Rapier character controller, kamera follow) + kontrol keyboard.
- [ ] **P0** Deploy pertama ke Vercel; buat proyek Supabase dan jalankan migrasi.

## Hari 2 — Jumat 19 Des: Mode Latihan bisa dimainkan

- [ ] **P0** `LevelTrack` "Jalan Para Pahlawan" (modul straight, gap, stepping, moving, gate, finish) dari definisi TS.
- [ ] **P0** `QuizGate` + `QuizModal` + konsekuensi benar (gerbang terbuka, boost) / salah (terpental, cooldown).
- [ ] **P0** Checkpoint, kill zone + respawn, HUD skor & progres, layar finis.
- [ ] **P0** `VirtualJoystick` + tombol lompat (uji di HP sungguhan).
- **Selesai bila:** link Vercel → "Mode Latihan" bisa dimainkan dari awal sampai finis di HP dan laptop **tanpa server**. *Ini jaring pengaman lomba.*

## Hari 3 — Sabtu 20 Des: Dashboard Guru

- [ ] **P0** Login guru (email + password, konfirmasi email dimatikan).
- [ ] **P0** CRUD kuis & soal; **P1** impor CSV + unduh template CSV.
- [ ] **P0** Buat room → layar proyektor (PIN besar + daftar pemain yang bergabung, polling).
- [ ] **P0** `SupabaseBackend`: `join_room` (token di `localStorage`), `get_room_state`, `open_gate`, `submit_answer`, `reach_finish`.

## Hari 4 — Minggu 21 Des: Kelas Multiplayer

- [ ] **P0** Alur join `/`: PIN → nama → avatar → lobi 3D; rejoin otomatis setelah refresh.
- [ ] **P0** Countdown dari `started_at` (disinkronkan dengan `server_now`), `LeaderboardHUD`.
- [ ] **P0** Monitor guru live (progres gate tiap pemain), mulai/akhiri/kick/kunci room.
- [ ] **P0** Podium 3D top 3 + daftar lengkap.
- **Selesai bila:** 1 laptop guru + 3–5 perangkat pemain bermain satu room sampai podium tanpa error.

## Hari 5 — Senin 22 Des: Produktivitas & Polish

- [ ] **P0** Laporan per soal (`room_report`): akurasi percobaan pertama, sebaran pilihan, waktu rata-rata; **P1** ekspor CSV.
- [ ] **P1** Karakter pemain lain via relay host (`RemotePlayers`).
- [ ] **P1** Audio gamelan sintesis (bonang benar, gong countdown/finis).
- [ ] **P1** Pilihan 5 karakter × warna kain Sogan, partikel cahaya saat benar.
- [ ] **P0** Uji performa di HP kelas bawah (target ≥ 30 FPS), perbaiki yang paling berat.
- [ ] **P0** GitHub Actions keepalive aktif (secret `SUPABASE_URL` & `SUPABASE_ANON_KEY`).

## Hari 6 — Selasa 23 Des: Pengumpulan

| Waktu (WIB) | Tugas |
|---|---|
| s.d. 12.00 | Perbaikan bug saja, tanpa fitur baru. |
| 12.00–15.00 | README final (nama tim, anggota, alur program, cara menjalankan), screenshot. |
| 15.00–18.00 | **Code freeze 18.00.** Rekam video demo 3–5 menit (OBS): Mode Latihan → guru buat kuis & room → 2–3 perangkat bermain → podium → laporan per soal. |
| 18.00–21.00 | Ubah repo ke **Public**, uji link deployment dari jendela incognito & HP, isi link pengumpulan. |
| 21.00–23.59 | Cadangan waktu. Jangan push kode baru. |

**Naskah video (±4 menit):**
1. 0:00–0:30 — Masalah: evaluasi kelas memakan waktu guru dan membosankan bagi siswa. ArkaQuest = kuis sebagai petualangan "Jalan Para Pahlawan".
2. 0:30–1:15 — Guru: login, buat/impor kuis, buat room (fokus produktivitas).
3. 1:15–2:45 — Siswa join dengan PIN di HP & laptop; gameplay: lompat, gerbang soal, benar (gerbang terbuka) / salah (terpental + cooldown).
4. 2:45–3:30 — Podium, lalu laporan per soal untuk guru.
5. 3:30–4:00 — Arsitektur singkat: skor divalidasi server, 100 % gratis, karakter CC0 yang dioptimasi ±18 MB → ±900 KB.

## Setelah Pengumpulan (24–30 Des)

- **Dilarang menambah fitur ke repo yang dinilai.** Karya harus merupakan hasil periode 17–23 Des. Kalau ingin memperbaiki sesuatu, simpan di branch terpisah dan jangan di-merge sebelum penjurian selesai.
- Pastikan keepalive berjalan (cek tab *Actions*) agar link tetap hidup sampai final 30 Des.
- Latih presentasi & code review (lihat `00-kesesuaian-padeco.md` §3): jelaskan tiap modul dengan kata-kata sendiri.

## Risiko Utama

| Risiko | Mitigasi |
|---|---|
| Waktu tidak cukup | Urutan P0 → P1 → P2; Mode Latihan selesai di Hari 2 sebagai versi aman. |
| FPS buruk di HP murah | Geometri prosedural ringan, tanpa bayangan real-time di mobile, tier adaptif. |
| Kuota Supabase gratis terlampaui | Polling HTTP untuk data penting; Realtime hanya kosmetik dengan anggaran ≤ ±60 pesan/dtk. |
| Wi-Fi satu IP untuk satu kelas | Pemain tidak memakai Supabase Auth (tanpa batas 30 login/jam/IP). |
| Proyek Supabase dijeda saat penjurian/final | Keepalive harian + Mode Latihan yang tidak bergantung server. |
| Tidak bisa menjelaskan kode saat code review | Kode sederhana per modul, komentar Bahasa Indonesia, dokumen keputusan desain di `docs/`. |
