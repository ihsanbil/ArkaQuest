# 05 — Roadmap: Sprint PADECO 2026 (18–23 Desember)

Tenggat: **23 Des 2026 pukul 23.59 WIB**. Target *code freeze*: **23 Des pukul 18.00 WIB**.
Prinsip: **setiap akhir hari harus ada versi yang ter-deploy dan bisa dimainkan.** Kalau waktu habis, yang dikumpulkan adalah versi hari sebelumnya, bukan versi setengah jadi.

Prioritas: **P0** wajib untuk dikumpulkan · **P1** sangat menambah nilai · **P2** hanya bila sempat.

## Hari 1 — Kamis 18 Des: Fondasi, petualangan, kelas live

- [x] Dokumen desain, `AGENTS.md`, scaffold Next.js + R3F + Rapier + Zustand + Tailwind.
- [x] Karakter KayKit dioptimasi (±18 MB → ±900 KB).
- [x] Arka World: Alun-Alun + Lembah Pahlawan (Gerbang Keberanian, Simpang Tiga, Jembatan Pengetahuan, Gerbang Kejujuran, Penjaga Candi), XP, koin, pencapaian, audio sintesis.
- [x] Mode Latihan + paket latihan guru tanpa akun (tautan bagikan, kode hasil).
- [x] Skema Supabase + RPC kelas live, diuji di Postgres lokal, diterapkan ke proyek Supabase Free.
- [x] Ruang Guru (akun, kuis, buka kelas) + monitor proyektor (lobi, peringkat, progres, statistik per soal, podium, CSV).
- [x] Siswa: gabung PIN, berangkat bersama, poin & peringkat di HUD, hasil kelas.
- [x] Uji browser end-to-end 1 guru + 2 siswa.

## Hari 2 — Jumat 19 Des: Pulau Arka, deploy & uji nyata

- [x] Pulau Arka: peta besar 5 wilayah, 9 prasasti bebas rute, gerbang Puncak Candi, Penjaga Candi, peta mini.
- [x] Monster liar (duel soal lama), hati, energi kawung, skill Obor/Tameng/Semangat/Kirim Monster.
- [x] Migrasi 0003 (energi, skill, duel, serangan, posisi) diuji di Postgres lokal lalu diterapkan ke Supabase.
- [x] Teman terlihat di pulau; tangkis monster; monitor guru: peta kelas, kabar serangan, sakelar serangan.

- [ ] **P0** Matikan *Confirm email* di Supabase; deploy ke Vercel dengan dua env var.
- [ ] **P0** Uji dengan 3–5 perangkat sungguhan (laptop guru + HP/laptop siswa) di jaringan yang sama.
- [ ] **P0** Isi secret keepalive GitHub Actions.
- [ ] **P1** Perbaiki temuan dari uji nyata (teks, ukuran tombol HP, pesan galat).

## Hari 3–4 — Sabtu–Minggu 20–21 Des: Polish

- [ ] **P1** Polishing visual dunia (efek gerbang terbuka, partikel benar, animasi Penjaga).
- [ ] **P1** Monitor: suara gong saat Mulai dan saat kelas selesai; mode layar penuh dirapikan.
- [ ] **P1** Uji performa di HP kelas bawah, turunkan tier bila perlu.
- [ ] **P2** Impor soal dari teks tempel spreadsheet.

## Hari 5 — Senin 22 Des: Bekukan fitur

- [ ] **P0** Hanya perbaikan bug. README final (nama tim, anggota), screenshot.
- [ ] **P0** Latihan menjelaskan kode (lihat `00` §3).

## Hari 6 — Selasa 23 Des: Pengumpulan

| Waktu (WIB) | Tugas |
|---|---|
| s.d. 12.00 | Perbaikan bug saja, tanpa fitur baru. |
| 12.00–15.00 | Cek README, link deployment dari jendela incognito & HP. |
| 15.00–18.00 | **Code freeze 18.00.** Rekam video demo 3–5 menit (OBS). |
| 18.00–21.00 | Ubah repo ke **Public**, isi formulir pengumpulan. |
| 21.00–23.59 | Cadangan waktu. Jangan push kode baru. |

**Naskah video (±4 menit):**
1. 0:00–0:30 — Masalah: guru menghabiskan waktu menyusun, mengoreksi, dan merekap kuis; siswa cepat bosan. ArkaQuest = kuis kelas sebagai petualangan di Pulau Arka.
2. 0:30–1:15 — Guru: masuk, tulis kuis (atau mulai dari contoh), buka kelas → PIN di proyektor.
3. 1:15–2:30 — Siswa bergabung dari 2–3 perangkat; guru menekan Mulai; gameplay Pulau Arka: prasasti, duel monster, Obor, kirim monster ke teman & tangkis, Penjaga Candi.
4. 2:30–3:20 — Monitor guru: peringkat berubah live, peta kelas, kabar serangan, statistik per soal menunjukkan soal yang paling sering salah; Akhiri → podium → Unduh CSV.
5. 3:20–4:00 — Arsitektur singkat: kunci jawaban & poin hanya di server, polling tanpa Realtime, 100 % gratis, Mode Latihan sebagai cadangan.

## Setelah Pengumpulan (24–30 Des)

- **Dilarang menambah fitur ke repo yang dinilai.** Perbaikan disimpan di branch terpisah dan tidak di-merge sebelum penjurian selesai.
- Pastikan keepalive berjalan (tab *Actions*) agar link tetap hidup sampai final 30 Des.

## Risiko Utama

| Risiko | Mitigasi |
|---|---|
| Waktu tidak cukup | Fitur inti sudah selesai di Hari 1; sisa waktu untuk uji nyata dan polish. |
| Wi-Fi sekolah satu IP | Siswa tidak memakai Supabase Auth (tanpa batas 30 login/jam/IP). |
| Proyek Supabase dijeda saat penjurian/final | Keepalive harian + Mode Latihan yang tidak bergantung server. |
| Pendaftaran guru tertahan email konfirmasi | Matikan *Confirm email* di dashboard (tercatat di README). |
| FPS buruk di HP murah | Tier kualitas adaptif, tanpa bayangan real-time di tier low. |
| Tidak bisa menjelaskan kode saat code review | Kode sederhana per modul, komentar Bahasa Indonesia, dokumen keputusan di `docs/`. |
