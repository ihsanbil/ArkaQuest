# 03 — Skema Database, RPC & Strategi Jaringan (Supabase Free)

Implementasi: [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql) (sudah diterapkan ke proyek Supabase; perubahan berikutnya wajib lewat file migrasi baru).
Diuji pada Postgres 16 dengan stub `auth` ala Supabase dan uji browser end-to-end (§7).

## 1. Dua Batas Paket Gratis yang Membentuk Desain

1. **Realtime Free: 100 pesan/detik per proyek**, dihitung dari setiap pesan yang dikirim **dan** diterima klien. Satu siaran ke kelas berisi 30 siswa sudah ±31 pesan.
2. **Login anonim Supabase: 30 permintaan/jam per IP.** Satu kelas di satu Wi-Fi sekolah tampil sebagai satu IP, sehingga siswa ke-31 akan gagal.

**Konsekuensi desain:**
- Siswa **tidak memakai Supabase Auth**. `join_room` (dipanggil dengan publishable key) memberi *player token* acak 64 karakter heksa. Token disimpan di `localStorage`; DB hanya menyimpan **hash SHA-256**-nya.
- Status kelas, poin, peringkat (siswa) dan monitor (guru) diambil lewat **polling HTTP** tiap 3 detik. **Realtime tidak dipakai sama sekali.**

## 2. Relasi

```
auth.users (guru)
  ├─< quiz_sets ─< questions (3 pilihan + kunci + fakta)
  └─< rooms (PIN, status, durasi) ─< room_players (hash token, poin, progres)
                                        ├─< player_questions (soal per siswa, urutan pilihan acak)
                                        └─< answers (log jawaban, untuk statistik)
```

## 3. Tabel

| Tabel | Kolom penting | Catatan |
|---|---|---|
| `quiz_sets` | `owner_id`, `title` (≤ 60) | Kuis milik guru. |
| `questions` | `position` 0–11, `prompt` (≤ 160), `choices` (array 3), `correct_index` 0–2, `fakta` (≤ 300) | Hanya pemilik yang bisa membaca (RLS). |
| `rooms` | `pin` 6 digit (unik di antara room belum selesai), `question_count` 8–12, `duration_s` 120–3600, `status` lobby/playing/finished, `is_locked`, `started_at`, `ends_at` | `title` disalin dari kuis saat kelas dibuka. |
| `room_players` | `token_hash`, `nickname` (unik per room, tidak peka huruf besar), `score`, `streak`, `solved`, `first_try`, `wrong_count`, `cooldown_until`, `finished_at`, `finish_rank`, `is_kicked`, `last_seen` | Maks. 60 siswa per room. |
| `player_questions` | `(player_id, idx)`, `question_id`, `choice_order` (urutan tampilan → indeks asli), `attempts`, `solved_at`, `points` | Dibuat saat siswa membuka soal. |
| `answers` | `idx`, `attempt_no`, `choice_index` (indeks **asli**), `is_correct`, `response_ms`, `points` | Append-only; sumber statistik per soal. |

## 4. Hak Akses

- RLS aktif di semua tabel.
- `select` untuk `authenticated` hanya pada `quiz_sets`, `questions`, `rooms` milik sendiri; `delete` hanya pada `quiz_sets` milik sendiri.
- Semua `insert/update` dicabut dari `anon` dan `authenticated`. Tulis hanya lewat RPC.
- `room_players`, `player_questions`, `answers` **tanpa policy**: tertutup total untuk klien.

**Catatan Supabase Advisor** (disengaja, bukan celah):
- *"RLS Enabled No Policy"* pada tiga tabel di atas: memang hanya boleh diakses lewat RPC.
- *"SECURITY DEFINER function executable by anon/authenticated"*: RPC siswa memang dipanggil tanpa login; setiap fungsi memvalidasi token atau `auth.uid()` di dalamnya.

## 5. Kontrak RPC

Semua fungsi: `security definer`, `set search_path = ''`, `grant execute` eksplisit, error berupa kode string (diterjemahkan oleh `pesanGalat()` di `src/lib/supabase.ts`).

### Guru (`authenticated`, memeriksa `host_id = auth.uid()`)

| RPC | Masukan | Keluaran / efek |
|---|---|---|
| `save_quiz` | `p_id` (null = baru), `p_title`, `p_questions` jsonb `[{prompt, choices[3], correct_index, fakta}]` | `uuid`; 8–12 soal (`QUIZ_SIZE`) |
| `create_room` | `p_quiz_set_id`, `p_duration_s` | baris `rooms` (PIN acak unik) |
| `start_room` | `p_room_id`, `p_countdown_s` (5) | `started_at = now() + hitung mundur`, `ends_at = started_at + durasi` |
| `end_room` | `p_room_id` | status `finished` |
| `set_room_lock` | `p_room_id`, `p_locked` | menolak siswa baru (`ROOM_LOCKED`) |
| `kick_player` | `p_player_id` | siswa ditandai `is_kicked`; kelas otomatis selesai bila semua siswa tersisa sudah finis |
| `room_monitor` | `p_room_id` | `{server_now, room, players[] (urut poin, dengan attempts per soal), questions[] (prompt, choices, correct_index, answered, first_try, wrong, choice_counts[3])}` |

### Siswa (`anon`, memakai token)

| RPC | Masukan | Keluaran |
|---|---|---|
| `join_room` | `p_pin`, `p_nickname`, `p_character`, `p_rejoin_token` | `{room_id, player_id, nickname, token}`; token lama yang valid untuk room itu dipakai ulang |
| `get_room_state` | `p_token` | `{server_now, room{id,pin,title,status,question_count,started_at,ends_at}, me{player_id,nickname,score,solved,finished_at,finish_rank}, players[]}`; memperbarui `last_seen` |
| `get_question` | `p_token`, `p_idx` | `{idx, prompt, choices (urutan acak per siswa), attempts, solved}`, **tanpa kunci**; hanya `idx ≤ solved + 1` (prefetch satu soal) |
| `submit_answer` | `p_token`, `p_idx`, `p_choice` (indeks tampilan) | `{correct, points, score, streak, attempt, reveal, fakta}`; `reveal` = indeks tampilan jawaban benar bila benar atau setelah 2 kali salah |
| `reach_finish` | `p_token` | `{rank, bonus, score}`; idempoten |
| `ping` | — | untuk keepalive GitHub Actions |

**Migrasi 0002 (`0002_game_mode.sql`):** kolom `rooms.game_mode` (`petualangan` bawaan) dan RPC guru `set_room_mode(p_room_id, p_game_mode)` selama lobi; `get_room_state` ikut mengirim `room.game_mode`. Mode `petualangan` = Pulau Arka.

**Migrasi 0003 (`0003_pulau_skill.sql`): energi, skill, monster, serangan antar siswa**

- `rooms.attacks_enabled` (sakelar guru), `room_players.energy` (0–5), `shield`, `boost`, `torch_idx`, `duel_at`, `attack_at`, `pos_x`, `pos_z`.
- Tabel `attacks` (`attacker_id`, `target_id`, `idx` soal lama milik target, `status` pending/blocked/hit/shielded/fizzled, `points`, `seen_at`, `resolved_at`). RLS aktif tanpa policy.

| RPC (siswa, token) | Masukan | Keluaran / aturan |
|---|---|---|
| `poll_room` | `p_token`, `p_x`, `p_z` | Pengganti `get_room_state`: + `me.energy/shield/boost`, `room.attacks_enabled`, `players[].character/x/z/busy`, `incoming` (monster yang mengincar saya: soal lama dalam urutan tampilan saya, `expires_at`), `news` (hasil serangan 30 detik terakhir yang melibatkan saya). Menyimpan posisi & menyelesaikan serangan kedaluwarsa. |
| `submit_answer` | sama | + `energy` (+1 bila benar), `boosted` (Semangat: poin ×2 lalu padam) |
| `use_skill` | `p_skill` = `obor` / `tameng` / `semangat` | Biaya 1 / 1 / 2. Obor: `hapus` = indeks tampilan satu pilihan salah di soal yang sedang dikerjakan, sekali per soal. |
| `duel_monster` | `p_idx` (soal yang sudah benar), `p_choice` | `{correct, energy, kunci}`; benar → energi +1 paling cepat sekali per 15 detik. Poin tidak berubah. |
| `send_monster` | `p_target` | Syarat: kelas berjalan, serangan aktif, energi ≥ 2, jeda 20 detik, target poinnya lebih tinggi, belum finis, solved ≥ 1, tidak sedang diserang. Tameng target → `shielded`. |
| `defend_attack` | `p_attack_id`, `p_choice` | Benar dalam 12 detik sejak terlihat → `blocked`; selain itu → `hit` (40 poin atau sisa poin target pindah ke penyerang). |
| `set_room_attacks` (guru) | `p_room_id`, `p_enabled` | Sakelar serangan antar siswa. |

`room_monitor` ikut mengirim `players[].energy/x/z` dan `attacks[]` (12 terakhir) untuk peta kelas & kabar serangan.

**Aturan waktu serangan:** terlihat target > 12 detik dan belum ditangkis → `hit`; tidak pernah terlihat 20 detik (target menutup tab) → `fizzled`. Diselesaikan oleh `resolve_attacks` pada polling berikutnya (siswa mana pun atau monitor guru), dengan *advisory lock* per room supaya hanya satu transaksi yang menyelesaikan.

**Urutan kunci (cegah deadlock):** baris `attacks` selalu dikunci sebelum baris `room_players` (`player_id_from_token` mengambil id tanpa mengunci).

Kode error baru: `ENERGY_LOW`, `SKILL_INVALID`, `SKILL_ACTIVE`, `ATTACKS_OFF`, `ATTACK_INVALID`, `TARGET_BUSY`, `ATTACK_GONE`.

Kode error: `ROOM_NOT_FOUND`, `ROOM_LOCKED`, `ROOM_FULL`, `ROOM_NOT_PLAYING`, `ROOM_NOT_STARTABLE`, `NICKNAME_INVALID`, `NICKNAME_TAKEN`, `INVALID_TOKEN`, `PLAYER_KICKED`, `PLAYER_NOT_FOUND`, `QUESTION_OUT_OF_ORDER`, `QUESTION_NOT_OPEN`, `CHOICE_INVALID`, `COOLDOWN`, `QUESTIONS_INCOMPLETE`, `QUIZ_NOT_FOUND`, `QUIZ_SIZE`, `HOST_AUTH_REQUIRED`.

Room yang `ends_at`-nya lewat ditutup otomatis (`close_if_expired`) saat RPC berikutnya dipanggil, jadi tidak perlu cron.

## 6. Anggaran Jaringan (30 siswa, 1 kelas)

| Jalur | Mekanisme | Beban |
|---|---|---|
| Status kelas siswa | `poll_room` tiap 3 dtk (dengan posisi) | ±10 permintaan/dtk, 1 UPDATE baris siswa per permintaan |
| Skill, duel, serangan | `use_skill`, `duel_monster`, `send_monster`, `defend_attack` per kejadian | < 1 permintaan/dtk |
| Monitor guru | `room_monitor` tiap 3 dtk | ±0,3 permintaan/dtk |
| Soal & jawaban | `get_question`, `submit_answer` per kejadian | rata-rata < 2 permintaan/dtk |
| Realtime | tidak dipakai | **0 pesan** |

Semua permintaan adalah HTTP ke PostgREST, yang di paket Free tidak dibatasi per detik seperti Realtime. Data per respons kecil (≤ beberapa KB).

## 7. Menjalankan & Menguji

```bash
# Supabase Dashboard → SQL Editor → tempel 0001_init.sql → Run
# atau dengan CLI:
supabase link --project-ref <ref> && supabase db push
```

Pengaturan dashboard:
- **Authentication → Sign In / Providers → Email**: aktif, **matikan "Confirm email"**.
- Anonymous sign-ins: biarkan nonaktif (tidak dipakai).

Skenario SQL yang lolos uji (Postgres lokal, guru + guru lain + 2 siswa):
- Siswa tidak bisa membaca `questions`/`room_players` atau memanggil RPC guru.
- Guru lain tidak melihat kuis/room milik orang lain.
- Join & rejoin: nickname ganda ditolak; room terkunci ditolak; token palsu/PIN salah ditolak; rejoin dengan token lama berhasil.
- Soal: ditolak sebelum Mulai dan di luar urutan; pilihan diacak per siswa; kunci tidak ada di respons.
- Jawab: jeda 2 detik setelah salah; percobaan ke-2 mendapat 50 %; streak menambah bonus; `reveal` muncul setelah 2 kali salah.
- Finis: ditolak bila soal belum lengkap; urutan & bonus benar; finis ganda tidak menambah bonus.
- Kick: siswa yang dikeluarkan tidak bisa membaca state; kelas selesai otomatis bila semua sisa siswa sudah finis.
- **0003 (1 guru + 3 siswa):** energi bertambah saat benar; skill ditolak bila energi kurang (`ENERGY_LOW`) atau masih aktif (`SKILL_ACTIVE`); Obor selalu menunjuk pilihan salah dan sekali per soal; duel memberi energi sekali per 15 detik dan menolak soal yang belum dijawab; serangan ke tameng → `shielded`; ke poin lebih rendah → `ATTACK_INVALID`; target ganda → `TARGET_BUSY`; tangkis salah → 40 poin pindah; tangkis benar → `blocked`; terlihat > 12 detik → `hit` lewat polling; tak terlihat 20 detik → `fizzled`; Semangat → poin ×2; sakelar guru → `ATTACKS_OFF`; `anon` tidak bisa memanggil helper (`attack_hit`, `resolve_attacks`) atau membaca tabel `attacks`.

Uji browser end-to-end (Playwright, 1 guru + 2 siswa): guru membuat kuis dari contoh, membuka kelas, siswa bergabung dengan PIN, portal tertahan sebelum Mulai, kedua siswa berangkat bersama, monitor menampilkan peringkat/progres/statistik, siswa pertama finis dengan bonus 300, guru mengakhiri kelas, siswa kedua melihat "Kelas berakhir", podium dan CSV terunduh. Tanpa error konsol.
