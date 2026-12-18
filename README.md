# ArkaQuest ☀️

> *Arka* (Sanskerta/Kawi: matahari, cahaya pencerahan) + *Quest* (petualangan).
> Mengubah kuis menjadi perjalanan 3D untuk menemukan cahaya ilmu di balik setiap rintangan.

**ArkaQuest** adalah platform evaluasi belajar berbasis web 3D. Guru membuat kuis dan membuka room; siswa bergabung dengan PIN dari HP atau laptop, lalu menempuh lintasan rintangan **"Jalan Para Pahlawan"**. Setiap gapura hanya terbuka bila soalnya dijawab benar. Guru langsung mendapat skor otomatis dan laporan per soal, tanpa koreksi manual.

Dibuat untuk **PADECO 2026 — Cabang Vibe Coding**, tema *"Generasi Berkarakter, Wujudkan Semangat Lewat Karya Digital"* (tema proyek: Produktivitas).

| | |
|---|---|
| **Nama Tim** | _(isi nama tim)_ |
| **Anggota** | 1. _(nama anggota 1)_ <br> 2. _(nama anggota 2, jika ada)_ |
| **Demo langsung** | _(link Vercel)_ |
| **Video demo** | _(link video 3–5 menit)_ |
| **Repositori** | `project-arsa` |

---

## Alur Program

### Guru (host)
1. Masuk di `/host` dengan email + password.
2. Membuat paket kuis (form atau impor CSV): soal pilihan ganda 2–4 opsi, batas waktu, poin.
3. Membuat room → sistem membangkitkan **PIN 6 digit**; layar proyektor menampilkan PIN dan siswa yang bergabung.
4. Menekan **Mulai** → hitung mundur 3 detik → permainan berjalan; guru memantau progres tiap siswa per gerbang.
5. Room berakhir saat semua siswa finis, waktu habis, atau guru menekan **Akhiri** → **podium** + **laporan per soal** (akurasi, pilihan yang paling sering salah, waktu rata-rata).

### Siswa (pemain)
1. Membuka halaman utama → memasukkan PIN → nama → memilih avatar. **Tanpa daftar akun.**
2. Menunggu di lobi 3D (sudah bisa berlari & melompat).
3. Menyusuri lintasan dan melewati rintangan. Menyentuh **Gapura Soal** memunculkan soal:
   - **Benar** → gapura terbuka, poin + *speed boost*, checkpoint tersimpan.
   - **Salah** → terpental mundur + cooldown 5–11 detik, lalu boleh mencoba lagi (poin berkurang).
4. Setelah semua gapura terbuka, siswa mencapai garis finis dan muncul di **podium**.

### Mode Latihan (tanpa server)
Tombol **Mode Latihan** di halaman utama memainkan kuis demo *Pahlawan Nasional Indonesia* sepenuhnya di browser, sehingga tetap bisa dicoba walau server tidak tersedia.

### Alur data singkat

```
Browser ──RPC──► Supabase Postgres (fungsi SECURITY DEFINER)
   │               ├─ open_gate     : catat waktu mulai, kirim soal TANPA kunci jawaban
   │               ├─ submit_answer : nilai jawaban, hitung poin & cooldown di server
   │               └─ reach_finish  : validasi semua gapura, beri peringkat
   └─polling 3 dtk─► get_room_state : status room, skor, leaderboard
```

Kunci jawaban tidak pernah dikirim ke browser siswa, dan skor hanya bisa diubah oleh server. Detail: [`docs/`](docs/).

---

## Cara Menjalankan Aplikasi

### Prasyarat
- Node.js 20+ dan npm
- Akun **Supabase** (paket Free) — opsional, hanya untuk mode kelas/multiplayer

### 1. Jalankan lokal (Mode Latihan, tanpa Supabase)
```bash
git clone <url-repo> project-arsa
cd project-arsa
npm install
npm run dev
# buka http://localhost:3000 → "Mode Latihan"
```

### 2. Aktifkan mode kelas (Supabase)
1. Buat proyek baru di Supabase (Free).
2. **SQL Editor** → tempel isi `supabase/migrations/0001_init.sql` → **Run**.
3. **Authentication → Sign In / Providers → Email**: aktifkan, **matikan "Confirm email"**.
4. Salin `.env.example` menjadi `.env.local`, lalu isi:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable/anon key>
   ```
5. `npm run dev` → daftar guru di `/host`.

### 3. Deploy (gratis)
1. Import repo ke **Vercel** (Hobby), isi dua environment variable di atas → Deploy.
2. Di GitHub → *Settings → Secrets and variables → Actions*, tambahkan `SUPABASE_URL` dan `SUPABASE_ANON_KEY` agar workflow **keepalive** mencegah proyek Supabase dijeda.

### Kontrol
| Aksi | Laptop | HP / Tablet |
|---|---|---|
| Bergerak | WASD / panah | Joystick virtual (kiri) |
| Lompat | Spasi | Tombol lompat (kanan) |
| Menjawab | Klik / tombol 1–4 | Ketuk pilihan |

---

## Teknologi (100 % gratis, tanpa fitur AI)

Next.js (App Router) · TypeScript · React Three Fiber + drei · Rapier (fisika) · Zustand · Tailwind CSS · Supabase Free (Postgres + RLS, RPC, Auth guru, Realtime) · Vercel Hobby · GitHub Actions.

Lintasan & gapura 3D, ornamen batik, dan bunyi gamelan **dibuat langsung di kode** (geometri prosedural, SVG, Web Audio API). Satu-satunya aset pihak ketiga adalah karakter 3D di bawah. Produk tidak memakai layanan AI atau API berbayar apa pun.

### Kredit Aset
| Aset | Pembuat | Lisensi |
|---|---|---|
| KayKit — Adventurers Character Pack 1.0 (karakter 3D ber-rig + animasi) | Kay Lousberg (kaylousberg.com) | CC0 1.0 |

Dioptimasi oleh tim (`tools/optimize-characters.mjs`): senjata/topi dibuang, 11 dari 76 animasi dipakai, animasi dipisah ke satu file bersama, dan semuanya dikompres meshopt (±18 MB → ±900 KB). Detail: [`public/models/characters/CREDITS.md`](public/models/characters/CREDITS.md).

## Dokumentasi Desain

| # | Dokumen | Isi |
|---|---|---|
| 00 | [Kesesuaian PADECO 2026](docs/00-kesesuaian-padeco.md) | Checklist berkas, pemetaan kriteria juri, kebijakan gratis, tema |
| 01 | [Arsitektur Sistem](docs/01-arsitektur-sistem.md) | Diagram, struktur folder, store, design tokens, keamanan |
| 02 | [Game Design Document](docs/02-gdd.md) | Core loop, kontrol, level, Quiz Gate, rumus skor, visual & audio |
| 03 | [Skema Database & Jaringan](docs/03-skema-database.md) | ERD, RLS, kontrak RPC, anggaran kuota Supabase Free |
| 04 | [Optimasi Performa Mobile](docs/04-optimasi-performa.md) | Anggaran FPS, rendering, fisika, input sentuh |
| 05 | [Roadmap Sprint](docs/05-roadmap.md) | Rencana harian 18–23 Des, naskah video demo |

## Palet Batik Sogan & Arka Gold

| Peran | Warna |
|---|---|
| Coklat Tua Sogan | `#2C1A11` `#3B2314` |
| Coklat Tanah / Kayu | `#6B4423` `#8B5A2B` |
| Krem Gading / Mori | `#F5EFE6` `#EAE0D5` |
| Emas Arka | `#D4AF37` `#E09F3E` |
| Benar (Hijau Daun Pisang) | `#2D6A4F` |
| Salah (Merah Terakota) | `#9B2226` |
