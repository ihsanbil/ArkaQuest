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
Siswa:  Alun-Alun (menunggu) ─► Mulai ─► Lembah Pahlawan
          ─► Gerbang Keberanian ─► Simpang Tiga ─► Jembatan Pengetahuan
          ─► Gerbang Kejujuran ─► Penjaga Candi ─► Hasil (poin, urutan finis, 5 besar)

Guru:   tulis kuis ─► buka kelas (PIN) ─► Mulai ─► pantau monitor ─► podium + CSV
```

## 3. Kontrol

| Aksi | Desktop | HP / Tablet |
|---|---|---|
| Gerak | WASD / panah | Joystick virtual |
| Lompat | Spasi | Tombol lompat |
| Bicara / baca prasasti / tantang | E | Tombol aksi (muncul saat dekat) |
| Pilih jawaban | Klik atau 1–3 | Ketuk |
| Lanjut | Enter / E | Ketuk "Lanjut" |
| Jeda | Esc | Tombol jeda |

Kamera orang ketiga mengikuti karakter. Petunjuk interaksi muncul di bawah layar saat pemain berada di dekat tokoh atau objek.

## 4. Dunia & Tantangan

### 4.1 Alun-Alun (hub)
Tempat menunggu. Ki Arka menjelaskan tujuan dan cara bermain. Portal di utara menuju Lembah Pahlawan; di kelas live portal baru terbuka setelah guru menekan Mulai, dan semua siswa dipindahkan bersama setelah hitung mundur.

### 4.2 Lembah Pahlawan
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
