-- =============================================================================
-- ArkaQuest — skema awal (Supabase Free Plan / Postgres 15+)
--
-- Prinsip:
--  1. Pemain TIDAK pernah membaca kunci jawaban dan TIDAK pernah menulis skor
--     secara langsung. Semua gameplay melewati fungsi RPC di bawah.
--  2. Pemain TIDAK memakai Supabase Auth. Login anonim dibatasi 30/jam per IP,
--     padahal satu kelas berbagi satu IP Wi-Fi sekolah. Sebagai gantinya
--     join_room memberi "player token" acak (bearer secret) yang disimpan di
--     localStorage; server hanya menyimpan hash SHA-256-nya.
--  3. Guru (host) memakai Supabase Auth email + password (konfirmasi email
--     dimatikan → tidak memakai kuota email gratis).
--  4. Tanpa ekstensi tambahan: hanya fungsi bawaan Postgres (gen_random_uuid,
--     sha256).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipe
-- -----------------------------------------------------------------------------
create type public.room_status as enum ('lobby', 'playing', 'finished');

-- -----------------------------------------------------------------------------
-- Tabel
-- -----------------------------------------------------------------------------

-- Paket kuis milik guru.
create table public.quiz_sets (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references auth.users (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 120),
  description  text check (char_length(description) <= 1000),
  subject      text check (char_length(subject) <= 60),
  grade_level  text check (char_length(grade_level) <= 30),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index quiz_sets_owner_idx on public.quiz_sets (owner_id);

-- Soal pilihan ganda. Hanya pemilik kuis yang bisa membaca (termasuk kunci).
create table public.questions (
  id             uuid primary key default gen_random_uuid(),
  quiz_set_id    uuid not null references public.quiz_sets (id) on delete cascade,
  position       integer not null check (position >= 0),
  prompt         text not null check (char_length(prompt) between 1 and 500),
  choices        jsonb not null,
  correct_index  smallint not null,
  time_limit_s   smallint not null default 20 check (time_limit_s between 5 and 120),
  points         integer not null default 1000 check (points between 0 and 5000),
  created_at     timestamptz not null default now(),
  unique (quiz_set_id, position),
  constraint questions_choices_shape check (
    jsonb_typeof(choices) = 'array'
    and jsonb_array_length(choices) between 2 and 4
  ),
  constraint questions_correct_in_range check (
    correct_index >= 0 and correct_index < jsonb_array_length(choices)
  )
);

-- Sesi permainan. PIN unik hanya di antara room yang belum selesai.
create table public.rooms (
  id           uuid primary key default gen_random_uuid(),
  pin          text not null check (pin ~ '^[0-9]{6}$'),
  host_id      uuid not null references auth.users (id) on delete cascade,
  quiz_set_id  uuid not null references public.quiz_sets (id) on delete restrict,
  level_id     text not null default 'jalan-candi-arka',
  status       public.room_status not null default 'lobby',
  gate_count   smallint not null check (gate_count between 1 and 20),
  -- settings: { shuffle_questions, shuffle_choices, allow_late_join,
  --             duration_s, reveal_after_wrong, max_players }
  settings     jsonb not null default '{}'::jsonb,
  is_locked    boolean not null default false,
  created_at   timestamptz not null default now(),
  started_at   timestamptz,          -- bisa di masa depan → countdown di klien
  ends_at      timestamptz,
  ended_at     timestamptz
);
create unique index rooms_active_pin_uniq on public.rooms (pin) where status <> 'finished';
create index rooms_host_idx on public.rooms (host_id);
create index rooms_quiz_set_idx on public.rooms (quiz_set_id);

-- Pemain di dalam room. Identitas = hash token (token mentah hanya di perangkat).
create table public.room_players (
  id              uuid primary key default gen_random_uuid(),
  room_id         uuid not null references public.rooms (id) on delete cascade,
  token_hash      bytea not null unique,
  nickname        text not null check (char_length(nickname) between 1 and 16),
  avatar          jsonb not null default '{}'::jsonb,
  score           integer not null default 0,
  streak          smallint not null default 0,
  correct_count   smallint not null default 0,   -- benar di percobaan pertama
  gates_solved    smallint not null default 0,
  cooldown_until  timestamptz,
  finished_at     timestamptz,
  finish_rank     smallint,
  is_kicked       boolean not null default false,
  joined_at       timestamptz not null default now()
);
create unique index room_players_nickname_uniq on public.room_players (room_id, lower(nickname));
create index room_players_room_score_idx on public.room_players (room_id, score desc);

-- Status tiap gate per pemain (gate bersifat per-pemain).
create table public.player_gates (
  player_id       uuid not null references public.room_players (id) on delete cascade,
  gate_index      smallint not null check (gate_index between 0 and 19),
  room_id         uuid not null references public.rooms (id) on delete cascade,
  question_id     uuid not null references public.questions (id) on delete cascade,
  choice_order    smallint[] not null,   -- urutan tampilan → indeks asli
  opened_at       timestamptz,           -- dicatat server; null = tidak aktif
  attempts        smallint not null default 0,
  solved_at       timestamptz,
  points_awarded  integer not null default 0,
  primary key (player_id, gate_index)
);
create index player_gates_room_idx on public.player_gates (room_id);
create index player_gates_question_idx on public.player_gates (question_id);

-- Log jawaban (append-only) → laporan analitik guru.
create table public.answers (
  id              bigint generated always as identity primary key,
  room_id         uuid not null references public.rooms (id) on delete cascade,
  player_id       uuid not null references public.room_players (id) on delete cascade,
  question_id     uuid not null references public.questions (id) on delete cascade,
  gate_index      smallint not null,
  attempt_no      smallint not null,
  choice_index    smallint not null,     -- indeks ASLI (bukan indeks tampilan); -1 = waktu habis
  is_correct      boolean not null,
  response_ms     integer not null,
  points_awarded  integer not null default 0,
  created_at      timestamptz not null default now(),
  unique (player_id, gate_index, attempt_no)
);
create index answers_room_question_idx on public.answers (room_id, question_id);
create index answers_question_idx on public.answers (question_id);

-- -----------------------------------------------------------------------------
-- Helper
-- -----------------------------------------------------------------------------
create or replace function public.is_host_user()
returns boolean language sql stable as $$
  select auth.uid() is not null
     and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

create or replace function public.is_room_host(p_room_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.rooms r where r.id = p_room_id and r.host_id = auth.uid()
  )
$$;

create or replace function public.hash_token(p_token text)
returns bytea language sql immutable set search_path = '' as $$
  select sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
$$;

-- Mengambil (dan mengunci) baris pemain dari token. Gagal bila token tidak valid.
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

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger quiz_sets_touch before update on public.quiz_sets
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security — hanya guru yang membaca tabel secara langsung.
-- Pemain membaca semuanya lewat RPC get_room_state.
-- -----------------------------------------------------------------------------
alter table public.quiz_sets    enable row level security;
alter table public.questions    enable row level security;
alter table public.rooms        enable row level security;
alter table public.room_players enable row level security;
alter table public.player_gates enable row level security;
alter table public.answers      enable row level security;

create policy quiz_sets_owner_all on public.quiz_sets for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.is_host_user());

create policy questions_owner_all on public.questions for all to authenticated
  using (exists (select 1 from public.quiz_sets q where q.id = quiz_set_id and q.owner_id = auth.uid()))
  with check (exists (select 1 from public.quiz_sets q where q.id = quiz_set_id and q.owner_id = auth.uid()));

create policy rooms_host_select on public.rooms for select to authenticated
  using (host_id = auth.uid());
create policy rooms_host_update on public.rooms for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy rooms_host_delete on public.rooms for delete to authenticated
  using (host_id = auth.uid());

create policy room_players_host_read on public.room_players for select to authenticated
  using (public.is_room_host(room_id));
create policy player_gates_host_read on public.player_gates for select to authenticated
  using (public.is_room_host(room_id));
create policy answers_host_read on public.answers for select to authenticated
  using (public.is_room_host(room_id));

-- Pertahanan berlapis di atas RLS.
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.room_players, public.player_gates, public.answers
  from authenticated;
revoke insert, update on public.rooms from authenticated;
grant update (level_id, settings, is_locked) on public.rooms to authenticated;

-- -----------------------------------------------------------------------------
-- RPC — Guru (host)
-- -----------------------------------------------------------------------------
create or replace function public.create_room(
  p_quiz_set_id uuid,
  p_gate_count  integer default null,
  p_level_id    text default 'jalan-candi-arka',
  p_settings    jsonb default '{}'::jsonb
) returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare
  v_qcount integer;
  v_room   public.rooms;
  v_try    integer := 0;
begin
  if not public.is_host_user() then
    raise exception 'HOST_AUTH_REQUIRED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.quiz_sets q
                 where q.id = p_quiz_set_id and q.owner_id = auth.uid()) then
    raise exception 'QUIZ_NOT_FOUND' using errcode = 'P0002';
  end if;

  select count(*) into v_qcount from public.questions where quiz_set_id = p_quiz_set_id;
  if v_qcount = 0 then
    raise exception 'QUIZ_EMPTY' using errcode = '22023';
  end if;

  loop
    begin
      insert into public.rooms (pin, host_id, quiz_set_id, level_id, gate_count, settings)
      values (
        lpad((floor(random() * 1000000))::int::text, 6, '0'),
        auth.uid(), p_quiz_set_id, coalesce(p_level_id, 'jalan-candi-arka'),
        least(greatest(coalesce(p_gate_count, v_qcount), 1), v_qcount, 20),
        coalesce(p_settings, '{}'::jsonb)
      )
      returning * into v_room;
      return v_room;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 10 then raise; end if;
    end;
  end loop;
end $$;

create or replace function public.start_room(p_room_id uuid, p_countdown_s integer default 3)
returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare
  v_room public.rooms;
  v_cd   integer := least(greatest(coalesce(p_countdown_s, 3), 0), 10);
begin
  update public.rooms r
     set status = 'playing',
         started_at = now() + make_interval(secs => v_cd),
         ends_at = now() + make_interval(secs => v_cd
                     + least(greatest(coalesce((r.settings ->> 'duration_s')::int, 900), 60), 3600))
   where r.id = p_room_id and r.host_id = auth.uid() and r.status = 'lobby'
  returning * into v_room;
  if v_room.id is null then
    raise exception 'ROOM_NOT_STARTABLE' using errcode = '42501';
  end if;
  return v_room;
end $$;

create or replace function public.end_room(p_room_id uuid)
returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare v_room public.rooms;
begin
  update public.rooms
     set status = 'finished', ended_at = now()
   where id = p_room_id and host_id = auth.uid() and status <> 'finished'
  returning * into v_room;
  if v_room.id is null then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  return v_room;
end $$;

create or replace function public.kick_player(p_player_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.room_players p
     set is_kicked = true
   where p.id = p_player_id
     and exists (select 1 from public.rooms r where r.id = p.room_id and r.host_id = auth.uid());
  if not found then
    raise exception 'PLAYER_NOT_FOUND' using errcode = 'P0002';
  end if;
end $$;

-- Laporan per soal untuk guru: akurasi, waktu rata-rata, sebaran pilihan.
create or replace function public.room_report(p_room_id uuid)
returns table (
  question_id        uuid,
  q_position         integer,
  prompt             text,
  choices            jsonb,
  correct_index      smallint,
  players_answered   bigint,
  first_try_correct  bigint,
  total_attempts     bigint,
  avg_response_ms    numeric,
  choice_counts      jsonb
)
language sql stable security definer set search_path = '' as $$
  select q.id, q.position, q.prompt, q.choices, q.correct_index,
         count(distinct a.player_id),
         count(*) filter (where a.attempt_no = 1 and a.is_correct),
         count(a.id),
         round(avg(a.response_ms) filter (where a.attempt_no = 1)),
         coalesce((select jsonb_object_agg(c.choice_index, c.n)
                     from (select a2.choice_index, count(*) as n
                             from public.answers a2
                            where a2.room_id = p_room_id and a2.question_id = q.id
                            group by a2.choice_index) c), '{}'::jsonb)
    from public.rooms r
    join public.questions q on q.quiz_set_id = r.quiz_set_id
    left join public.answers a on a.room_id = r.id and a.question_id = q.id
   where r.id = p_room_id and r.host_id = auth.uid()
   group by q.id, q.position, q.prompt, q.choices, q.correct_index
   order by q.position
$$;

-- -----------------------------------------------------------------------------
-- RPC — Pemain (dipanggil dengan publishable/anon key, tanpa login)
-- -----------------------------------------------------------------------------

-- Bergabung ke room. Mengembalikan token SEKALI; simpan di localStorage.
-- p_rejoin_token: token lama untuk kembali setelah refresh/putus koneksi.
create or replace function public.join_room(
  p_pin          text,
  p_nickname     text,
  p_avatar       jsonb default '{}'::jsonb,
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
  select * into v_room from public.rooms where pin = p_pin and status <> 'finished';
  if v_room.id is null then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Rejoin: token lama yang cocok dengan room ini → kembalikan pemain yang sama.
  if p_rejoin_token is not null then
    select * into v_player from public.room_players
     where room_id = v_room.id and token_hash = public.hash_token(p_rejoin_token);
    if v_player.id is not null then
      if v_player.is_kicked then
        raise exception 'PLAYER_KICKED' using errcode = '42501';
      end if;
      return jsonb_build_object('player_id', v_player.id, 'room_id', v_room.id,
                                'nickname', v_player.nickname, 'token', p_rejoin_token,
                                'rejoined', true);
    end if;
  end if;

  if char_length(v_nick) not between 1 and 16 then
    raise exception 'NICKNAME_INVALID' using errcode = '22023';
  end if;
  if v_room.is_locked then
    raise exception 'ROOM_LOCKED' using errcode = '42501';
  end if;
  if v_room.status = 'playing'
     and not coalesce((v_room.settings ->> 'allow_late_join')::boolean, true) then
    raise exception 'ROOM_ALREADY_STARTED' using errcode = '42501';
  end if;

  -- Kunci room agar batas jumlah pemain tidak terlampaui saat join bersamaan.
  perform 1 from public.rooms where id = v_room.id for update;
  select count(*) into v_count from public.room_players where room_id = v_room.id and not is_kicked;
  if v_count >= least(coalesce((v_room.settings ->> 'max_players')::int, 40), 60) then
    raise exception 'ROOM_FULL' using errcode = '42501';
  end if;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');  -- 64 hex
  begin
    insert into public.room_players (room_id, token_hash, nickname, avatar)
    values (v_room.id, public.hash_token(v_token), v_nick, coalesce(p_avatar, '{}'::jsonb))
    returning * into v_player;
  exception when unique_violation then
    raise exception 'NICKNAME_TAKEN' using errcode = '23505';
  end;

  return jsonb_build_object('player_id', v_player.id, 'room_id', v_room.id,
                            'nickname', v_player.nickname, 'token', v_token,
                            'rejoined', false);
end $$;

-- Satu panggilan polling (tiap ±3 detik): status room, data diri, leaderboard.
-- server_now dipakai klien untuk menyinkronkan jam (countdown, platform bergerak).
create or replace function public.get_room_state(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_player public.room_players;
  v_room   public.rooms;
begin
  if p_token is null or char_length(p_token) <> 64 then
    raise exception 'INVALID_TOKEN' using errcode = '42501';
  end if;
  select * into v_player from public.room_players
   where token_hash = public.hash_token(p_token) and not is_kicked;
  if v_player.id is null then
    raise exception 'INVALID_TOKEN' using errcode = '42501';
  end if;
  select * into v_room from public.rooms where id = v_player.room_id;

  return jsonb_build_object(
    'server_now', now(),
    'room', jsonb_build_object(
      'id', v_room.id, 'pin', v_room.pin, 'status', v_room.status,
      'level_id', v_room.level_id, 'gate_count', v_room.gate_count,
      'started_at', v_room.started_at, 'ends_at', v_room.ends_at),
    'me', jsonb_build_object(
      'player_id', v_player.id, 'nickname', v_player.nickname, 'avatar', v_player.avatar,
      'score', v_player.score, 'streak', v_player.streak,
      'gates_solved', v_player.gates_solved, 'cooldown_until', v_player.cooldown_until,
      'finished_at', v_player.finished_at, 'finish_rank', v_player.finish_rank),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'nickname', p.nickname, 'avatar', p.avatar,
               'score', p.score, 'gates_solved', p.gates_solved,
               'finish_rank', p.finish_rank)
             order by p.score desc, p.finished_at asc nulls last, p.joined_at)
        from public.room_players p
       where p.room_id = v_room.id and not p.is_kicked), '[]'::jsonb)
  );
end $$;

-- Membuka gate berikutnya: mencatat opened_at di server, mengembalikan soal TANPA kunci.
create or replace function public.open_gate(p_token text, p_gate_index integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_player    public.room_players := public.player_from_token(p_token);
  v_room      public.rooms;
  v_gate      public.player_gates;
  v_q         public.questions;
  v_shuffle_q boolean;
  v_shuffle_c boolean;
begin
  select * into v_room from public.rooms where id = v_player.room_id;
  if v_room.status <> 'playing' or now() < v_room.started_at or now() > v_room.ends_at then
    raise exception 'ROOM_NOT_PLAYING' using errcode = '42501';
  end if;
  if p_gate_index < 0 or p_gate_index >= v_room.gate_count then
    raise exception 'GATE_INVALID' using errcode = '22023';
  end if;
  -- Gate harus dibuka berurutan.
  if p_gate_index <> v_player.gates_solved then
    raise exception 'GATE_OUT_OF_ORDER' using errcode = '22023';
  end if;
  if v_player.cooldown_until is not null and v_player.cooldown_until > now() then
    raise exception 'COOLDOWN' using errcode = '22023',
      detail = to_char(v_player.cooldown_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  end if;

  select * into v_gate from public.player_gates
   where player_id = v_player.id and gate_index = p_gate_index;

  if v_gate.player_id is null then
    v_shuffle_q := coalesce((v_room.settings ->> 'shuffle_questions')::boolean, false);
    v_shuffle_c := coalesce((v_room.settings ->> 'shuffle_choices')::boolean, true);

    select q.* into v_q
      from public.questions q
     where q.quiz_set_id = v_room.quiz_set_id
     order by case when v_shuffle_q then md5(v_player.id::text || q.id::text) end,
              q.position
     offset p_gate_index limit 1;

    insert into public.player_gates (player_id, gate_index, room_id, question_id, choice_order, opened_at)
    values (
      v_player.id, p_gate_index, v_room.id, v_q.id,
      (select array_agg(i::smallint order by
                case when v_shuffle_c then md5(v_player.id::text || v_q.id::text || i::text) end, i)
         from generate_series(0, jsonb_array_length(v_q.choices) - 1) as i),
      now()
    )
    returning * into v_gate;
  else
    if v_gate.solved_at is not null then
      raise exception 'GATE_ALREADY_SOLVED' using errcode = '22023';
    end if;
    -- Buka ulang setelah salah / reconnect: timer dimulai lagi dari sekarang.
    update public.player_gates set opened_at = now()
     where player_id = v_player.id and gate_index = p_gate_index
    returning * into v_gate;
    select * into v_q from public.questions where id = v_gate.question_id;
  end if;

  return jsonb_build_object(
    'gate_index',   p_gate_index,
    'question_id',  v_q.id,
    'prompt',       v_q.prompt,
    'choices',      (select jsonb_agg(v_q.choices -> o order by ord)
                       from unnest(v_gate.choice_order) with ordinality as t(o, ord)),
    'time_limit_s', v_q.time_limit_s,
    'attempt',      v_gate.attempts + 1,
    'opened_at',    v_gate.opened_at
  );
end $$;

-- Menilai jawaban. p_choice_index = indeks TAMPILAN (urutan yang dilihat pemain).
create or replace function public.submit_answer(p_token text, p_gate_index integer, p_choice_index integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c_grace_ms  constant integer := 1500;   -- toleransi latensi jaringan
  v_player    public.room_players := public.player_from_token(p_token);
  v_room      public.rooms;
  v_gate      public.player_gates;
  v_q         public.questions;
  v_orig      smallint;
  v_resp_ms   integer;
  v_correct   boolean;
  v_attempt   smallint;
  v_points    integer := 0;
  v_streak    smallint;
  v_cooldown  timestamptz;
  v_reveal    integer;
begin
  select * into v_room from public.rooms where id = v_player.room_id;
  if v_room.status <> 'playing' or now() > v_room.ends_at then
    raise exception 'ROOM_NOT_PLAYING' using errcode = '42501';
  end if;

  select * into v_gate from public.player_gates
   where player_id = v_player.id and gate_index = p_gate_index
   for update;
  if v_gate.player_id is null or v_gate.opened_at is null or v_gate.solved_at is not null then
    raise exception 'GATE_NOT_OPEN' using errcode = '22023';
  end if;
  -- -1 = waktu habis (dikirim klien saat timer soal habis) → dinilai salah.
  if p_choice_index is null or p_choice_index < -1
     or p_choice_index >= array_length(v_gate.choice_order, 1) then
    raise exception 'CHOICE_INVALID' using errcode = '22023';
  end if;

  select * into v_q from public.questions where id = v_gate.question_id;

  v_orig    := case when p_choice_index = -1 then -1 else v_gate.choice_order[p_choice_index + 1] end;
  v_resp_ms := greatest(0, (extract(epoch from (now() - v_gate.opened_at)) * 1000)::integer);
  v_correct := v_orig = v_q.correct_index and v_resp_ms <= v_q.time_limit_s * 1000 + c_grace_ms;
  v_attempt := v_gate.attempts + 1;

  if v_correct then
    -- Rumus: docs/02-gdd.md §6
    v_points := round(
        v_q.points
      * (1 - 0.5 * least(v_resp_ms::numeric / (v_q.time_limit_s * 1000), 1))
      * case v_attempt when 1 then 1.0 when 2 then 0.5 else 0.25 end
    )::integer
      + case when v_attempt = 1 then least(v_player.streak, 5) * 100 else 0 end;
    v_streak := case when v_attempt = 1 then v_player.streak + 1 else 0 end;

    update public.player_gates
       set attempts = v_attempt, solved_at = now(), opened_at = null, points_awarded = v_points
     where player_id = v_player.id and gate_index = p_gate_index;

    update public.room_players
       set score = score + v_points,
           streak = v_streak,
           correct_count = correct_count + (v_attempt = 1)::int,
           gates_solved = gates_solved + 1,
           cooldown_until = null
     where id = v_player.id;
  else
    v_streak   := 0;
    v_cooldown := now() + make_interval(secs => least(5 + 2 * (v_attempt - 1), 11));

    update public.player_gates
       set attempts = v_attempt, opened_at = null
     where player_id = v_player.id and gate_index = p_gate_index;

    update public.room_players
       set streak = 0, cooldown_until = v_cooldown
     where id = v_player.id;

    if v_attempt >= 2 and coalesce((v_room.settings ->> 'reveal_after_wrong')::boolean, true) then
      v_reveal := array_position(v_gate.choice_order, v_q.correct_index) - 1;
    end if;
  end if;

  insert into public.answers (room_id, player_id, question_id, gate_index, attempt_no,
                              choice_index, is_correct, response_ms, points_awarded)
  values (v_room.id, v_player.id, v_q.id, p_gate_index, v_attempt,
          v_orig, v_correct, v_resp_ms, v_points);

  return jsonb_build_object(
    'is_correct',      v_correct,
    'points_awarded',  v_points,
    'total_score',     v_player.score + v_points,
    'streak',          v_streak,
    'attempt',         v_attempt,
    'response_ms',     v_resp_ms,
    'cooldown_until',  v_cooldown,
    'reveal_index',    v_reveal
  );
end $$;

create or replace function public.reach_finish(p_token text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_player  public.room_players;
  v_room    public.rooms;
  v_rank    smallint;
  v_bonus   integer;
begin
  -- Urutan kunci: room dulu, lalu pemain → peringkat finis tidak pernah ganda.
  select r.* into v_room from public.rooms r
    join public.room_players p on p.room_id = r.id
   where p.token_hash = public.hash_token(p_token)
   for update of r;
  v_player := public.player_from_token(p_token);

  if v_room.status <> 'playing' or now() > v_room.ends_at then
    raise exception 'ROOM_NOT_PLAYING' using errcode = '42501';
  end if;
  if v_player.finished_at is not null then
    return jsonb_build_object('rank', v_player.finish_rank, 'bonus', 0,
                              'total_score', v_player.score, 'already_finished', true);
  end if;
  if v_player.gates_solved < v_room.gate_count then
    raise exception 'GATES_INCOMPLETE' using errcode = '22023';
  end if;

  select count(*) + 1 into v_rank from public.room_players
   where room_id = v_room.id and finished_at is not null;
  v_bonus := case v_rank when 1 then 500 when 2 then 300 when 3 then 200 else 100 end;

  update public.room_players
     set finished_at = now(), finish_rank = v_rank, score = score + v_bonus
   where id = v_player.id;

  -- Semua pemain aktif sudah finis → room selesai otomatis.
  if not exists (select 1 from public.room_players
                  where room_id = v_room.id and not is_kicked and finished_at is null) then
    update public.rooms set status = 'finished', ended_at = now() where id = v_room.id;
  end if;

  return jsonb_build_object('rank', v_rank, 'bonus', v_bonus,
                            'total_score', v_player.score + v_bonus, 'already_finished', false);
end $$;

-- Dipanggil GitHub Actions terjadwal agar proyek Free Plan tidak dijeda saat penjurian.
create or replace function public.ping()
returns timestamptz language sql stable as $$ select now() $$;

-- -----------------------------------------------------------------------------
-- Hak eksekusi
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

-- Dipakai policy RLS.
grant execute on function public.is_host_user(), public.is_room_host(uuid) to authenticated;

-- Guru.
grant execute on function
  public.create_room(uuid, integer, text, jsonb),
  public.start_room(uuid, integer),
  public.end_room(uuid),
  public.kick_player(uuid),
  public.room_report(uuid)
to authenticated;

-- Pemain (tanpa login) + keepalive.
grant execute on function
  public.join_room(text, text, jsonb, text),
  public.get_room_state(text),
  public.open_gate(text, integer),
  public.submit_answer(text, integer, integer),
  public.reach_finish(text),
  public.ping()
to anon, authenticated;
