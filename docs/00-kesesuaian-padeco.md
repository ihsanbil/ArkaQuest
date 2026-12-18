# 00 — Kesesuaian dengan Ketentuan PADECO 2026 (Cabang Vibe Coding)

Sumber: *Petunjuk Teknis PADECO 2026* dan *Notulen Technical Meeting 16 Desember 2026*.

## 1. Tenggat & Jadwal

| Tahap | Tanggal | Dampak ke proyek |
|---|---|---|
| Masa pengerjaan | 17–23 Des 2026 | Seluruh kode ditulis baru di periode ini. Commit pertama repo: 18 Des 2026. |
| **Batas pengumpulan** | **23 Des 2026, 23.59 WIB** | Target *code freeze* 23 Des pukul 18.00 WIB, menyisakan waktu untuk video & formulir. |
| Penilaian tahap 1 (daring) | 24–25 Des | Link deployment **harus hidup** dan bisa dicoba juri tanpa akun. |
| Pengumuman Top 5 | 26 Des | — |
| Final luring (demo + code review) | 30 Des | Proyek Supabase gratis dijeda setelah ±7 hari aktivitas rendah → dipasang *keepalive* (§4). |

## 2. Checklist Berkas Wajib

- [ ] **Repository GitHub publik** (atau ZIP) — ubah visibilitas repo ke *Public* sebelum dikumpulkan.
- [ ] **Link deployment** yang bisa langsung dijalankan (Vercel).
- [ ] **README.md** memuat: **Nama Tim**, **Nama Anggota**, **Penjelasan Alur Program**, **Cara Menjalankan Aplikasi**.
- [ ] **Video demo 3–5 menit** (rekam layar gratis: OBS Studio).

## 3. Pemetaan Kriteria Penilaian

| Kriteria juri | Bukti di ArkaQuest |
|---|---|
| Kompleksitas & fungsionalitas sistem | Game 3D + fisika, multiplayer per room, dashboard guru, skor tervalidasi server, laporan per soal. |
| Arsitektur kode | Lapisan `GameBackend` (lokal ↔ Supabase), store Zustand terpisah dari render loop, logika skor di RPC Postgres + RLS, migrasi teruji. |
| Inovasi fitur | Kuis sebagai *obby* 3D; gerbang soal per-pemain; anti-curang server-side; berjalan penuh di paket gratis. |
| UI/UX | Estetika Batik Sogan & Arka Gold, kontras WCAG AAA di modal soal, kontrol sentuh + keyboard. |
| Kesesuaian tema | Lihat §5. |
| Mempertanggungjawabkan source code | Kode bebas "sihir": setiap modul punya satu tanggung jawab, komentar berbahasa Indonesia, dokumen `docs/` menjelaskan *mengapa* setiap keputusan diambil. |

**Persiapan code review:** pastikan Anda (dan anggota tim) bisa menjelaskan sendiri, tanpa membuka AI:
1. Mengapa kunci jawaban tidak pernah sampai ke browser (`open_gate` vs tabel `questions` + RLS).
2. Bagaimana skor dihitung dan mengapa di server (`submit_answer`, rumus di GDD §6).
3. Mengapa pemain tidak memakai Supabase Auth (batas 30 login anonim/jam/IP).
4. Mengapa posisi pemain tidak memakai realtime per pemain (batas 100 pesan/detik).
5. Bagaimana `useFrame` membaca input tanpa re-render React.
6. Bagaimana character controller Rapier bekerja (pemicu gate berbasis posisi, checkpoint, respawn).

## 4. Kebijakan 100 % Gratis & Tanpa Fitur AI

Produk **tidak memiliki fitur AI** dan tidak memanggil API berbayar apa pun. AI hanya dipakai sebagai alat bantu pengembangan, sesuai izin juknis cabang Vibe Coding.

| Kebutuhan | Layanan | Paket | Batas yang relevan | Cara kita menyesuaikan |
|---|---|---|---|---|
| Hosting web | Vercel | Hobby (gratis) | Pemakaian non-komersial | Proyek lomba non-komersial. |
| Database, API, Auth guru, Realtime | Supabase | Free | **100 pesan Realtime/detik** (termasuk pesan yang diterima klien), 200 koneksi, 20 pesan Presence/detik | Skor & leaderboard lewat polling HTTP; Realtime hanya untuk posisi kosmetik pemain lain lewat relay host (lihat `03`). |
| Login pemain | — (tanpa Supabase Auth) | — | Login anonim Supabase dibatasi **30/jam per IP** (satu kelas = satu IP) | Token pemain acak dari `join_room`. |
| Login guru | Supabase Auth email + password | Free | Email bawaan sangat terbatas | Matikan *Confirm email*, jadi tidak ada email yang dikirim. |
| Proyek tidak dijeda | GitHub Actions | Gratis untuk repo publik | Supabase Free dijeda setelah ±7 hari aktivitas rendah | Workflow terjadwal memanggil RPC `ping()` tiap hari. |
| Karakter 3D | KayKit Adventurers (Kay Lousberg) | **CC0** (domain publik) | — | Ber-rig 41 tulang + animasi lari/lompat/terpental/sorak. Dioptimasi dari ±18 MB ke ±900 KB. Kredit dicantumkan di README. |
| Lintasan & gapura 3D | — | — | — | Dibangun prosedural di kode (box, silinder, extrude), 100 % orisinal. |
| Audio | Web Audio API | Bawaan browser | — | Bunyi gamelan disintesis di kode (oscillator + envelope), tanpa file audio. |
| Font | Google Fonts via `next/font` | Gratis (SIL OFL) | — | Self-hosted otomatis saat build. |
| Ornamen batik | SVG buatan sendiri | — | — | Pola Kawung/Parang digambar sebagai SVG di kode. |
| Rekam video demo | OBS Studio | Gratis | — | — |

**Mode Latihan tanpa server:** mode single-player memakai soal JSON bawaan (`LocalBackend`). Jadi link deployment **tetap bisa dimainkan juri walaupun Supabase sedang dijeda atau kuotanya habis**.

## 5. Kesesuaian Tema

**Tema kegiatan:** *"Generasi Berkarakter, Wujudkan Semangat Lewat Karya Digital"*, dengan studi kasus *Pahlawan*.
**Tema proyek (dari notulen):** Produktivitas. Platform edukasi diperbolehkan selama berfokus pada efisiensi kerja/produktivitas.

| Aspek | Wujud di ArkaQuest |
|---|---|
| **Produktivitas guru** | Membuat kuis cepat (form + impor CSV), penilaian otomatis tanpa koreksi manual, pantauan progres live, laporan per soal (akurasi, distraktor terbanyak, waktu rata-rata) dan ekspor CSV. Kuis dipakai ulang untuk banyak kelas. |
| **Produktivitas siswa** | Evaluasi formatif dengan umpan balik instan; percobaan ulang dengan poin menurun, sehingga siswa belajar dari kesalahan di sesi yang sama. |
| **Karakter & semangat pahlawan** | Level perdana **"Jalan Para Pahlawan"**; kuis demo bertema Pahlawan Nasional Indonesia; nilai *pantang menyerah* (motif Parang saat salah dan mencoba lagi) dan *kebijaksanaan* (motif Kawung di modal soal); gelar penutup "Penjaga Cahaya Arka". |

> ⚠️ Notulen menyebut ada **3 tema** yang ditetapkan juri, tetapi dokumen ini hanya mengonfirmasi "Produktivitas". Pastikan nama tema resmi yang dipilih di formulir pengumpulan sesuai dengan yang diumumkan panitia.

## 6. Aturan Orisinalitas

- Semua kode ditulis baru selama 17–23 Des 2026. Tidak memakai kode/modul dari proyek lama.
- Boilerplate umum (`create-next-app`) dan library open-source (React Three Fiber, Rapier, dll.) diperbolehkan.
- Satu-satunya aset pihak ketiga adalah karakter KayKit berlisensi **CC0**. Ini diizinkan juknis (*aset pendukung bebas lisensi*), dan sumbernya dicantumkan di README serta `public/models/characters/CREDITS.md`. Lintasan, gapura, ornamen, dan audio dibuat di kode.
- Tidak meminta bantuan pihak di luar anggota tim.
