# ArkaQuest

> *Arka* (Sanskerta/Kawi: matahari, cahaya pencerahan) + *Quest* (petualangan).

**ArkaQuest** adalah kuis kelas yang dimainkan sebagai petualangan 3D di browser. Guru menulis kuis sekali, membuka kelas dengan PIN, lalu memantau poin seluruh siswa secara langsung di layar proyektor. Siswa bergabung dari laptop atau HP tanpa akun dan menjelajah **Pulau Arka** bersama teman sekelas: menyalakan prasasti soal di Hutan Gerilya, Kota 1945, dan Pesisir Benteng, melawan monster yang mengulang soal lama, memakai skill, saling mengirim monster, lalu mengalahkan Penjaga Candi di puncak utara. Penilaian, peringkat, dan rekap berjalan otomatis.

Dibuat untuk **PADECO 2026, Cabang Vibe Coding**. Tema kegiatan *"Generasi Berkarakter, Wujudkan Semangat Lewat Karya Digital"* (studi kasus Pahlawan), tema proyek **Produktivitas**.

| | |
|---|---|
| **Nama Tim** | Peserta individu |
| **Anggota** | IHSAN BILHAQ |
| **Demo langsung** | https://arka-quest.vercel.app |
| **Video demo** | _(link video 3–5 menit)_ |

---

## Alur Program

### Guru (`/guru`)
1. **Masuk / daftar** dengan email + kata sandi.
2. **Tulis kuis** di editor teks sederhana (8–12 soal, masing-masing 3 pilihan; tanda `*` menandai jawaban benar). Pratinjau dan pemeriksaan format berjalan saat mengetik. Bisa mulai dari contoh *Pahlawan Nasional*.
3. **Buka kelas** (durasi 10/15/20/30 menit) → layar monitor menampilkan **PIN 6 digit** besar dan daftar siswa yang masuk. Guru bisa mengunci kelas, mengeluarkan siswa, dan menyalakan/mematikan **serangan antar teman**.
4. Tekan **Mulai** → semua siswa berangkat bersama setelah hitung mundur 5 detik.
5. Selama kelas berjalan, monitor (diperbarui tiap 3 detik) menampilkan:
   - **Papan peringkat poin**: urutan, poin, benar beruntun, status terputus.
   - **Progres per siswa**: jumlah soal selesai, prasasti/Penjaga yang sedang dikerjakan, jumlah salah, energi skill.
   - **Peta kelas**: titik setiap siswa di Pulau Arka, bergerak live.
   - **Kabar serangan**: siapa mengirim monster ke siapa dan hasilnya (kena, ditangkis, ditahan tameng).
   - **Statistik per soal**: persentase benar pada percobaan pertama dan sebaran pilihan jawaban, jadi guru langsung tahu materi mana yang perlu dibahas ulang.
6. Kelas selesai saat semua siswa finis, waktu habis, atau guru menekan **Akhiri** → **podium** + **Unduh CSV** (rekap per siswa dan per soal, siap dibuka di Excel/Sheets).

### Siswa (`/`)
1. Isi nama, pilih karakter, masukkan **PIN** → **Gabung**. Tanpa daftar akun.
2. Menunggu di **Alun-Alun** (sudah bisa berlari, melompat, dan berbicara dengan Ki Arka).
3. Saat guru menekan Mulai, semua siswa masuk ke **Pulau Arka** (peta besar, bebas dijelajah, dengan peta mini):
   | Bagian | Cara bermain |
   |---|---|
   | **Prasasti** (Hutan Gerilya, Kota 1945, Pesisir Benteng) | Dekati prasasti mana pun, tekan E, jawab *soal berikutnya*. Prasasti yang benar menyala hijau. Rute bebas. |
   | **Monster liar (Buto)** | Mengejar pemain di hutan dan pesisir. Tertangkap → duel: jawab ulang soal yang sudah pernah benar. Menang: XP, koin, energi. Kalah: hati berkurang. Poin kelas tidak berubah. |
   | **Energi & skill** | Energi (bunga kawung, maks. 5) bertambah dari jawaban benar dan menang duel. **Obor** (Q) mencoret satu jawaban salah, **Tameng** (1) menahan monster kiriman teman, **Semangat** (2) membuat jawaban benar berikutnya ×2 poin, **Kirim Monster** (3) menyerang teman. |
   | **Kirim Monster** | Hanya ke teman yang poinnya lebih tinggi. Teman yang diserang punya 10 detik untuk menjawab soal lama; gagal → 40 poinnya pindah ke penyerang. |
   | **Puncak Candi** | Gerbang terbuka setelah semua soal prasasti benar. Tiga soal terakhir menjadi pertarungan melawan **Penjaga Candi**. |
4. Poin dan peringkat tampil di layar siswa; papan lengkapnya ada di layar guru. Setelah Penjaga kalah, siswa melihat poin akhir, bonus finis, dan 5 besar.

### Mode Latihan (tanpa server)
Tombol **Mode Latihan** di halaman utama memainkan Pulau Arka (dengan monster, Obor, dan Semangat) serta **Lembah Pahlawan** (petualangan klasik: gerbang, Simpang Tiga, jembatan, Penjaga) sepenuhnya di browser, memakai kuis contoh atau **paket latihan** buatan guru di `/guru/latihan` (dibagikan lewat tautan, tanpa akun). Hasilnya tersimpan sebagai laporan belajar di perangkat. Mode ini tetap bisa dicoba juri walau server sedang tidak tersedia.

### Alur data singkat

```
Siswa ──RPC──► Supabase Postgres (fungsi SECURITY DEFINER)
   │             ├─ join_room      : PIN + nama → token pemain (DB hanya menyimpan hash-nya)
   │             ├─ get_question   : soal ke-n TANPA kunci, urutan pilihan diacak per siswa
   │             ├─ submit_answer  : nilai jawaban, hitung poin (+ energi, Semangat ×2) di server
   │             ├─ use_skill      : Obor / Tameng / Semangat (energi dicek server)
   │             ├─ duel_monster   : duel soal lama, energi +1
   │             ├─ send_monster / defend_attack : serangan antar siswa, poin pindah di server
   │             └─ reach_finish   : cek semua soal selesai, beri urutan finis + bonus
   └─polling 3 dtk─► poll_room      : status kelas, poin, peringkat, posisi teman, monster yang mengincar

Guru ──RPC──► create_room / start_room / end_room / kick_player / set_room_attacks
   └─polling 3 dtk─► room_monitor   : peringkat, progres, peta kelas, kabar serangan, statistik per soal
```

Kunci jawaban tidak pernah dikirim ke browser siswa dan poin hanya bisa diubah oleh server. Detail di [`docs/`](docs/).

---

## Cara Menjalankan Aplikasi

### Prasyarat
- Node.js 20+ dan npm
- Akun **Supabase** (paket Free) — hanya untuk kelas live; Mode Latihan berjalan tanpa server

### 1. Jalankan lokal
```bash
git clone <url-repo> arkaquest
cd arkaquest
npm install
npm run dev
# buka http://localhost:3000 → "Mode Latihan"
```

### 2. Aktifkan kelas live (Supabase)
1. Buat proyek baru di Supabase (Free).
2. **SQL Editor** → jalankan berurutan isi `supabase/migrations/0001_init.sql`, `0002_game_mode.sql`, lalu `0003_pulau_skill.sql`.
3. **Authentication → Sign In / Providers → Email**: biarkan aktif, **matikan "Confirm email"** (agar pendaftaran guru tidak mengirim email).
4. Salin `.env.example` menjadi `.env.local` lalu isi dari **Project Settings → API**:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable key>
   ```
5. `npm run dev` → buka `/guru`, daftar, buat kuis, buka kelas. Siswa membuka `/` di perangkat lain dan memasukkan PIN.

### 3. Deploy (gratis)
1. Import repo ke **Vercel** (Hobby), isi dua environment variable di atas → Deploy.
2. Di GitHub → *Settings → Secrets and variables → Actions*, tambahkan `SUPABASE_URL` dan `SUPABASE_ANON_KEY` agar workflow **keepalive** mencegah proyek Supabase dijeda karena tidak aktif.

### Kontrol
| Aksi | Laptop | HP / Tablet |
|---|---|---|
| Bergerak | WASD / panah | Joystick virtual (kiri) |
| Lompat | Spasi | Tombol lompat |
| Bicara / baca prasasti | E | Tombol aksi |
| Menjawab | Klik atau tombol 1–3 | Ketuk pilihan |
| Skill di Pulau Arka | Q Obor · 1 Tameng · 2 Semangat · 3 Kirim Monster | Tombol ikon di sisi kanan |
| Peta mini | pojok kanan atas | pojok kanan atas |
| Lanjut | Enter / E | Ketuk "Lanjut" |
| Jeda | Esc | Tombol jeda |

---

## Teknologi (100 % gratis, tanpa fitur AI)

Next.js (App Router) · TypeScript · React Three Fiber + drei · Rapier (fisika) · Zustand · Tailwind CSS · Supabase Free (Postgres + RLS, RPC, Auth guru) · Vercel Hobby · GitHub Actions.

Dunia 3D, gapura, ornamen batik, ikon, dan bunyi gamelan **dibuat langsung di kode** (geometri prosedural, SVG, Web Audio API). Satu-satunya aset pihak ketiga adalah karakter 3D di bawah. Produk tidak memakai layanan AI atau API berbayar apa pun.

### Kredit Aset
| Aset | Pembuat | Lisensi |
|---|---|---|
| KayKit — Adventurers Character Pack 1.0 (karakter 3D ber-rig + animasi) | Kay Lousberg (kaylousberg.com) | CC0 1.0 |

Dioptimasi oleh tim (`tools/optimize-characters.mjs`): senjata/topi dibuang, 11 dari 76 animasi dipakai, animasi dipisah ke satu file bersama, dan semuanya dikompres meshopt (±18 MB → ±900 KB). Detail: [`public/models/characters/CREDITS.md`](public/models/characters/CREDITS.md).

## Dokumentasi Desain

| # | Dokumen | Isi |
|---|---|---|
| 00 | [Kesesuaian PADECO 2026](docs/00-kesesuaian-padeco.md) | Checklist berkas, pemetaan kriteria juri, kebijakan gratis, tema |
| 01 | [Arsitektur Sistem](docs/01-arsitektur-sistem.md) | Diagram, struktur folder, store, keamanan |
| 02 | [Game Design Document](docs/02-gdd.md) | Dunia, tantangan, rumus poin, alur layar guru & siswa |
| 03 | [Skema Database & Jaringan](docs/03-skema-database.md) | Tabel, RLS, kontrak RPC, anggaran kuota Supabase Free |
| 04 | [Optimasi Performa](docs/04-optimasi-performa.md) | Anggaran FPS, rendering, fisika, jaringan |
| 05 | [Roadmap Sprint](docs/05-roadmap.md) | Rencana 18–23 Des, naskah video demo |

## Palet Batik Sogan & Arka Gold

| Peran | Warna |
|---|---|
| Coklat Tua Sogan | `#2C1A11` `#3B2314` |
| Coklat Tanah / Kayu | `#6B4423` `#8B5A2B` |
| Krem Gading / Mori | `#F5EFE6` `#EAE0D5` |
| Emas Arka | `#D4AF37` `#E09F3E` |
| Benar (Hijau Daun Pisang) | `#2D6A4F` |
| Salah (Merah Terakota) | `#9B2226` |
