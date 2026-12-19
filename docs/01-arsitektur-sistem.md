# 01 — Arsitektur Sistem ArkaQuest

## 1. Gambaran Besar

```
 Laptop / HP siswa                     Laptop guru + proyektor
 ┌───────────────────────────┐         ┌──────────────────────────────┐
 │ /            menu + PIN   │         │ /guru        login, kuis,     │
 │ /petualangan dunia 3D     │         │              buka kelas       │
 │   useGameStore (Zustand)  │         │ /guru/kelas  monitor live     │
 │   Penilai ─┬─ Latihan     │         │ /guru/latihan paket lokal     │
 │            └─ Kelas ──────┼──RPC──┐ └───────────────┬──────────────┘
 └───────────────────────────┘       │                 │ RPC + select (RLS)
                                      ▼                 ▼
                     ┌───────────────────────────────────────────┐
                     │ Supabase Free                             │
                     │  Postgres: tabel + RLS (tulis tertutup)   │
                     │  RPC SECURITY DEFINER = aturan main       │
                     │  Auth: hanya akun guru (email + sandi)    │
                     └───────────────────────────────────────────┘
```

### Prinsip arsitektur

1. **Server adalah wasit.** Siswa tidak pernah menerima kunci jawaban di kelas live dan tidak bisa menulis tabel. Semua perubahan permainan lewat RPC `SECURITY DEFINER`.
2. **Satu store, dua mode.** Store hanya memanggil antarmuka `Penilai` (`ambil`, `jawab`, `selesai`). `PenilaiLatihan` menilai di browser; `PenilaiKelas` memanggil RPC. Komponen 3D tidak tahu mode yang berjalan.
3. **Polling, bukan Realtime.** Status kelas siswa (`get_room_state`) dan monitor guru (`room_monitor`) diambil tiap 3 detik. Lebih mudah dijelaskan, tahan putus-sambung, dan jauh di bawah batas paket gratis.
4. **Render loop terpisah dari React.** Posisi pemain di `ref`, input dibaca lewat `getState()` di `useFrame`.
5. **Mode Latihan sebagai jaring pengaman.** Jika server dijeda atau tidak dikonfigurasi, aplikasi tetap bisa dimainkan penuh.

## 2. Tech Stack & Alasannya

| Lapisan | Pilihan | Catatan |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | Halaman 3D dan halaman guru di-render di klien (`dynamic(..., { ssr: false })`); `/` tetap ringan tanpa three.js. |
| 3D | `@react-three/fiber`, `@react-three/drei` | Karakter `.glb` ber-rig (KayKit CC0) + `AnimationMixer`; dunia dari geometri prosedural. |
| Fisika | `@react-three/rapier` | Pemain = `KinematicCharacterController`; collider primitif. |
| State | Zustand | Satu store `useGameStore`; selector + `useShallow`. |
| Styling | Tailwind CSS 4 | Token warna Batik Sogan & Arka Gold di `globals.css`. |
| Backend | Supabase Free | Postgres + RLS, RPC, Auth guru. Tanpa server game terpisah, tanpa Realtime. |
| Audio | Web Audio API | Bunyi gamelan disintesis, tanpa file. |
| Hosting | Vercel Hobby | Keepalive Supabase lewat GitHub Actions terjadwal. |

## 3. Struktur Folder

```
src/app/
  page.tsx                  menu utama: nama, karakter, gabung PIN, Mode Latihan, Ruang Guru
  petualangan/page.tsx      memuat <Adventure> (?kelas=1 untuk kelas live)
  guru/page.tsx             Ruang Guru (login, daftar kuis, editor, buka kelas)
  guru/kelas/page.tsx       monitor proyektor (?id=<room>)
  guru/latihan/page.tsx     paket latihan lokal + rekap kode hasil (tanpa akun)
src/components/
  Adventure.tsx             Canvas + HUD + polling status kelas + keyboard global
  canvas/                   GameScene, Player, Character, Terrain, Environment, Interactives
  ui/                       HUD, Panels (soal, dialog, bar Penjaga), Overlays, MainMenu, Icon, BatikPattern, VirtualJoystick
  guru/                     RuangGuru, MonitorKelas, LatihanGuru, GuruLoader
src/store/useGameStore.ts   state permainan + aksi (jawab, langkah jalur/jembatan, status kelas)
src/lib/
  penilai.ts                antarmuka Penilai + PenilaiLatihan + PenilaiKelas
  paket.ts                  format teks kuis, paket bawaan, IDX (soal → tantangan)
  kelas.ts                  sesi siswa (token di localStorage), gabungKelas, statusRoom
  guru.ts                   sesi guru, CRUD kuis, bukaKelas, monitor, CSV
  supabase.ts               klien Supabase (null bila env kosong) + pesanGalat()
  laporan.ts                laporan belajar Mode Latihan
  progress.ts               XP, level, koin, pencapaian (lokal)
  storage.ts                helper localStorage untuk useSyncExternalStore
  world/worlds.ts           data dunia: spawn, checkpoint, interaksi, koin, jalur, jembatan
  audio.ts · device.ts · characters.ts
src/data/soal-lembah-pahlawan.ts   kuis contoh Pahlawan Nasional
supabase/migrations/0001_init.sql  skema, RLS, RPC
public/models/characters/          KayKit (dioptimasi) + CREDITS.md
tools/optimize-characters.mjs      skrip optimasi aset
```

## 4. Lapisan Domain Klien

### 4.1 Penilai

```ts
interface Penilai {
  mode: "latihan" | "kelas";
  jumlah: number;
  ambil(idx: number): Promise<SoalTampil>;            // prompt + 3 pilihan (urutan tampilan)
  jawab(idx: number, choice: number): Promise<HasilJawab>; // correct, kunci?, fakta, points?, score?
  selesai(): Promise<HasilFinis | null>;              // urutan finis + bonus (kelas)
}
```

- `PenilaiLatihan(paket)`: soal dan kunci dari paket di perangkat; kunci ditampilkan setelah benar atau 2 kali salah.
- `PenilaiKelas(token, jumlah)`: `get_question`, `submit_answer`, `reach_finish`. Menunggu sisa jeda 2 detik setelah jawaban salah sebelum mengirim lagi (sama dengan aturan server).

### 4.2 Store (ringkas)

| Kelompok | Isi |
|---|---|
| Fase & dunia | `phase` (loading/ready/playing/paused/complete), `world`, `checkpoint`, `respawnSeq` |
| Kuis | `judul`, `jumlahSoal`, `soal[]` (diambil bertahap), `solved`, `attempts[]`, `kunci{}`, `busy` |
| Tantangan | `gate1Open`, `pathSolved`, `bridgeRow`, `gate2Open`, `guardian{active,hp,max,defeated}`, diturunkan dari `solved` lewat `progres()` |
| Kelas | `mode`, `kelas{pin,judul,status,mulai,selesai,score,rank,total,top}`, `hasilKelas` |
| Latihan | `profile` (XP, koin, pencapaian), `laporan` |
| Pulau Arka | `prasastiLit[]`, `candiOpen`, `region`, `energi`, `tameng`, `semangat`, `hati`, `duel`, `serangan`, `teman[]`, `targets[]`, `seranganAktif`, `pilihTarget`, `monsterKO{}` |

Aksi penting: `init`, `enterWorld`, `masukPortal` (menahan siswa sebelum guru menekan Mulai), `terapkanStatus` (hasil polling: perbarui poin/peringkat, berangkat bersama saat Mulai, tampilkan hasil saat kelas berakhir), `answerQuiz`, `stepPath`, `stepBridge`, `continueQuiz`. Pulau Arka: `pakaiSkill` (lewat `Penilai.skill`), `mulaiDuel` / `jawabDuel` / `tutupDuel` (lewat `Penilai.duel`), `kirimKe` & `tangkis` (lewat `lib/kelas.ts`, hanya kelas live). Bagian khusus polling Pulau Arka diterapkan oleh `terapkanPulau` (energi dari server, teman, target, monster masuk, kabar serangan).

**Data per frame vs data React:** posisi pemain ditulis Player ke `playerPos` (three.js, untuk komponen 3D) dan `posisiPemain` (`lib/posisi.ts`, objek biasa untuk peta mini & polling). Monster liar menyimpan posisinya di `ref` masing-masing; store hanya menerima kejadian ("monster menangkap pemain").

### 4.3 Siklus hidup kelas

```
lobby ──start_room──► playing ──(semua finis | waktu habis | end_room)──► finished
  ▲ join_room (bila tidak dikunci)      │ get_question / submit_answer / reach_finish
```

- `started_at` diisi `now() + 5 detik` (hitung mundur); `ends_at = started_at + durasi`.
- Jam klien dikoreksi dengan `server_now` dari setiap respons polling.
- Siswa yang memuat ulang halaman memakai token lama (`rejoin_token`) dan melanjutkan dari jumlah soal yang sudah selesai.

## 5. Design Tokens

Lihat tabel di `AGENTS.md` §5. Token didefinisikan di `src/app/globals.css` (`@theme`).

## 6. Keamanan & Integritas

| Ancaman | Penangkal |
|---|---|
| Siswa membaca kunci jawaban | Tabel `questions` hanya bisa di-`select` pemilik kuis (RLS). Siswa memakai `get_question`, yang mengembalikan pilihan dalam urutan acak per siswa tanpa `correct_index`. |
| Siswa mengubah poin | Semua `insert/update/delete` dicabut dari `anon`/`authenticated`; poin dihitung di `submit_answer`. |
| Menebak cepat semua pilihan | Jeda 2 detik setelah salah (`cooldown_until`) + poin turun per percobaan. |
| Melompati soal / finis palsu | Soal harus berurutan (`QUESTION_OUT_OF_ORDER`); `reach_finish` memeriksa semua soal selesai. |
| Mencuri sesi siswa lain | Token acak 64 karakter heksa (dua UUID v4), DB hanya menyimpan SHA-256; token dikirim lewat HTTPS. |
| Guru lain melihat/mengatur kelas | Setiap RPC guru memeriksa `host_id = auth.uid()`. |
| Kebocoran kunci rahasia | Klien hanya memegang URL + publishable key. Tidak ada service role key di kode. |

Catatan Supabase Advisor: peringatan "RLS enabled, no policy" pada `room_players`, `player_questions`, `answers` dan "fungsi SECURITY DEFINER dapat dieksekusi anon" **disengaja**: tabel itu memang tertutup untuk klien dan hanya diakses lewat RPC.

## 7. Keputusan yang Sengaja Ditunda

- Posisi karakter siswa lain di dunia (butuh Realtime; tidak penting untuk tujuan produktivitas guru).
- Impor soal dari CSV/Excel (format teks sudah cukup cepat dan mudah dijelaskan).
- Lebih dari satu dunia petualangan.
