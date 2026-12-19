# 02 — Game Design Document (Ringkas)

## 1. Identitas

| | |
|---|---|
| **Judul** | ArkaQuest |
| **Makna** | *Arka* (Sanskerta/Kawi: matahari, cahaya pencerahan) + *Quest* (petualangan) |
| **Genre** | Kuis kelas × petualangan 3D (eksplorasi + tantangan soal) |
| **Platform** | Web browser; desktop utama, HP tetap bisa dimainkan |
| **Pemain** | 1 (Mode Latihan) · 2–40 per kelas live |
| **Sesi** | 10–30 menit per kelas (diatur guru) |
| **Pengguna** | Guru (pembuat kuis, pemantau) dan siswa SD akhir–SMA |

**Pilar desain**

1. **Guru bekerja lebih sedikit.** Kuis ditulis sekali dalam format teks; dunia, penilaian, peringkat, dan rekap mengikuti otomatis.
2. **Soal adalah bagian dunia, bukan jeda dari dunia.** Jawaban dipilih dengan berjalan ke jalur, melangkah ke pijakan, atau menyerang Penjaga.
3. **Salah itu ringan, mencoba lagi itu cepat.** Jeda 2 detik, poin berkurang, jawaban benar ditunjukkan setelah 2 kali salah agar siswa tetap belajar.
4. **Nusantara modern.** Dunia low-poly warna-warni, UI batik sogan dan emas, tokoh dan nama tempat bernuansa kepahlawanan.

## 2. Core Loop

```
Siswa:  Alun-Alun (menunggu) ─► Mulai ─► Pulau Arka
          ─► jelajah bebas: nyalakan prasasti di Hutan Gerilya, Kota 1945, Pesisir Benteng
             (sambil melawan monster liar, memakai skill, menyerang / ditangkis teman)
          ─► gerbang Puncak Candi terbuka ─► Penjaga Candi ─► Hasil (poin, urutan finis, 5 besar)

Guru:   tulis kuis ─► buka kelas (PIN) ─► Mulai ─► pantau monitor ─► podium + CSV
```

## 3. Kontrol

| Aksi | Desktop | HP / Tablet |
|---|---|---|
| Gerak | WASD / panah | Joystick virtual |
| Lompat | Spasi | Tombol lompat |
| Bicara / baca prasasti / tantang | E | Tombol aksi (muncul saat dekat) |
| Pilih jawaban | Klik atau 1–3 | Ketuk |
| Skill (Pulau Arka) | Q Obor · 1 Tameng · 2 Semangat · 3 Kirim Monster | Tombol ikon di sisi kanan |
| Lanjut | Enter / E | Ketuk "Lanjut" |
| Jeda | Esc | Tombol jeda |

Kamera orang ketiga mengikuti karakter. Petunjuk interaksi muncul di bawah layar saat pemain berada di dekat tokoh atau objek.

## 4. Dunia & Tantangan

### 4.1 Alun-Alun (hub)
Tempat menunggu. Ki Arka menjelaskan tujuan dan cara bermain. Portal utara menuju **Pulau Arka** (dunia utama, dipakai di kelas live); portal barat menuju **Lembah Pahlawan** (petualangan klasik, Mode Latihan). Di kelas live semua siswa dipindahkan bersama ke Pulau Arka setelah guru menekan Mulai dan hitung mundur selesai.

### 4.2 Pulau Arka (dunia utama)
Satu peta besar (±180 × 185 m) yang bebas dijelajah, dengan peta mini di pojok kanan atas (`src/lib/world/worlds.ts`, `PULAU`):

| Wilayah | Letak | Isi |
|---|---|---|
| Alun-Alun | tengah | titik muncul, Ki Arka (pemandu) |
| Hutan Gerilya | barat | pohon rapat, 3 prasasti, sarang monster |
| Kota 1945 | timur | rumah beratap, bendera merah putih, lapangan bendera, 3 prasasti |
| Pesisir Benteng | selatan | pantai, benteng batu, meriam, 3 prasasti, monster |
| Puncak Candi | utara | dataran tinggi berpagar tembok, gerbang, candi berundak, Penjaga Candi |

**Pemetaan soal:** soal 1 sampai *n−3* dijawab di **prasasti mana pun** (prasasti yang disentuh lebih dulu menampilkan *soal berikutnya*, jadi siswa bebas memilih rute sementara server tetap menerima soal berurutan). Prasasti yang terjawab benar menyala hijau. Setelah semua soal prasasti benar, **gerbang Puncak Candi** terbuka. Tiga soal terakhir dijawab saat melawan **Penjaga Candi**.

**Titik aman:** masuk wilayah baru menjadi titik muncul bila jatuh ke laut; di Puncak Candi titik muncul berada di depan Penjaga.

### 4.3 Energi, Skill, Monster, dan Teman (Pulau Arka)

**Energi (0–5)**, digambar sebagai bunga kawung (4 kelopak + inti): +1 tiap jawaban benar, +1 tiap menang duel monster (paling cepat sekali per 15 detik).

| Skill | Ikon | Tombol | Energi | Efek |
|---|---|---|---|---|
| Obor | api | Q | 1 | Saat panel soal terbuka: server mencoret satu jawaban salah (sekali per soal) |
| Tameng | perisai | 1 | 1 | Menahan satu monster kiriman teman (khusus kelas live) |
| Semangat | petir | 2 | 2 | Jawaban benar berikutnya poin ×2 (XP ×2 di Mode Latihan) |
| Kirim Monster | taring | 3 | 2 | Menyerang teman (khusus kelas live, lihat di bawah) |

**Monster liar (Buto):** 8 monster berkeliaran di Hutan Gerilya dan Pesisir Benteng. Mereka mulai mengejar setelah pemain menjawab minimal satu soal, dan pemain yang berlari masih bisa kabur (monster 3,6 m/dtk, pemain 6 m/dtk). Tertangkap → **duel**: monster mengulang soal yang *sudah pernah dijawab benar* (latihan mengingat kembali). Menang: monster kabur, +10 XP, +1 koin, energi. Kalah: hati berkurang (3 hati); hati habis → kembali ke titik aman. **Poin kelas tidak berubah** oleh monster liar.

**Teman terlihat:** posisi siswa ikut terkirim lewat polling ±3 detik, jadi teman sekelas tampil berlari di pulau (maks. 4/8/12 karakter terdekat sesuai tier kualitas) dan sebagai titik di peta kelas monitor guru.

**Kirim Monster (serangan dua arah):**
- Hanya ke teman yang **poinnya lebih tinggi**, belum finis, dan sudah menjawab ≥ 1 soal; yang tertinggal bisa mengejar, siswa yang lemah tidak jadi sasaran.
- Target melihat monster mengelilingi karakternya dan punya **10 detik** (server 12 detik sejak serangan terlihat) untuk menjawab benar satu soal lama miliknya.
- Benar → tertangkis. Salah atau waktu habis → **40 poin** (atau sisa poinnya) pindah ke penyerang. Tameng aktif → serangan langsung tertahan.
- Jeda 20 detik antarserangan per siswa; satu target hanya bisa dikejar satu monster sekaligus.
- Guru dapat mematikan serangan antar siswa dengan sakelar di monitor (lobi maupun saat berjalan).

### 4.4 Lembah Pahlawan (petualangan klasik)
Jumlah soal kuis 8–12. Soal dipetakan berurutan ke tantangan (`IDX` di `src/lib/paket.ts`):

| Urutan | Tantangan | Mekanik | Benar | Salah |
|---|---|---|---|---|
| 1 | **Gerbang Keberanian** | Bicara dengan Nyi Sekar, lalu baca prasasti; panel soal | Gerbang terbuka | Coba lagi setelah jeda |
| 2 | **Simpang Tiga** | Tiga jalur berlabel jawaban; pemain berjalan ke salah satunya | Jalur menyala, fakta singkat tampil | Jalur runtuh, pemain jatuh dan kembali ke checkpoint |
| 3–4 | **Jembatan Pengetahuan** | Dua baris pijakan berlabel jawaban | Baris berikutnya terbuka | Pijakan jatuh, pemain kembali |
| 5 | **Gerbang Kejujuran** | Prasasti kedua; panel soal | Gerbang terbuka menuju pelataran candi | Coba lagi setelah jeda |
| 6 dst. | **Penjaga Candi** | Pertarungan: tiap soal adalah satu serangan; bar kekuatan Penjaga = sisa soal | Karakter menyerang, kekuatan Penjaga berkurang | Penjaga membalas, soal yang sama diulang |

Koin tersebar di lembah (12 buah) sebagai eksplorasi tambahan; tidak memengaruhi poin kelas.

**Checkpoint:** awal lembah, depan Simpang Tiga, depan jembatan, seberang jembatan, pelataran Penjaga. Jatuh dari jalur membawa pemain ke checkpoint terakhir tanpa penalti poin. Setelah memuat ulang halaman di kelas live, pemain dilanjutkan dari checkpoint sesuai jumlah soal yang sudah selesai di server.

## 5. Sistem Poin (kelas live)

Dihitung di server (`submit_answer`, `reach_finish`):

```
faktor_percobaan = 1.0 (percobaan ke-1) · 0.5 (ke-2) · 0.25 (ke-3 dst.)
bonus_beruntun   = min(streak, 5) × 20     hanya bila benar di percobaan pertama;
                                            streak = jumlah soal sebelumnya yang benar
                                            berturut-turut di percobaan pertama
poin_soal        = round(100 × faktor_percobaan) + bonus_beruntun

Salah            : 0 poin, streak = 0, jeda 2 detik sebelum boleh menjawab lagi
Setelah 2× salah : server mengirim posisi jawaban benar (ditandai hijau)
Bonus finis      : urutan 1 → +300, 2 → +200, 3 → +100, lainnya → +50
```

Peringkat: poin tertinggi, lalu yang finis lebih dulu. Siswa yang belum finis saat kelas berakhir tetap masuk peringkat dengan poinnya (tanpa bonus finis). Dengan rumus ini *ketepatan* lebih menentukan daripada kecepatan.

**Mode Latihan** tidak memakai poin kelas, melainkan XP lokal: 30 / 15 / 5 per soal menurut percobaan, level tiap 150 XP, dan tiga pencapaian (*Tanpa Ragu*, *Pemburu Koin*, *Penakluk Penjaga*).

## 6. Format Kuis (editor guru)

```
Judul: Pahlawan Nasional

Siapa yang membacakan teks Proklamasi?
*Ir. Soekarno
Ki Hajar Dewantara
Bung Tomo
Fakta: Dibacakan di Jalan Pegangsaan Timur 56, Jakarta.
```

Baris pertama tiap blok adalah pertanyaan, tanda `*` menandai jawaban benar, baris `Fakta:` opsional dan tampil setelah dijawab benar. Antar soal dipisah satu baris kosong.

Aturan: 8–12 soal, tepat 3 pilihan, tepat satu bertanda `*`. Editor memeriksa format saat mengetik dan menampilkan pratinjau pemetaan soal ke tantangan.

## 7. Alur Layar

**Siswa**
1. `/` — nama, pilih karakter (KayKit CC0), PIN → Gabung. Ada juga Mode Latihan dan tautan Ruang Guru.
2. `/petualangan?kelas=1` — panel "Masuk ke Alun-Alun" (judul kuis + PIN), lalu Alun-Alun.
3. Hitung mundur besar saat guru menekan Mulai → Lembah Pahlawan.
4. HUD kelas: poin, peringkat (`2/28`), sisa waktu. HUD tantangan: tujuan saat ini.
5. Hasil: poin, bonus finis, jumlah benar sekali coba, 5 besar dengan baris diri sendiri disorot. Bila waktu habis atau guru mengakhiri kelas, tampil "Kelas berakhir".

**Guru**
1. `/guru` — masuk/daftar; *Kuis Saya* (ubah, hapus, buka kelas), pilihan durasi, *Kelas Terakhir*.
2. Editor kuis dengan pratinjau.
3. `/guru/kelas?id=` — monitor proyektor:
   - **Lobi:** alamat situs + PIN besar, daftar siswa (bisa dikeluarkan), Kunci kelas, Mulai.
   - **Berjalan:** papan peringkat (poin, progres per tantangan, benar beruntun, status terputus) + statistik per soal (persen benar pertama, sebaran pilihan, jawaban benar disorot), sisa waktu, Akhiri.
   - **Selesai:** podium 2-1-3, tabel lengkap, Unduh CSV.
4. `/guru/latihan` — paket latihan tanpa akun: editor, tautan bagikan, rekap kode hasil siswa.

## 8. Arah Visual & Audio

- Dunia: low-poly warna-warni (rumput hijau, langit biru, candi batu, gapura kayu berlis emas), cahaya hangat.
- Karakter: KayKit Adventurers (CC0) dengan klip `Unarmed_Idle`, `Running_A`, `Walking_A`, `Jump_*`, `Hit_A` (diserang / salah), `Cheer` (benar), `Death_A` (jatuh), `Interact`.
- UI: panel sogan gelap, aksen emas Arka, panel soal latar mori dengan ornamen Kawung; ikon SVG buatan sendiri, tanpa emoji.
- Audio: bunyi gamelan disintesis Web Audio (benar, salah, gapura, lompat, finis), tanpa file audio. Dimulai setelah interaksi pertama.

![Karakter berlari](img/karakter-lari.png)
![Karakter terpental](img/karakter-terpental.png)

## 9. Aksesibilitas & Kenyamanan

- Benar/salah tidak hanya warna: ikon centang/silang dan teks.
- Soal bisa dijawab dengan keyboard penuh (1–3, Enter, E, Esc).
- Monitor guru memakai huruf besar dan kontras tinggi agar terbaca dari belakang kelas.
- Jeda salah singkat (2 detik) agar siswa yang tertinggal tidak frustrasi.
