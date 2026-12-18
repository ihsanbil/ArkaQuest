-- =============================================================================
-- ArkaQuest: mode kelas live (Supabase Free / Postgres 15+)
--
-- Alur: guru membuat kuis → membuka room (PIN 6 digit) → siswa bergabung
-- dengan PIN + nama → guru menekan Mulai → siswa menjawab soal sebagai
-- tantangan di Lembah Pahlawan → monitor guru menampilkan poin & progres live.
--
-- Prinsip:
--  1. Siswa TIDAK pernah membaca kunci jawaban dan TIDAK menulis skor langsung.
--     Semua gameplay lewat RPC SECURITY DEFINER di bawah.
--  2. Siswa TIDAK memakai Supabase Auth (login anonim dibatasi 30/jam per IP,
--     padahal satu kelas = satu IP). join_room memberi "player token" acak;
--     server hanya menyimpan hash SHA-256-nya.
--  3. Guru memakai Supabase Auth email + password (konfirmasi email dimatikan).
--  4. Tanpa Realtime: siswa & monitor guru memakai polling HTTP (±3 detik).
--  5. Tanpa ekstensi tambahan: gen_random_uuid() dan sha256() bawaan Postgres.
--
-- Urutan tantangan = urutan soal (indeks 0..n-1), lihat docs/02-gdd.md §6:
--   0 Gerbang Keberanian · 1 Simpang Tiga · 2–3 Jembatan · 4 Gerbang Kejujuran
--   · 5.. Penjaga Candi
-- =============================================================================

create type public.room_status as enum ('lobby', 'playing', 'finished');

-- -----------------------------------------------------------------------------
-- Tabel
-- -----------------------------------------------------------------------------

-- Kuis milik guru.
create table public.quiz_sets (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 60),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index quiz_sets_owner_idx on public.quiz_sets (owner_id);

-- Soal: tepat 3 pilihan (Simpang Tiga & Jembatan punya 3 lajur). Hanya pemilik yang membaca kunci.
create table public.questions (
  id             uuid primary key default gen_random_uuid(),
  quiz_set_id    uuid not null references public.quiz_sets (id) on delete cascade,
  position       smallint not null check (position between 0 and 11),
  prompt         text not null check (char_length(prompt) between 1 and 160),
  choices        jsonb not null check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) = 3),
  correct_index  smallint not null check (correct_index between 0 and 2),
  fakta          text not null default '' check (char_length(fakta) <= 300),
  unique (quiz_set_id, position)
);

-- Sesi kelas. PIN unik hanya di antara room yang belum selesai.
create table public.rooms (
  id              uuid primary key default gen_random_uuid(),
  pin             text not null check (pin ~ '^[0-9]{6}$'),
  host_id         uuid not null references auth.users (id) on delete cascade,
  quiz_set_id     uuid not null references public.quiz_sets (id) on delete restrict,
  title           text not null,               -- salinan judul kuis saat room dibuat
  question_count  smallint not null check (question_count between 8 and 12),
  duration_s      integer not null default 900 check (duration_s between 120 and 3600),
  status          public.room_status not null default 'lobby',
  is_locked       boolean not null default false,
  created_at      timestamptz not null default now(),
  started_at      timestamptz,                 -- bisa di masa depan → hitung mundur di klien
  ends_at         timestamptz,
  ended_at        timestamptz
);
create unique index rooms_active_pin_uniq on public.rooms (pin) where status <> 'finished';
create index rooms_host_idx on public.rooms (host_id);
create index rooms_quiz_set_idx on public.rooms (quiz_set_id);

-- Siswa di dalam room. Identitas = hash token (token mentah hanya di perangkat siswa).
create table public.room_players (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms (id) on delete cascade,
  token_hash   bytea not null unique,
  nickname     text not null check (char_length(nickname) between 1 and 20),
  character    text not null default 'rogue' check (character ~ '^[a-z-]{1,20}$'),
  score        integer not null default 0,
  streak       smallint not null default 0,
  solved       smallint not null default 0,   -- jumlah tantangan selesai (= indeks soal berikutnya)
  first_try    smallint not null default 0,   -- benar pada percobaan pertama
  wrong_count  smallint not null default 0,
  cooldown_until timestamptz,
  finished_at  timestamptz,
  finish_rank  smallint,
  is_kicked    boolean not null default false,
  joined_at    timestamptz not null default now(),
  last_seen    timestamptz not null default now()
);
create unique index room_players_nickname_uniq on public.room_players (room_id, lower(nickname));
create index room_players_room_score_idx on public.room_players (room_id, score desc);

-- Status tiap soal per siswa. choice_order = urutan tampilan → indeks asli
-- (pilihan diacak per siswa supaya tidak bisa mencontek posisi lajur teman).
create table public.player_questions (
  player_id    uuid not null references public.room_players (id) on delete cascade,
  idx          smallint not null check (idx between 0 and 11),
  room_id      uuid not null references public.rooms (id) on delete cascade,
  question_id  uuid not null references public.questions (id) on delete cascade,
  choice_order smallint[] not null,
  opened_at    timestamptz not null default now(),
  attempts     smallint not null default 0,
  solved_at    timestamptz,
  points       integer not null default 0,
  primary key (player_id, idx)
);
create index player_questions_room_idx on public.player_questions (room_id);
create index player_questions_question_idx on public.player_questions (question_id);

-- Log jawaban (append-only) → statistik per soal untuk guru.
create table public.answers (
  id            bigint generated always as identity primary key,
  room_id       uuid not null references public.rooms (id) on delete cascade,
  player_id     uuid not null references public.room_players (id) on delete cascade,
  question_id   uuid not null references public.questions (id) on delete cascade,
  idx           smallint not null,
  attempt_no    smallint not null,
  choice_index  smallint not null,   -- indeks ASLI, bukan indeks tampilan
  is_correct    boolean not null,
  response_ms   integer not null,
  points        integer not null default 0,
  created_at    timestamptz not null default now(),
  unique (player_id, idx, attempt_no)
);
create index answers_room_question_idx on public.answers (room_id, question_id);
create index answers_question_idx on public.answers (question_id);
create index answers_player_idx on public.answers (player_id);

-- -----------------------------------------------------------------------------
-- Helper
-- -----------------------------------------------------------------------------

-- Guru = pengguna login yang BUKAN anonim.
create or replace function public.is_host_user()
returns boolean language sql stable set search_path = '' as $$
  select auth.uid() is not null
     and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

create or replace function public.hash_token(p_token text)
returns bytea language sql immutable set search_path = '' as $$
  select sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
$$;

-- Mengambil (dan mengunci) baris siswa dari token. Gagal bila token tidak valid.
create or replace function public.player_from_token(p_token text)
returns public.room_players
language plpgsql security definer set search_path = '' as $$
declare v_player public.room_players;
begin
  if p_token is null or char_length(p_token) <> 64 then
    raise exception 'INVALID_TOKEN' using errcode = '42501';
  end if;
  select * into v_player from public.room_players
   where token_hash = public.hash_token(p_token) and not is_kicked
   for update;
  if v_player.id is null then
    raise exception 'INVALID_TOKEN' using errcode = '42501';
  end if;
  return v_player;
end $$;

-- Room "sedang berjalan" = status playing, sudah lewat hitung mundur, belum lewat batas waktu.
create or replace function public.room_is_live(r public.rooms)
returns boolean language sql stable set search_path = '' as $$
  select r.status = 'playing' and now() >= r.started_at and now() <= r.ends_at
$$;

-- Menutup room yang waktunya habis (dipanggil oleh RPC polling).
create or replace function public.close_if_expired(p_room_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.rooms set status = 'finished', ended_at = ends_at
   where id = p_room_id and status = 'playing' and now() > ends_at
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger quiz_sets_touch before update on public.quiz_sets
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security: hanya guru yang membaca tabel secara langsung, dan hanya
-- miliknya. Siswa membaca semuanya lewat RPC.
-- -----------------------------------------------------------------------------
alter table public.quiz_sets        enable row level security;
alter table public.questions        enable row level security;
alter table public.rooms            enable row level security;
alter table public.room_players     enable row level security;
alter table public.player_questions enable row level security;
alter table public.answers          enable row level security;

create policy quiz_sets_owner_select on public.quiz_sets for select to authenticated
  using (owner_id = (select auth.uid()));
create policy quiz_sets_owner_delete on public.quiz_sets for delete to authenticated
  using (owner_id = (select auth.uid()));
create policy questions_owner_select on public.questions for select to authenticated
  using (exists (select 1 from public.quiz_sets q where q.id = quiz_set_id and q.owner_id = (select auth.uid())));
create policy rooms_host_select on public.rooms for select to authenticated
  using (host_id = (select auth.uid()));
-- room_players, player_questions, answers: tanpa policy = tertutup untuk semua
-- klien; guru membacanya lewat room_monitor().

-- Pertahanan berlapis: semua penulisan hanya lewat RPC.
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant delete on public.quiz_sets to authenticated;

-- -----------------------------------------------------------------------------
-- RPC: Guru
-- -----------------------------------------------------------------------------

-- Simpan kuis (baru bila p_id null, atau ganti isi kuis milik sendiri).
-- p_questions: [{prompt, choices:[a,b,c], correct_index, fakta}] sebanyak 8–12.
create or replace function public.save_quiz(p_id uuid, p_title text, p_questions jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_n  integer := jsonb_array_length(coalesce(p_questions, '[]'::jsonb));
begin
  if not public.is_host_user() then
    raise exception 'HOST_AUTH_REQUIRED' using errcode = '42501';
  end if;
  if v_n not between 8 and 12 then
    raise exception 'QUIZ_SIZE' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.quiz_sets (owner_id, title) values (auth.uid(), btrim(p_title)) returning id into v_id;
  else
    update public.quiz_sets set title = btrim(p_title) where id = v_id and owner_id = auth.uid();
    if not found then
      raise exception 'QUIZ_NOT_FOUND' using errcode = 'P0002';
    end if;
    delete from public.questions where quiz_set_id = v_id;
  end if;

  -- Bentuk tiap soal dicek oleh CHECK constraint tabel questions.
  insert into public.questions (quiz_set_id, position, prompt, choices, correct_index, fakta)
  select v_id, (e.ord - 1)::smallint, btrim(e.q ->> 'prompt'), e.q -> 'choices',
         (e.q ->> 'correct_index')::smallint, coalesce(btrim(e.q ->> 'fakta'), '')
    from jsonb_array_elements(p_questions) with ordinality as e(q, ord);
  return v_id;
end $$;

create or replace function public.create_room(p_quiz_set_id uuid, p_duration_s integer default 900)
returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare
  v_quiz public.quiz_sets;
  v_n    integer;
  v_room public.rooms;
  v_try  integer := 0;
begin
  if not public.is_host_user() then
    raise exception 'HOST_AUTH_REQUIRED' using errcode = '42501';
  end if;
  select * into v_quiz from public.quiz_sets where id = p_quiz_set_id and owner_id = auth.uid();
  if v_quiz.id is null then
    raise exception 'QUIZ_NOT_FOUND' using errcode = 'P0002';
  end if;
  select count(*) into v_n from public.questions where quiz_set_id = v_quiz.id;

  loop
    begin
      insert into public.rooms (pin, host_id, quiz_set_id, title, question_count, duration_s)
      values (lpad((floor(random() * 1000000))::int::text, 6, '0'), auth.uid(), v_quiz.id,
              v_quiz.title, v_n, least(greatest(coalesce(p_duration_s, 900), 120), 3600))
      returning * into v_room;
      return v_room;
    exception when unique_violation then
      v_try := v_try + 1;          -- PIN bentrok dengan room aktif lain → coba PIN baru
      if v_try >= 10 then raise; end if;
    end;
  end loop;
end $$;

create or replace function public.start_room(p_room_id uuid, p_countdown_s integer default 5)
returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
  v_cd   integer := least(greatest(coalesce(p_countdown_s, 5), 0), 10);
begin
  update public.rooms
     set status = 'playing',
         started_at = now() + make_interval(secs => v_cd),
         ends_at = now() + make_interval(secs => v_cd + duration_s)
   where id = p_room_id and host_id = auth.uid() and status = 'lobby'
  returning * into v_room;
  if v_room.id is null then
    raise exception 'ROOM_NOT_STARTABLE' using errcode = '42501';
  end if;
  return v_room;
end $$;

create or replace function public.end_room(p_room_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.rooms set status = 'finished', ended_at = now()
   where id = p_room_id and host_id = auth.uid() and status <> 'finished';
  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.set_room_lock(p_room_id uuid, p_locked boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.rooms set is_locked = coalesce(p_locked, false)
   where id = p_room_id and host_id = auth.uid();
  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.kick_player(p_player_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_room_id uuid;
begin
  update public.room_players p set is_kicked = true
   where p.id = p_player_id
     and exists (select 1 from public.rooms r where r.id = p.room_id and r.host_id = auth.uid())
  returning p.room_id into v_room_id;
  if v_room_id is null then
    raise exception 'PLAYER_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- Bila sisa siswa sudah selesai semua, room yang sedang berjalan ikut selesai.
  update public.rooms r set status = 'finished', ended_at = now()
   where r.id = v_room_id and r.status = 'playing'
     and exists (select 1 from public.room_players p where p.room_id = r.id and not p.is_kicked)
     and not exists (select 1 from public.room_players p
                      where p.room_id = r.id and not p.is_kicked and p.finished_at is null);
end $$;

-- Satu panggilan polling untuk layar monitor guru (±3 detik):
-- room, siswa (poin, progres, percobaan per soal), dan statistik per soal.
create or replace function public.room_monitor(p_room_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_room public.rooms;
begin
  select * into v_room from public.rooms where id = p_room_id and host_id = auth.uid();
  if v_room.id is null then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform public.close_if_expired(p_room_id);
  select * into v_room from public.rooms where id = p_room_id;

  return jsonb_build_object(
    'server_now', now(),
    'room', to_jsonb(v_room) - 'host_id',
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'nickname', p.nickname, 'character', p.character,
               'score', p.score, 'solved', p.solved, 'first_try', p.first_try,
               'wrong', p.wrong_count, 'streak', p.streak,
               'finished_at', p.finished_at, 'finish_rank', p.finish_rank,
               'last_seen', p.last_seen,
               -- jumlah percobaan per soal (indeks = urutan soal); 0 = belum dijawab
               'attempts', (select coalesce(jsonb_agg(pq.attempts order by pq.idx), '[]'::jsonb)
                              from public.player_questions pq where pq.player_id = p.id))
             order by p.score desc, p.finished_at asc nulls last, p.joined_at)
        from public.room_players p
       where p.room_id = v_room.id and not p.is_kicked), '[]'::jsonb),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'position', q.position, 'prompt', q.prompt, 'choices', q.choices,
               'correct_index', q.correct_index,
               'answered', s.answered, 'first_try', s.first_try, 'wrong', s.wrong,
               'choice_counts', s.choice_counts)
             order by q.position)
        from public.questions q
        cross join lateral (
          select count(distinct a.player_id) as answered,
                 count(*) filter (where a.attempt_no = 1 and a.is_correct) as first_try,
                 count(*) filter (where not a.is_correct) as wrong,
                 jsonb_build_array(count(*) filter (where a.choice_index = 0),
                                   count(*) filter (where a.choice_index = 1),
                                   count(*) filter (where a.choice_index = 2)) as choice_counts
            from public.answers a
           where a.room_id = v_room.id and a.question_id = q.id) s
       where q.quiz_set_id = v_room.quiz_set_id), '[]'::jsonb)
  );
end $$;

-- -----------------------------------------------------------------------------
-- RPC: Siswa (dipanggil dengan publishable key, tanpa login)
-- -----------------------------------------------------------------------------

-- Bergabung ke room. Token dikembalikan SEKALI; klien menyimpannya di localStorage.
-- p_rejoin_token: token lama untuk kembali setelah refresh/putus koneksi.
create or replace function public.join_room(
  p_pin          text,
  p_nickname     text,
  p_character    text default 'rogue',
  p_rejoin_token text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_room   public.rooms;
  v_player public.room_players;
  v_token  text;
  v_nick   text := btrim(regexp_replace(coalesce(p_nickname, ''), '\s+', ' ', 'g'));
  v_count  integer;
begin
  -- Kunci baris room: batas jumlah siswa tidak terlampaui saat banyak yang join bersamaan.
  select * into v_room from public.rooms
   where pin = btrim(p_pin) and status <> 'finished'
   for update;
  if v_room.id is null then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_rejoin_token is not null then
    select * into v_player from public.room_players
     where room_id = v_room.id and token_hash = public.hash_token(p_rejoin_token);
    if v_player.id is not null then
      if v_player.is_kicked then
        raise exception 'PLAYER_KICKED' using errcode = '42501';
      end if;
      return jsonb_build_object('room_id', v_room.id, 'player_id', v_player.id,
                                'nickname', v_player.nickname, 'token', p_rejoin_token);
    end if;
  end if;

  if char_length(v_nick) not between 1 and 20 then
    raise exception 'NICKNAME_INVALID' using errcode = '22023';
  end if;
  if v_room.is_locked then
    raise exception 'ROOM_LOCKED' using errcode = '42501';
  end if;
  select count(*) into v_count from public.room_players where room_id = v_room.id and not is_kicked;
  if v_count >= 60 then
    raise exception 'ROOM_FULL' using errcode = '42501';
  end if;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');  -- 64 heksa
  begin
    insert into public.room_players (room_id, token_hash, nickname, character)
    values (v_room.id, public.hash_token(v_token), v_nick,
            case when p_character ~ '^[a-z-]{1,20}$' then p_character else 'rogue' end)
    returning * into v_player;
  exception when unique_violation then
    raise exception 'NICKNAME_TAKEN' using errcode = '23505';
  end;

  return jsonb_build_object('room_id', v_room.id, 'player_id', v_player.id,
                            'nickname', v_player.nickname, 'token', v_token);
end $$;

-- Satu panggilan polling siswa (±3 detik): status room, data diri, papan peringkat.
-- Mencatat last_seen supaya guru tahu siapa yang masih terhubung.
create or replace function public.get_room_state(p_token text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_player public.room_players := public.player_from_token(p_token);
  v_room   public.rooms;
begin
  perform public.close_if_expired(v_player.room_id);
  update public.room_players set last_seen = now() where id = v_player.id;
  select * into v_room from public.rooms where id = v_player.room_id;

  return jsonb_build_object(
    'server_now', now(),
    'room', jsonb_build_object(
      'id', v_room.id, 'pin', v_room.pin, 'title', v_room.title, 'status', v_room.status,
      'question_count', v_room.question_count,
      'started_at', v_room.started_at, 'ends_at', v_room.ends_at),
    'me', jsonb_build_object(
      'player_id', v_player.id, 'nickname', v_player.nickname,
      'score', v_player.score, 'solved', v_player.solved,
      'finished_at', v_player.finished_at, 'finish_rank', v_player.finish_rank),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname,
                                          'score', p.score, 'solved', p.solved, 'finish_rank', p.finish_rank)
             order by p.score desc, p.finished_at asc nulls last, p.joined_at)
        from public.room_players p
       where p.room_id = v_room.id and not p.is_kicked), '[]'::jsonb)
  );
end $$;

-- Mengambil soal ke-p_idx TANPA kunci jawaban. Harus berurutan: p_idx boleh
-- = jumlah yang sudah selesai (soal sekarang) atau satu sesudahnya (diambil
-- lebih awal agar papan jawaban 3D tantangan berikutnya sudah terisi).
create or replace function public.get_question(p_token text, p_idx integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_player public.room_players := public.player_from_token(p_token);
  v_room   public.rooms;
  v_pq     public.player_questions;
  v_q      public.questions;
begin
  select * into v_room from public.rooms where id = v_player.room_id;
  if not public.room_is_live(v_room) then
    raise exception 'ROOM_NOT_PLAYING' using errcode = '42501';
  end if;
  if p_idx is null or p_idx < 0 or p_idx >= v_room.question_count or p_idx > v_player.solved + 1 then
    raise exception 'QUESTION_OUT_OF_ORDER' using errcode = '22023';
  end if;

  select * into v_pq from public.player_questions where player_id = v_player.id and idx = p_idx;
  if v_pq.player_id is null then
    select * into v_q from public.questions
     where quiz_set_id = v_room.quiz_set_id and position = p_idx;
    insert into public.player_questions (player_id, idx, room_id, question_id, choice_order)
    values (v_player.id, p_idx, v_room.id, v_q.id,
            -- urutan acak tetap per siswa+soal (md5), jadi sama walau diminta ulang
            (select array_agg(i::smallint order by md5(v_player.id::text || v_q.id::text || i::text))
               from generate_series(0, 2) as i))
    returning * into v_pq;
  else
    select * into v_q from public.questions where id = v_pq.question_id;
  end if;

  return jsonb_build_object(
    'idx', p_idx,
    'prompt', v_q.prompt,
    'choices', (select jsonb_agg(v_q.choices -> o order by ord)
                  from unnest(v_pq.choice_order) with ordinality as t(o, ord)),
    'attempts', v_pq.attempts,
    'solved', v_pq.solved_at is not null
  );
end $$;

-- Menilai jawaban. p_choice = indeks TAMPILAN (urutan yang dilihat siswa).
-- Rumus poin (docs/02-gdd.md §6):
--   benar: 100 × faktor percobaan (1 / 0,5 / 0,25) + bonus beruntun min(streak, 5) × 20
--          (bonus hanya bila benar pada percobaan pertama)
--   salah: 0 poin, jeda 2 detik sebelum boleh menjawab lagi (cegah tebak cepat)
create or replace function public.submit_answer(p_token text, p_idx integer, p_choice integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_player  public.room_players := public.player_from_token(p_token);
  v_room    public.rooms;
  v_pq      public.player_questions;
  v_q       public.questions;
  v_orig    smallint;
  v_correct boolean;
  v_attempt smallint;
  v_points  integer := 0;
  v_streak  smallint;
  v_reveal  integer;
begin
  select * into v_room from public.rooms where id = v_player.room_id;
  if not public.room_is_live(v_room) then
    raise exception 'ROOM_NOT_PLAYING' using errcode = '42501';
  end if;
  if p_idx is distinct from v_player.solved::integer then
    raise exception 'QUESTION_OUT_OF_ORDER' using errcode = '22023';
  end if;
  if v_player.cooldown_until is not null and v_player.cooldown_until > now() then
    raise exception 'COOLDOWN' using errcode = '22023';
  end if;

  select * into v_pq from public.player_questions
   where player_id = v_player.id and idx = p_idx for update;
  if v_pq.player_id is null or v_pq.solved_at is not null then
    raise exception 'QUESTION_NOT_OPEN' using errcode = '22023';
  end if;
  if p_choice is null or p_choice not between 0 and 2 then
    raise exception 'CHOICE_INVALID' using errcode = '22023';
  end if;

  select * into v_q from public.questions where id = v_pq.question_id;
  v_orig    := v_pq.choice_order[p_choice + 1];
  v_correct := v_orig = v_q.correct_index;
  v_attempt := v_pq.attempts + 1;

  if v_correct then
    v_points := round(100 * case v_attempt when 1 then 1.0 when 2 then 0.5 else 0.25 end)::integer
              + case when v_attempt = 1 then least(v_player.streak, 5) * 20 else 0 end;
    v_streak := case when v_attempt = 1 then v_player.streak + 1 else 0 end;
    update public.player_questions
       set attempts = v_attempt, solved_at = now(), points = v_points
     where player_id = v_player.id and idx = p_idx;
    update public.room_players
       set score = score + v_points, streak = v_streak, solved = solved + 1,
           first_try = first_try + (v_attempt = 1)::int, cooldown_until = null
     where id = v_player.id;
  else
    v_streak := 0;
    update public.player_questions set attempts = v_attempt
     where player_id = v_player.id and idx = p_idx;
    update public.room_players
       set streak = 0, wrong_count = wrong_count + 1, cooldown_until = now() + interval '2 seconds'
     where id = v_player.id;
    -- Setelah 2 kali salah, tunjukkan jawaban yang benar (indeks tampilan).
    if v_attempt >= 2 then
      v_reveal := array_position(v_pq.choice_order, v_q.correct_index) - 1;
    end if;
  end if;

  insert into public.answers (room_id, player_id, question_id, idx, attempt_no,
                              choice_index, is_correct, response_ms, points)
  values (v_room.id, v_player.id, v_q.id, p_idx, v_attempt, v_orig, v_correct,
          greatest(0, (extract(epoch from (now() - v_pq.opened_at)) * 1000)::integer), v_points);

  return jsonb_build_object(
    'correct', v_correct,
    'points', v_points,
    'score', v_player.score + v_points,
    'streak', v_streak,
    'attempt', v_attempt,
    'reveal', v_reveal,
    'fakta', case when v_correct or v_reveal is not null then v_q.fakta end
  );
end $$;

-- Selesai (Penjaga Candi dikalahkan). Ditolak bila masih ada soal yang belum benar.
-- Bonus finis: 300 / 200 / 100 untuk tiga pertama, lalu 50.
create or replace function public.reach_finish(p_token text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_room_id uuid;
  v_room    public.rooms;
  v_player  public.room_players;
  v_rank    smallint;
  v_bonus   integer;
begin
  -- Urutan kunci: room dulu, lalu siswa → peringkat finis tidak pernah ganda.
  select room_id into v_room_id from public.room_players where token_hash = public.hash_token(p_token);
  select * into v_room from public.rooms where id = v_room_id for update;
  v_player := public.player_from_token(p_token);

  if not public.room_is_live(v_room) then
    raise exception 'ROOM_NOT_PLAYING' using errcode = '42501';
  end if;
  if v_player.finished_at is not null then
    return jsonb_build_object('rank', v_player.finish_rank, 'bonus', 0, 'score', v_player.score);
  end if;
  if v_player.solved < v_room.question_count then
    raise exception 'QUESTIONS_INCOMPLETE' using errcode = '22023';
  end if;

  select count(*) + 1 into v_rank from public.room_players
   where room_id = v_room.id and finished_at is not null;
  v_bonus := case v_rank when 1 then 300 when 2 then 200 when 3 then 100 else 50 end;
  update public.room_players
     set finished_at = now(), finish_rank = v_rank, score = score + v_bonus
   where id = v_player.id;

  -- Semua siswa aktif sudah selesai → room selesai otomatis.
  if not exists (select 1 from public.room_players
                  where room_id = v_room.id and not is_kicked and finished_at is null) then
    update public.rooms set status = 'finished', ended_at = now() where id = v_room.id;
  end if;

  return jsonb_build_object('rank', v_rank, 'bonus', v_bonus, 'score', v_player.score + v_bonus);
end $$;

-- Dipanggil GitHub Actions terjadwal agar proyek Free tidak dijeda selama penjurian.
create or replace function public.ping()
returns timestamptz language sql stable set search_path = '' as $$ select now() $$;

-- -----------------------------------------------------------------------------
-- Hak eksekusi
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.save_quiz(uuid, text, jsonb),
  public.create_room(uuid, integer),
  public.start_room(uuid, integer),
  public.end_room(uuid),
  public.set_room_lock(uuid, boolean),
  public.kick_player(uuid),
  public.room_monitor(uuid)
to authenticated;

grant execute on function
  public.join_room(text, text, text, text),
  public.get_room_state(text),
  public.get_question(text, integer),
  public.submit_answer(text, integer, integer),
  public.reach_finish(text),
  public.ping()
to anon, authenticated;
