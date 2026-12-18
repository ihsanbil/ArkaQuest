# 03 — Skema Database, RPC & Strategi Jaringan (Supabase Free)

Implementasi: [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql).
Sudah diuji pada Postgres 16 dengan stub `auth` ala Supabase (§7).

## 1. Dua Batas Paket Gratis yang Membentuk Desain

Angka dari dokumentasi resmi Supabase:

1. **Realtime Free: 100 pesan/detik per proyek.** Yang dihitung adalah setiap pesan yang dikirim **dan setiap pesan yang diterima** oleh klien. Broadcast dari 1 pemain ke room berisi 30 orang = ±31 pesan. Rancangan awal (posisi 30 pemain × 8 Hz) menghasilkan ±7.000 pesan/detik, 70× di atas batas.
2. **Login anonim Supabase: 30 permintaan/jam per IP.** Satu kelas yang memakai satu Wi-Fi sekolah tampil sebagai satu IP, sehingga siswa ke-31 akan gagal masuk.

**Konsekuensi desain:**
- Pemain **tidak memakai Supabase Auth**. `join_room` (dipanggil dengan publishable key) memberi *player token* acak 64 karakter heksadesimal. Token disimpan di `localStorage` perangkat; DB hanya menyimpan **hash SHA-256**-nya.
- Skor, status room, dan leaderboard diambil lewat **polling HTTP** `get_room_state` setiap ±3 detik. Polling ini tidak memakai kuota Realtime.
- Realtime hanya dipakai untuk efek kosmetik "arwah cahaya" pemain lain, lewat **relay host** dengan anggaran pesan terukur (§6).

## 2. ERD

```
auth.users (guru) ─< quiz_sets ─< questions
        │                │            │
        └──────────< rooms >──────────┘
                     │
                room_players (token_hash)
                     ├─< player_gates >── questions   (1 baris per pemain per gate)
                     └─< answers      >── questions   (log append-only)
```

## 3. Tabel

| Tabel | Kolom kunci | Keterangan |
|---|---|---|
| `quiz_sets` | `owner_id`, `title`, `subject`, `grade_level` | Paket kuis milik guru. |
| `questions` | `quiz_set_id`, `position`, `prompt`, `choices jsonb[2..4]`, `correct_index`, `time_limit_s`, `points` | Hanya pemilik yang bisa membaca. Constraint menjamin `correct_index` berada di rentang pilihan. |
| `rooms` | `pin`, `host_id`, `quiz_set_id`, `level_id`, `status`, `gate_count`, `settings`, `started_at`, `ends_at` | PIN 6 digit unik di antara room yang belum `finished`. |
| `room_players` | `room_id`, `token_hash`, `nickname`, `avatar`, `score`, `streak`, `correct_count`, `gates_solved`, `cooldown_until`, `finished_at`, `finish_rank`, `is_kicked` | Nickname unik per room (tidak peka huruf besar/kecil). Hanya ditulis oleh RPC. |
| `player_gates` | PK `(player_id, gate_index)`, `question_id`, `choice_order`, `opened_at`, `attempts`, `solved_at` | Soal yang ditugaskan, urutan pilihan acak per pemain, dan jam mulai versi server. |
| `answers` | `player_id`, `question_id`, `attempt_no`, `choice_index` (asli), `is_correct`, `response_ms`, `points_awarded` | Bahan laporan guru. |

`rooms.settings`:

| Kunci | Default | Arti |
|---|---|---|
| `shuffle_questions` | `false` | Urutan soal diacak per pemain. |
| `shuffle_choices` | `true` | Urutan pilihan diacak per pemain. |
| `allow_late_join` | `true` | Boleh bergabung setelah room dimulai. |
| `duration_s` | `900` | Durasi permainan (60–3600). |
| `reveal_after_wrong` | `true` | Tampilkan jawaban benar setelah 2× salah. |
| `max_players` | `40` | Maksimal 60. |

## 4. Hak Akses

| Pihak | Cara masuk | Boleh |
|---|---|---|
| Pemain | Tanpa login (role `anon`) + player token | **Hanya** memanggil RPC pemain. Tidak bisa membaca tabel apa pun secara langsung. |
| Guru | Email + password (role `authenticated`, bukan anonim) | CRUD kuis & soal miliknya; baca room/pemain/jawaban di room miliknya; ubah `settings`/`is_locked`/`level_id`; RPC guru. |

Semua tabel memakai RLS. Hak `INSERT/UPDATE/DELETE` pada tabel gameplay dicabut, sehingga skor hanya berubah lewat fungsi `SECURITY DEFINER`.

## 5. Kontrak RPC

Error dikembalikan sebagai kode string di `message`, dipetakan ke teks UI di klien.

**Guru** (`authenticated`)

| RPC | Masukan | Keluaran | Error |
|---|---|---|---|
| `create_room` | `p_quiz_set_id, p_gate_count?, p_level_id?, p_settings?` | baris `rooms` (+PIN) | `HOST_AUTH_REQUIRED`, `QUIZ_NOT_FOUND`, `QUIZ_EMPTY` |
| `start_room` | `p_room_id, p_countdown_s=3` | baris `rooms` | `ROOM_NOT_STARTABLE` |
| `end_room` | `p_room_id` | baris `rooms` | `ROOM_NOT_FOUND` |
| `kick_player` | `p_player_id` | — | `PLAYER_NOT_FOUND` |
| `room_report` | `p_room_id` | per soal: `players_answered, first_try_correct, total_attempts, avg_response_ms, choice_counts` | — |

**Pemain** (`anon`)

| RPC | Masukan | Keluaran | Error |
|---|---|---|---|
| `join_room` | `p_pin, p_nickname, p_avatar?, p_rejoin_token?` | `{player_id, room_id, nickname, token, rejoined}` | `ROOM_NOT_FOUND`, `ROOM_LOCKED`, `ROOM_FULL`, `ROOM_ALREADY_STARTED`, `NICKNAME_TAKEN`, `NICKNAME_INVALID`, `PLAYER_KICKED` |
| `get_room_state` | `p_token` | `{server_now, room{…}, me{…}, players[…]}` | `INVALID_TOKEN` |
| `open_gate` | `p_token, p_gate_index` | `{question_id, prompt, choices[], time_limit_s, attempt, opened_at}` — **tanpa kunci** | `ROOM_NOT_PLAYING`, `GATE_OUT_OF_ORDER`, `COOLDOWN`, `GATE_ALREADY_SOLVED` |
| `submit_answer` | `p_token, p_gate_index, p_choice_index` (indeks tampilan) | `{is_correct, points_awarded, total_score, streak, attempt, response_ms, cooldown_until, reveal_index}` | `GATE_NOT_OPEN`, `CHOICE_INVALID` |
| `reach_finish` | `p_token` | `{rank, bonus, total_score, already_finished}` | `GATES_INCOMPLETE` |
| `ping` | — | `now()` | — (dipakai keepalive) |

Catatan desain:
- **Gate wajib berurutan** (`p_gate_index = gates_solved`), sehingga finis hanya mungkin setelah semua soal dijawab benar.
- **Waktu respons dihitung server** dari `opened_at`, dengan toleransi latensi 1,5 detik.
- **`opened_at` dikosongkan setelah setiap jawaban**: satu pembukaan soal = satu percobaan.
- **Peringkat finis** dihitung sambil mengunci baris `rooms`, jadi tidak mungkin ada dua juara 1.
- `server_now` di `get_room_state` dipakai klien untuk menyamakan jam (countdown, platform bergerak).
- Token pemain adalah *bearer secret*: siapa pun yang memegangnya bisa bermain sebagai pemain itu. Karena itu token hanya disimpan di perangkat, dan DB hanya menyimpan hash-nya.

## 6. Anggaran Jaringan (30 pemain, 1 room)

| Jalur | Mekanisme | Beban |
|---|---|---|
| Status, skor, leaderboard, lobi | Polling `get_room_state` tiap 3 dtk (dihentikan saat tab tersembunyi) | ±10 req/dtk HTTP, **0 pesan Realtime** |
| Jawab soal | RPC `open_gate` / `submit_answer` | per kejadian |
| Layar guru (monitor) | Query `room_players` tiap 2 dtk | 0,5 req/dtk |
| **Arwah cahaya** (posisi pemain lain, opsional) | Pemain → kanal `room:{id}:up` (hanya host yang subscribe), host → kanal `room:{id}:down` berisi snapshot gabungan | lihat rumus di bawah |

**Rumus relay host** (periode kirim *T* detik, *N* pemain):

```
naik  : N/T terkirim + N/T diterima host  = 2N/T
turun : 1/T terkirim + N/T diterima       = (N+1)/T
total ≈ (3N + 1) / T pesan/detik
N = 30, T = 2 dtk → ±46 pesan/dtk   (< 100, aman)
N = 40, T = 2 dtk → ±61 pesan/dtk
```

Klien menyetel `T = max(2, ceil((3N + 1) / 60))` detik agar tetap di bawah ±60 pesan/detik (menyisakan ruang). Karena data datang tiap 2 detik, pemain lain ditampilkan sebagai **bola cahaya semi-transparan** yang meluncur halus di sepanjang lintasan (interpolasi + ekstrapolasi mengikuti jalur level), bukan avatar yang harus presisi. Visual ini sesuai dengan filosofi "cahaya Arka" dan toleran terhadap lag. Jika layar guru tertutup, relay berhenti dan permainan tetap berjalan normal.

Format snapshot turun (array, hemat byte): `[[idx, x*10, z*10, gate], ...]`.

## 7. Menjalankan & Menguji

```bash
# Supabase Dashboard → SQL Editor → tempel 0001_init.sql → Run
# atau dengan CLI:
supabase link --project-ref <ref> && supabase db push
```

Pengaturan dashboard:
- **Authentication → Sign In / Providers → Email**: aktifkan, **matikan "Confirm email"**.
- Anonymous sign-ins: **biarkan nonaktif** (tidak dipakai).

Skenario yang sudah lolos uji (host, host lain, dan 2 pemain tanpa login):
- **Akses pemain:** tidak bisa membaca `questions`/`room_players` atau memanggil RPC guru maupun helper internal.
- **Isolasi guru:** host lain tidak melihat room/kuis milik orang lain.
- **Join & rejoin:** nickname ganda ditolak (tidak peka huruf besar/kecil, spasi dirapikan); `ROOM_FULL` saat batas tercapai; rejoin dengan token lama berhasil; token palsu dan PIN salah ditolak.
- **Membuka gate:** ditolak sebelum mulai, di luar urutan, dan saat cooldown.
- **Menjawab:** jawaban tanpa gate terbuka ditolak; pilihan di luar rentang ditolak; percobaan ke-2 mendapat 50 % poin; streak bertambah.
- **Finis:** ditolak bila gate belum lengkap; peringkat & bonus benar; finis ganda tidak menambah bonus.
- **Laporan & kick:** laporan guru menghitung sebaran pilihan dengan benar; pemain yang di-kick tidak bisa membaca state atau rejoin.
- **Penyimpanan token:** token mentah tidak tersimpan di DB.
