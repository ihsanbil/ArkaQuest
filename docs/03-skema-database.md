# 03 — Skema Database & Kontrak Realtime

Implementasi lengkap: [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql)
(sudah diuji pada Postgres 16 dengan stub `auth` ala Supabase — lihat §6).

## 1. ERD

```
auth.users ─┬─< quiz_sets ──< questions
            │        │             │
            │        └──< rooms >──┘ (quiz_set_id)
            │   (host_id)  │
            └──< room_players >── rooms
                     │
                     ├──< player_gates >── questions      (1 baris per pemain per gate)
                     └──< answers      >── questions      (log append-only)
```

## 2. Tabel

| Tabel | Kolom kunci | Keterangan |
|---|---|---|
| `quiz_sets` | `owner_id`, `title`, `is_public` | Paket kuis milik guru. |
| `questions` | `quiz_set_id`, `position`, `prompt`, `choices jsonb[2..4]`, `correct_index`, `time_limit_s`, `points`, `media_url` | **Tidak dapat dibaca pemain.** Constraint memastikan `correct_index` berada dalam rentang pilihan. |
| `rooms` | `pin (6 digit)`, `host_id`, `quiz_set_id`, `level_id`, `status`, `gate_count`, `settings`, `started_at`, `ends_at` | PIN unik hanya untuk room yang belum `finished` (partial unique index) → PIN bisa didaur ulang. |
| `room_players` | `room_id`, `user_id`, `nickname`, `avatar`, `score`, `streak`, `correct_count`, `gates_solved`, `cooldown_until`, `finished_at`, `finish_rank` | Nickname unik per room (case-insensitive). Ditulis **hanya** oleh RPC. |
| `player_gates` | PK `(player_id, gate_index)`, `question_id`, `choice_order smallint[]`, `opened_at`, `attempts`, `solved_at` | Menyimpan soal yang ditugaskan, urutan pilihan acak per pemain, dan jam mulai menjawab versi server. |
| `answers` | `room_id`, `player_id`, `question_id`, `attempt_no`, `choice_index` (asli), `is_correct`, `response_ms`, `points_awarded` | Bahan laporan guru: akurasi per soal, distraktor paling sering dipilih. |

`rooms.settings` (JSON):

| Kunci | Default | Arti |
|---|---|---|
| `shuffle_questions` | `false` | Urutan soal diacak per pemain (deterministik via `md5(player_id‖question_id)`). |
| `shuffle_choices` | `true` | Urutan pilihan diacak per pemain. |
| `allow_late_join` | `true` | Boleh bergabung saat room sudah `playing`. |
| `duration_s` | `900` | Batas waktu permainan. |
| `reveal_after_wrong` | `true` | Tampilkan jawaban benar setelah 2× salah pada gate yang sama. |

## 3. Model Autentikasi

| Peran | Cara masuk | Pembeda di JWT |
|---|---|---|
| Guru / host | Email magic link atau Google OAuth | `is_anonymous = false` |
| Pemain | **Supabase Anonymous Sign-in** otomatis saat membuka `/` | `is_anonymous = true` |

Keuntungan: setiap pemain punya `auth.uid()` sungguhan sehingga RLS bekerja, *rejoin* setelah refresh otomatis (sesi tersimpan di `localStorage`), tanpa formulir pendaftaran. Aktifkan *Anonymous Sign-ins* + CAPTCHA (Turnstile) di dashboard Supabase untuk mencegah penyalahgunaan.

## 4. RLS & Hak Akses (ringkas)

| Tabel | Pemain (anonim) | Host |
|---|---|---|
| `quiz_sets` / `questions` | ✗ tidak ada akses | CRUD milik sendiri, baca kuis publik |
| `rooms` | baca room tempat ia bergabung | baca/hapus miliknya; ubah hanya `level_id`, `settings`, `is_locked` |
| `room_players` | baca sesama anggota room (leaderboard) | baca pemain di room-nya |
| `player_gates`, `answers` | baca milik sendiri | baca semua di room-nya |
| Tulis ke tabel gameplay | ✗ (privilege dicabut) — hanya via RPC | ✗ — hanya via RPC |

## 5. Kontrak RPC

Dipanggil dengan `supabase.rpc(name, args)`. Error dikembalikan sebagai kode string di `message` agar mudah dipetakan ke teks UI.

| RPC | Pemanggil | Masukan | Keluaran | Error utama |
|---|---|---|---|---|
| `create_room` | host | `p_quiz_set_id, p_gate_count?, p_level_id?, p_settings?` | baris `rooms` (termasuk PIN) | `HOST_AUTH_REQUIRED`, `QUIZ_NOT_FOUND`, `QUIZ_EMPTY` |
| `start_room` | host | `p_room_id, p_countdown_s=3` | baris `rooms` | `ROOM_NOT_STARTABLE` |
| `end_room` | host | `p_room_id` | baris `rooms` | `ROOM_NOT_FOUND` |
| `kick_player` | host | `p_player_id` | — | `PLAYER_NOT_FOUND` |
| `join_room` | pemain | `p_pin, p_nickname, p_avatar` | baris `room_players` | `ROOM_NOT_FOUND`, `ROOM_LOCKED`, `ROOM_ALREADY_STARTED`, `NICKNAME_TAKEN`, `NICKNAME_INVALID`, `PLAYER_KICKED` |
| `open_gate` | pemain | `p_room_id, p_gate_index` | `{question_id, prompt, choices[], media_url, time_limit_s, attempt, opened_at}` — **tanpa kunci** | `ROOM_NOT_PLAYING`, `GATE_OUT_OF_ORDER`, `COOLDOWN` (detail = waktu selesai), `GATE_ALREADY_SOLVED` |
| `submit_answer` | pemain | `p_room_id, p_gate_index, p_choice_index` (indeks tampilan) | `{is_correct, points_awarded, total_score, streak, attempt, response_ms, cooldown_until, reveal_index}` | `GATE_NOT_OPEN`, `CHOICE_INVALID` |
| `reach_finish` | pemain | `p_room_id` | `{rank, bonus, total_score, already_finished}` | `GATES_INCOMPLETE` |

Catatan desain:
- **Gate harus berurutan** (`p_gate_index = gates_solved`) — mencegah melompati soal dan menyederhanakan validasi finis.
- **Waktu respons dihitung server** dari `opened_at`; toleransi latensi 1,5 detik di atas `time_limit_s`.
- **`opened_at` di-null-kan setelah setiap jawaban**, sehingga satu pembukaan soal = satu percobaan; percobaan ulang wajib `open_gate` lagi (dan melewati cooldown).
- **Peringkat finis** diberikan dengan mengunci baris `rooms` (`FOR UPDATE`) → tidak mungkin ada dua juara 1.
- Room otomatis `finished` ketika semua pemain aktif sudah finis. Untuk room yang melewati `ends_at`, dashboard host memanggil `end_room` (fase lanjutan: job `pg_cron` tiap menit).

## 6. Kanal Realtime

Satu kanal per room: `room:{roomId}`.

| Fitur Supabase | Isi | Frekuensi | Persisten? |
|---|---|---|---|
| **Presence** | `{playerId, nickname, avatar, online}` | saat join/leave | tidak |
| **Broadcast** `event: 'pos'` | posisi avatar terkuantisasi (lihat di bawah) | 8 Hz saat bergerak, 1 Hz saat diam | tidak |
| **Broadcast** `event: 'emote'` | `{playerId, kind: 'jump' \| 'gate_open' \| 'fall' \| 'finish'}` | per kejadian | tidak |
| **Postgres Changes** `rooms` (filter `id=eq.{roomId}`) | perubahan status room | jarang | ya |
| **Postgres Changes** `room_players` (filter `room_id=eq.{roomId}`) | skor, gates_solved, finish | per jawaban | ya |

Payload posisi (dikemas sebagai array pendek agar hemat byte):

```ts
// [playerIdx, x*100, y*100, z*100, yaw*100, anim, seq]
type PosPacket = [number, number, number, number, number, 0 | 1 | 2 | 3, number];
// anim: 0 idle · 1 run · 2 jump · 3 fall ; seq untuk membuang paket basi
```

`playerIdx` adalah indeks kecil dari daftar Presence (bukan UUID 36 karakter). Penerima menyimpan 2–3 snapshot terakhir dan merender **100 ms di belakang waktu nyata** dengan interpolasi linier (+ ekstrapolasi maks. 200 ms jika paket terlambat).

**Anggaran pesan** (30 pemain, 8 Hz, ~50 % sedang bergerak): ±120 pesan masuk/detik, tiap pesan di-*fan-out* ke 29 klien. Periksa kuota *Realtime messages per second* sesuai paket Supabase yang dipakai; turunkan ke 5 Hz atau aktifkan *area of interest* (hanya kirim ke pemain dalam radius ±40 m — fog menyembunyikan sisanya) bila mendekati batas. Kegagalan realtime **tidak** memengaruhi skor, karena skor lewat RPC.

## 7. Cara Menjalankan & Menguji Migrasi

```bash
supabase init && supabase start            # stack lokal (Docker)
supabase db reset                          # menerapkan supabase/migrations/*
supabase gen types typescript --local > src/types/database.ts
```

Migrasi ini telah diverifikasi dengan skenario berikut (host + 2 pemain anonim): pemain tidak bisa membaca `questions` atau room sebelum bergabung; nickname ganda ditolak (case-insensitive, spasi dirapikan); `open_gate` ditolak sebelum mulai, di luar urutan, dan saat cooldown; `UPDATE` skor langsung ditolak; percobaan ke-2 mendapat 50 % poin; streak bertambah; `reach_finish` ditolak bila gate belum lengkap; peringkat & bonus finis benar; pemain lain tidak melihat jawaban/gate milik pemain lain; host melihat semua jawaban. Fase berikutnya: pindahkan skenario ini ke `supabase/tests/*.sql` (pgTAP) agar jalan di CI.
