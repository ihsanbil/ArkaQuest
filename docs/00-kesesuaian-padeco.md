# 00 — Kesesuaian dengan Ketentuan PADECO 2026 (Cabang Vibe Coding)

Sumber: *Petunjuk Teknis PADECO 2026* dan *Notulen Technical Meeting 16 Desember 2026*.

## 1. Tenggat & Jadwal

| Tahap | Tanggal | Dampak ke proyek |
|---|---|---|
| Masa pengerjaan | 17–23 Des 2026 | Seluruh kode ditulis baru di periode ini. Commit pertama repo: 18 Des 2026. |
| **Batas pengumpulan** | **23 Des 2026, 23.59 WIB** | *Code freeze* 23 Des pukul 18.00 WIB, menyisakan waktu untuk video & formulir. |
| Penilaian tahap 1 (daring) | 24–25 Des | Link deployment **harus hidup**. Juri bisa langsung mencoba Mode Latihan tanpa akun. |
| Pengumuman Top 5 | 26 Des | — |
| Final luring (demo + code review) | 30 Des | Proyek Supabase Free dijeda setelah ±7 hari tidak aktif → dipasang *keepalive* (§4). |

## 2. Checklist Berkas Wajib

- [ ] **Repository GitHub publik** (atau ZIP) — ubah visibilitas repo ke *Public* sebelum dikumpulkan.
- [ ] **Link deployment** yang bisa langsung dijalankan (Vercel).
- [ ] **README.md** memuat: **Nama Tim**, **Nama Anggota**, **Penjelasan Alur Program**, **Cara Menjalankan Aplikasi**.
- [ ] **Video demo 3–5 menit** (rekam layar gratis: OBS Studio).

## 3. Pemetaan Kriteria Penilaian

| Kriteria juri | Bukti di ArkaQuest |
|---|---|
| Kompleksitas & fungsionalitas sistem | Dunia terbuka 3D Pulau Arka (5 wilayah, peta mini) dengan fisika dan karakter ber-rig; prasasti bebas rute; monster liar yang mengulang soal lama; energi + 4 skill; serangan monster dua arah antar siswa yang dinilai server; teman terlihat di peta; kelas live multi-siswa; Ruang Guru (akun, kuis, kelas); monitor proyektor live; poin tervalidasi server; rekap CSV. |
| Arsitektur kode | Antarmuka `Penilai` (lokal ↔ server) sehingga satu store melayani dua mode; store Zustand terpisah dari render loop; aturan main di RPC Postgres + RLS; migrasi teruji di Postgres lokal. |
| Inovasi fitur | Soal dipetakan otomatis menjadi tantangan dunia (prasasti, duel monster, pertarungan Penjaga); monster liar sebagai latihan mengingat kembali (*retrieval practice*); serangan hanya ke peringkat di atas supaya yang tertinggal bisa mengejar; guru bisa mematikan serangan; urutan pilihan diacak per siswa di server; berjalan penuh di paket gratis tanpa Realtime. |
| UI/UX | Estetika Batik Sogan & Arka Gold, ikon SVG buatan sendiri, kontras tinggi di panel soal, kontrol keyboard + sentuh, monitor terbaca dari belakang kelas. |
| Kesesuaian tema | Lihat §5. |
| Mempertanggungjawabkan source code | Setiap modul punya satu tanggung jawab, komentar berbahasa Indonesia, dokumen `docs/` menjelaskan *mengapa* setiap keputusan diambil. |

**Persiapan code review:** pastikan Anda bisa menjelaskan sendiri, tanpa membuka AI:
1. Mengapa kunci jawaban tidak pernah sampai ke browser siswa (`get_question` vs tabel `questions` + RLS), dan bagaimana urutan pilihan diacak per siswa (`choice_order`).
2. Bagaimana poin dihitung dan mengapa di server (`submit_answer`, rumus di GDD §5).
3. Mengapa siswa tidak memakai Supabase Auth (batas 30 login anonim/jam/IP) dan bagaimana token pemain di-hash.
4. Mengapa memakai polling 3 detik, bukan Realtime (batas 100 pesan/detik, perhitungan di `03` §6).
5. Bagaimana satu store melayani Mode Latihan dan kelas live (`Penilai`).
6. Bagaimana `useFrame` membaca input tanpa re-render React, dan bagaimana interaksi dideteksi dengan cek posisi.
7. Mengapa energi, skill, dan serangan monster dihitung di server (`use_skill`, `send_monster`, `defend_attack`), bagaimana serangan kedaluwarsa diselesaikan lewat polling (`resolve_attacks`), dan mengapa baris `attacks` dikunci sebelum baris siswa (mencegah deadlock).
8. Mengapa posisi teman lewat polling 3 detik lalu digerakkan halus di klien (lerp), bukan Realtime.

## 4. Kebijakan 100 % Gratis & Tanpa Fitur AI

Produk **tidak memiliki fitur AI** dan tidak memanggil API berbayar apa pun. AI hanya dipakai sebagai alat bantu pengembangan, sesuai izin juknis cabang Vibe Coding.

| Kebutuhan | Layanan | Paket | Batas yang relevan | Cara kita menyesuaikan |
|---|---|---|---|---|
| Hosting web | Vercel | Hobby (gratis) | Pemakaian non-komersial | Proyek lomba non-komersial. |
| Database, API, Auth guru | Supabase | Free | 500 MB DB, Realtime 100 pesan/detik | Semua data kelas lewat RPC + polling HTTP; Realtime tidak dipakai. |
| Login siswa | — (tanpa Supabase Auth) | — | Login anonim dibatasi **30/jam per IP** (satu kelas = satu IP) | Token acak dari `join_room`; DB hanya menyimpan hash. |
| Login guru | Supabase Auth email + kata sandi | Free | Email bawaan sangat terbatas | Matikan *Confirm email*, jadi tidak ada email yang dikirim. |
| Proyek tidak dijeda | GitHub Actions | Gratis untuk repo publik | Supabase Free dijeda setelah ±7 hari tidak aktif | Workflow terjadwal memanggil RPC `ping()` tiap hari. |
| Karakter 3D | KayKit Adventurers (Kay Lousberg) | **CC0** | — | Ber-rig + animasi; dioptimasi dari ±18 MB ke ±900 KB. Kredit di README. |
| Dunia & gapura 3D | — | — | — | Geometri prosedural di kode, 100 % orisinal. |
| Audio | Web Audio API | Bawaan browser | — | Bunyi gamelan disintesis di kode, tanpa file audio. |
| Font | Google Fonts via `next/font` | Gratis (SIL OFL) | — | Self-hosted otomatis saat build. |
| Ornamen & ikon | SVG buatan sendiri | — | — | Pola Kawung/Parang dan ikon digambar sebagai SVG di kode. |
| Rekam video demo | OBS Studio | Gratis | — | — |

**Mode Latihan tanpa server:** petualangan yang sama berjalan penuh di browser dengan kuis contoh atau paket latihan guru. Link deployment **tetap bisa dimainkan juri walau Supabase sedang dijeda**.

## 5. Kesesuaian Tema

**Tema kegiatan:** *"Generasi Berkarakter, Wujudkan Semangat Lewat Karya Digital"*, studi kasus *Pahlawan*.
**Tema proyek (notulen):** Produktivitas. Notulen menegaskan proyek di luar tema yang ditetapkan tidak diperbolehkan, dan platform edukasi diperbolehkan **selama berfokus pada efisiensi kerja/produktivitas**.

ArkaQuest diposisikan sebagai **alat kerja guru**:

| Pekerjaan guru | Tanpa ArkaQuest | Dengan ArkaQuest |
|---|---|---|
| Menyusun kuis | Mengetik ulang soal untuk tiap kelas | Tulis sekali dalam format teks, simpan, pakai untuk banyak kelas |
| Mengoreksi | Koreksi manual per lembar jawaban | Penilaian otomatis di server saat siswa menjawab |
| Mengetahui materi yang belum dipahami | Menghitung sendiri setelah koreksi | Statistik per soal tampil live: persentase benar pertama + pilihan yang paling sering dipilih |
| Memantau kelas | Berkeliling melihat layar siswa | Satu layar monitor: peringkat, progres, siswa terputus |
| Merekap nilai | Menyalin ke spreadsheet | Satu klik **Unduh CSV** |

**Karakter & semangat pahlawan:** **Pulau Arka** dengan wilayah Hutan Gerilya (perang gerilya), Kota 1945 (bendera merah putih, kabar Proklamasi), Pesisir Benteng (meriam pertahanan), dan Puncak Candi; **Lembah Pahlawan** dengan Gerbang Keberanian dan Gerbang Kejujuran (nilai karakter), kuis contoh *Pahlawan Nasional*, tokoh Ki Arka dan Nyi Sekar yang menuturkan kisah perjuangan, serta mekanik "coba lagi" setelah salah sebagai wujud sikap pantang menyerah.

> Catatan: notulen menyebut ada 3 tema yang ditetapkan. Pastikan nama tema yang dipilih di formulir pengumpulan adalah **Produktivitas** sesuai pengumuman panitia.

## 6. Aturan Orisinalitas

- Semua kode ditulis baru selama 17–23 Des 2026. Tidak memakai kode/modul dari proyek lama.
- Boilerplate umum (`create-next-app`) dan library open-source (React Three Fiber, Rapier, dll.) diperbolehkan.
- Satu-satunya aset pihak ketiga adalah karakter KayKit berlisensi **CC0**, dicantumkan di README serta `public/models/characters/CREDITS.md`. Dunia, gapura, ornamen, ikon, dan audio dibuat di kode.
- Tidak meminta bantuan pihak di luar anggota tim.
