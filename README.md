# ArkaQuest

> *Arka* (Sanskerta/Kawi: matahari, cahaya pencerahan) + *Quest* (petualangan).

**ArkaQuest** adalah kuis kelas yang dimainkan sebagai petualangan 3D di browser. Guru menulis kuis sekali, membuka kelas dengan PIN, lalu memantau poin seluruh siswa secara langsung di layar proyektor. Siswa bergabung dari laptop atau HP tanpa akun dan menjawab soal di dalam dunia *Lembah Pahlawan*: membaca prasasti gerbang, memilih jalur di Simpang Tiga, menapaki Jembatan Pengetahuan, hingga mengalahkan Penjaga Candi. Penilaian, peringkat, dan rekap berjalan otomatis.

Dibuat untuk **PADECO 2026, Cabang Vibe Coding**. Tema kegiatan *"Generasi Berkarakter, Wujudkan Semangat Lewat Karya Digital"* (studi kasus Pahlawan), tema proyek **Produktivitas**.

| | |
|---|---|
| **Nama Tim** | _(isi nama tim)_ |
| **Anggota** | 1. _(nama anggota 1)_ <br> 2. _(nama anggota 2, jika ada)_ |
| **Demo langsung** | _(link Vercel)_ |
| **Video demo** | _(link video 3–5 menit)_ |

---

## Alur Program

### Guru (`/guru`)
1. **Masuk / daftar** dengan email + kata sandi.
2. **Tulis kuis** di editor teks sederhana (8–12 soal, masing-masing 3 pilihan; tanda `*` menandai jawaban benar). Pratinjau dan pemeriksaan format berjalan saat mengetik. Bisa mulai dari contoh *Pahlawan Nasional*.
3. **Buka kelas** (durasi 10/15/20/30 menit) → layar monitor menampilkan **PIN 6 digit** besar dan daftar siswa yang masuk. Guru bisa mengunci kelas atau mengeluarkan siswa.
4. Tekan **Mulai** → semua siswa berangkat bersama setelah hitung mundur 5 detik.
5. Selama kelas berjalan, monitor (diperbarui tiap 3 detik) menampilkan:
   - **Papan peringkat poin**: urutan, poin, benar beruntun, status terputus.
   - **Progres per siswa**: jumlah soal selesai, tantangan yang sedang dikerjakan, jumlah salah.
   - **Statistik per soal**: persentase benar pada percobaan pertama dan sebaran pilihan jawaban, jadi guru langsung tahu materi mana yang perlu dibahas ulang.
6. Kelas selesai saat semua siswa finis, waktu habis, atau guru menekan **Akhiri** → **podium** + **Unduh CSV** (rekap per siswa dan per soal, siap dibuka di Excel/Sheets).

### Siswa (`/`)
1. Isi nama, pilih karakter, masukkan **PIN** → **Gabung**. Tanpa daftar akun.
2. Menunggu di **Alun-Alun** (sudah bisa berlari, melompat, dan berbicara dengan Ki Arka).
3. Saat guru menekan Mulai, semua siswa masuk ke **Lembah Pahlawan**. Soal-soal kuis guru muncul sebagai tantangan berurutan:
   | Tantangan | Soal | Cara menjawab |
   |---|---|---|
   | Gerbang Keberanian | ke-1 | Baca prasasti, pilih jawaban |
   | Simpang Tiga | ke-2 | Berjalan ke salah satu dari 3 jalur; jalur salah runtuh |
   | Jembatan Pengetahuan | ke-3 dan ke-4 | Melangkah ke pijakan jawaban; pijakan salah jatuh |
   | Gerbang Kejujuran | ke-5 | Baca prasasti, pilih jawaban |
   | Penjaga Candi | ke-6 dst. | Setiap jawaban benar menyerang Penjaga |
4. Poin dan peringkat tampil di layar siswa; papan lengkapnya ada di layar guru. Setelah Penjaga kalah, siswa melihat poin akhir, bonus finis, dan 5 besar.

### Mode Latihan (tanpa server)
Tombol **Mode Latihan** di halaman utama memainkan petualangan yang sama sepenuhnya di browser, memakai kuis contoh atau **paket latihan** buatan guru di `/guru/latihan` (dibagikan lewat tautan, tanpa akun). Hasilnya tersimpan sebagai laporan belajar di perangkat. Mode ini tetap bisa dicoba juri walau server sedang tidak tersedia.

### Alur data singkat

```
Siswa ──RPC──► Supabase Postgres (fungsi SECURITY DEFINER)
   │             ├─ join_room      : PIN + nama → token pemain (DB hanya menyimpan hash-nya)
   │             ├─ get_question   : soal ke-n TANPA kunci, urutan pilihan diacak per siswa
   │             ├─ submit_answer  : nilai jawaban, hitung poin di server
   │             └─ reach_finish   : cek semua soal selesai, beri urutan finis + bonus
   └─polling 3 dtk─► get_room_state : status kelas, poin & peringkat

Guru ──RPC──► create_room / start_room / end_room / kick_player
   └─polling 3 dtk─► room_monitor   : peringkat, progres, statistik per soal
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
2. **SQL Editor** → tempel isi `supabase/migrations/0001_init.sql` → **Run**.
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
