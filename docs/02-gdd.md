# 02 — Game Design Document (Ringkas)

## 1. Identitas

| | |
|---|---|
| **Judul** | ArkaQuest |
| **Makna** | *Arka* (Sanskerta/Kawi: matahari, cahaya pencerahan) + *Quest* (petualangan) |
| **Genre** | Edu-game kuis × 3D obstacle course (*Quiz Obby / Adventure Path*) |
| **Platform** | Web browser (mobile, tablet, desktop) — tanpa instalasi |
| **Pemain** | 1 (latihan) · 2–40 per room (kelas) |
| **Sesi** | 5–15 menit per room |
| **Target** | Siswa SD akhir–SMA; guru sebagai host |

**Kesesuaian tema PADECO 2026** — *"Generasi Berkarakter, Wujudkan Semangat Lewat Karya Digital"* (studi kasus *Pahlawan*) + tema proyek *Produktivitas*:
- **Produktivitas:** guru menghemat waktu (kuis cepat dibuat & dipakai ulang, penilaian otomatis, laporan per soal instan); siswa mendapat evaluasi formatif dengan umpan balik seketika.
- **Karakter & kepahlawanan:** level perdana **"Jalan Para Pahlawan"** dan kuis demo **Pahlawan Nasional Indonesia**. Nilai *pantang menyerah* diwujudkan lewat mekanik coba lagi setelah salah (ornamen Parang), dan nilai *kebijaksanaan* lewat ornamen Kawung pada modal soal. Pemain yang finis mendapat gelar **"Penjaga Cahaya Arka"**.

**Pilar desain**

1. **Belajar adalah jalan maju.** Setiap jawaban benar secara harfiah membuka jalan; ilmu = cahaya yang menerangi lintasan.
2. **Gagal itu ringan, mencoba lagi itu cepat.** Hukuman jawaban salah terasa, tapi tidak membuat frustrasi (maks. kehilangan ±10 detik).
3. **Nusantara modern, bukan museum.** Ornamen batik & gapura dipakai sebagai bahasa visual yang hangat dan bersih.
4. **Ringan di HP murah.** Keputusan visual selalu tunduk pada target 30+ FPS di perangkat Android kelas bawah.

## 2. Core Loop

```
      ┌─────────────── Jelajah ───────────────┐
      │  lari · lompat · lewati platform      │
      ▼                                       │
  Sentuh Gapura Soal ──► Jawab kuis ──► Benar: gerbang terbuka + poin + speed boost ─┐
                              │                                                       │
                              └──► Salah: terpental + cooldown ──► coba lagi ─────────┤
                                                                                      ▼
                                                               Checkpoint berikutnya ─► ... ─► Garis Finis ─► Podium
```

**Meta loop (guru):** buat/impor kuis → buat room → proyeksikan PIN di kelas → pantau progres live → podium & laporan per soal (analitik mana yang paling sering salah).

## 3. Kontrol

| Aksi | Desktop | Mobile/Tablet |
|---|---|---|
| Gerak | WASD / panah | Virtual joystick (kiri bawah, *floating*: muncul di titik sentuh pertama) |
| Lompat | Spasi | Tombol lompat bulat 72 px (kanan bawah) |
| Kamera | Mouse drag (opsional, default auto-follow) | Usap area kanan layar |
| Jawab soal | Klik / tombol 1–4 | Tap kartu pilihan (target ≥ 48 px) |

- Kamera *third-person* auto-follow di belakang karakter dengan *spring*; tidak perlu kontrol kamera manual untuk menyelesaikan level.
- *Coyote time* 120 ms dan *jump buffer* 100 ms agar lompatan di layar sentuh terasa adil.

## 4. Struktur Level

Level didefinisikan dalam JSON (`public/levels/*.json`) dan disusun dari **modul** yang dapat dipakai ulang:

| Modul | Deskripsi | Kesulitan |
|---|---|---|
| `straight` | Jalan kayu jati lurus berlis emas | 0 |
| `gap` | Celah yang harus dilompati | 1 |
| `stepping` | Batu candi pijakan berselang | 2 |
| `moving` | Platform bergerak (kinematic, lintasan sinus) | 2 |
| `spinner` | Palang berputar yang mendorong | 3 |
| `bridge_hidden` | Jembatan yang **muncul** setelah gate dijawab benar | — |
| `gate` | Gapura Soal + checkpoint di depannya | — |
| `finish` | Pelataran candi + gong/lonceng + podium | — |

**Level perdana "Jalan Para Pahlawan"** (target 6–8 menit). Tiap gerbang soal diberi nama nilai kepahlawanan: *Gapura Keberanian, Kejujuran, Persatuan, Pantang Menyerah, Rela Berkorban, Kebijaksanaan, Kerja Keras, Cinta Tanah Air*.

```
Start ─ straight ─ gate#1 ─ gap ─ stepping ─ gate#2 ─ moving ─ bridge_hidden(gate#3) ─ spinner ─ gate#4 ─ ... ─ gate#N ─ finish
```

- Jumlah gate = jumlah soal yang dipakai room (default 8, maks. 20). Level menyediakan *slot* gate; slot yang tidak terpakai diganti modul `straight`.
- **Setiap pemain punya gate-nya sendiri** (gate bersifat per-pemain secara logis): gate yang dibuka pemain A tetap tertutup bagi pemain B. Secara visual, gate milik pemain lain dirender transparan/tertutup sesuai progres lokal.
- Lintasan menanjak perlahan menuju puncak yang paling terang — progres = makin dekat ke "matahari".

## 5. Mekanik Quiz Gate

1. Karakter memasuki **zona pemicu** gapura (cek posisi) → karakter berhenti (input dikunci), kamera *dolly* pelan ke gapura, ukiran berpendar emas.
2. Klien memanggil `open_gate(gateIndex)` → server mencatat `opened_at`, mengirim soal **tanpa kunci**.
3. `QuizModal` tampil: latar Mori + ornamen Kawung 6 %, bar timer emas.
4. Pemain memilih jawaban → `submit_answer` → hasil dari server.

| Hasil | Umpan balik | Efek gameplay |
|---|---|---|
| **Benar** | Kartu hijau pisang, partikel cahaya emas, bunyi gamelan *bonang* naik | Gapura terbuka / jembatan muncul, **speed boost +30 % selama 4 detik**, checkpoint tersimpan di balik gate |
| **Salah** | Kartu merah terakota, layar bergetar halus, ornamen Parang | Karakter **terpental mundur** ±3 m, **cooldown 5 detik** (bertambah 2 detik tiap salah berikutnya di gate sama, maks. 11 detik); soal yang sama dapat dicoba lagi |
| **Waktu habis** | Sama seperti salah | Sama seperti salah |

Mode room dapat mengatur: *pilihan diacak per pemain*, *soal diacak per pemain*, dan *tampilkan jawaban benar setelah salah* (default: tidak, agar percobaan ulang tetap bermakna — dibuka setelah 2× salah).

**Jatuh dari lintasan** (`KillZone`) → *fade* emas, respawn di checkpoint terakhir, tanpa pengurangan poin (penalti = waktu).

## 6. Sistem Skor

Dihitung di server (`submit_answer`):

```
poin_dasar       = questions.points                (default 1000)
faktor_waktu     = 1 - 0.5 × min(response_ms / (time_limit_s×1000), 1)   → 0.5 .. 1.0
faktor_percobaan = 1.0 (percobaan 1) · 0.5 (ke-2) · 0.25 (ke-3 dst.)
bonus_streak     = min(streak, 5) × 100             (hanya bila benar di percobaan pertama;
                                                     streak = jumlah gate sebelumnya yang benar
                                                     berturut-turut di percobaan pertama)

poin_soal = round(poin_dasar × faktor_waktu × faktor_percobaan) + bonus_streak
```

**Bonus finis** (di `reach_finish`): peringkat 1 → +500, 2 → +300, 3 → +200, lainnya → +100.

**Podium**: diurutkan berdasarkan `score` desc, lalu `finished_at` asc. Pemain yang belum finis saat room berakhir tetap masuk leaderboard dengan skornya (tanpa bonus finis). Dengan ini, *pemahaman materi* (skor) lebih menentukan daripada kecepatan lari murni.

## 7. Alur Layar

1. **Join (`/`)** — Logo ArkaQuest bersinar, input PIN 6 digit (keypad numerik), lalu nama (maks. 16 karakter), lalu pilih avatar: **5 karakter 3D ber-rig** (KayKit, CC0) × 6 warna kain bernuansa Sogan (warna pakaian diganti di kode dengan memetakan ulang palet tekstur).
2. **Lobi 3D** — Pelataran kecil; daftar nama pemain lain (dari polling) mengapung sebagai lentera cahaya. Pemain sudah bisa berjalan/lompat untuk pemanasan kontrol. Banner: "Menunggu guru memulai…".
3. **Countdown** — 3-2-1 dengan bunyi gong, kamera menyapu lintasan.
4. **Main** — HUD: skor (emas, kiri atas), progres gate `3/8` berbentuk deret kawung yang menyala, mini leaderboard top-5 (kanan atas, bisa diciutkan di mobile), timer room.
5. **Finis** — Pemain finis menjadi penonton (kamera orbit puncak) sampai room berakhir.
6. **Podium 3D** — Juara 1–3 berdiri di podium batu candi, sinar emas dari langit, konfeti daun emas; daftar lengkap di panel bawah.

**Dashboard Host (`/host`)** — daftar kuis (CRUD soal, impor CSV), buat room (pilih kuis, level, jumlah gate, batas waktu), layar proyektor (PIN besar + daftar pemain), monitor live (progres tiap pemain per gate), tombol mulai/akhiri/kick, laporan akhir (akurasi per soal, ekspor CSV).

## 8. Arah Visual & Audio

**Dunia 3D**
- Material: kayu jati tua `#6B4423`, bata terakota, batu candi andesit hangat; lis emas tipis `#D4AF37` (metalness rendah, sedikit *emissive* agar tetap terbaca tanpa reflection map).
- Gapura: siluet *candi bentar* / gapura paduraksa bergaya *low-poly*, ukiran sebagai tekstur normal/emissive mask; saat aktif, ukiran berpendar `emissive #E09F3E` intensitas berdenyut.
- Lighting: `hemisphereLight` (langit `#FFE4B5`, tanah `#6B4423`) + satu `directionalLight` golden hour sudut rendah; fog `#F3E5AB` (near 30, far 90) yang juga menyembunyikan batas pandang.
- Langit: gradien shader sederhana (krem → jingga keemasan), matahari = sprite bercahaya di arah finis.
- Gaya: *stylized low-poly*, flat-shaded dengan sedikit gradien — murah dirender dan tidak lekang waktu. **Lintasan & gapura dibangun di kode** (box, silinder, `ExtrudeGeometry` untuk siluet gapura). **Karakter** memakai model ber-rig KayKit Adventurers (CC0) dengan animasi: `Unarmed_Idle` (diam), `Running_A`/`Walking_A` (lari), `Jump_Start`→`Jump_Idle`→`Jump_Land` (lompat), `Hit_A` (terpental saat salah), `Cheer` (benar & podium), `Death_A` (jatuh ke jurang), `Interact` (menyentuh gapura), `Sit_Floor_Idle` (menunggu di lobi). Transisi antarklip memakai *crossfade* 0,15 detik.

![Karakter berlari](img/karakter-lari.png)
![Karakter terpental](img/karakter-terpental.png)
- **Pemain lain = karakter 3D yang sama**, dengan aura emas tipis dan label nama. Karena posisi mereka datang setiap ±2 detik (batas Realtime paket gratis), karakter digerakkan mulus **menyusuri jalur lintasan** di antara dua titik data dengan animasi lari, bukan teleport. Mereka tidak ikut dihitung fisikanya.

**Audio** — gamelan pentatonis (slendro) yang ringan: loop eksplorasi, *bonang* untuk benar, *gong* untuk countdown & finis, kendang pendek untuk lompat. **Disintesis langsung dengan Web Audio API** (oscillator + envelope, tangga nada slendro), tanpa file audio. Ukurannya 0 KB dan sepenuhnya orisinal. Audio dimulai setelah interaksi pertama (kebijakan autoplay browser).

## 9. Aksesibilitas & Kenyamanan

- Teks soal min. 18 px di mobile; kontras AAA pada modal.
- Mode "Tanpa Rintangan Sulit" (host dapat mengaktifkan): modul `spinner`/`moving` diganti `straight` — fokus pada kuis.
- Indikator benar/salah tidak hanya warna: ikon ✓/✕ dan teks.
- Opsi kurangi gerakan (nonaktifkan camera shake & konfeti).
- Dukungan bahasa: Indonesia (default), Inggris (fase lanjutan).
