-- =============================================================================
-- ArkaQuest — 0003: Pulau Arka (energi, skill, monster, serangan antar siswa)
--
-- Semua aturan yang menyentuh poin tetap di server (AGENTS.md §2.4):
--   Energi (0–5)  : +1 tiap jawaban benar, +1 tiap menang duel monster
--                   (paling cepat sekali per 15 detik).
--   Obor (1)      : server menunjukkan SATU pilihan salah di soal yang sedang dikerjakan.
--   Tameng (1)    : menahan satu serangan berikutnya.
--   Semangat (2)  : jawaban benar berikutnya mendapat poin ×2.
--   Kirim Monster (2): menyerang teman yang poinnya LEBIH TINGGI. Target punya
--                   ±10 detik (server 12 detik, sejak serangan terlihat) untuk
--                   menjawab soal lama yang pernah ia jawab benar. Gagal / tidak
--                   menjawab → 40 poin (atau sisa poinnya) pindah ke penyerang.
--   Guru bisa mematikan serangan antar siswa (rooms.attacks_enabled).
--
-- Posisi siswa di peta (pos_x, pos_z) ikut terkirim lewat polling yang sama
-- (poll_room, ±3 detik). Tetap tanpa Realtime.
-- =============================================================================

alter table public.rooms
  add column attacks_enabled boolean not null default true;

alter table public.room_players
  add column energy    smallint not null default 0 check (energy between 0 and 5),
  add column shield    boolean  not null default false,
  add column boost     boolean  not null default false,
  add column torch_idx smallint,        -- soal tempat Obor terakhir dipakai (sekali per soal)
  add column duel_at   timestamptz,     -- terakhir mendapat energi dari duel monster
  add column attack_at timestamptz,     -- terakhir mengirim monster (jeda 20 detik)
  add column pos_x     real,
  add column pos_z     real;

-- Serangan monster antar siswa. idx = soal milik TARGET yang sudah ia jawab benar.
create table public.attacks (
  id           bigint generated always as identity primary key,
  room_id      uuid not null references public.rooms (id) on delete cascade,
  attacker_id  uuid not null references public.room_players (id) on delete cascade,
  target_id    uuid not null references public.room_players (id) on delete cascade,
  idx          smallint not null,
  status       text not null default 'pending'
               check (status in ('pending', 'blocked', 'hit', 'shielded', 'fizzled')),
  points       integer not null default 0,
  created_at   timestamptz not null default now(),
  seen_at      timestamptz,
  resolved_at  timestamptz
);
create index attacks_room_idx on public.attacks (room_id, created_at desc);
create index attacks_target_pending_idx on public.attacks (target_id) where status = 'pending';
create index attacks_attacker_idx on public.attacks (attacker_id);
alter table public.attacks enable row level security;  -- tanpa policy: hanya lewat RPC

-- -----------------------------------------------------------------------------
-- Helper
--
-- Urutan kunci baris untuk mencegah deadlock: baris attacks SELALU dikunci
-- sebelum baris room_players (resolve_attacks, defend_attack, poll_room).
-- -----------------------------------------------------------------------------

-- Id siswa dari token TANPA mengunci barisnya (untuk RPC yang harus mengunci
-- baris attacks lebih dulu).
create or replace function public.player_id_from_token(p_token text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from public.room_players
   where token_hash = public.hash_token(p_token) and not is_kicked;
  if v_id is null then
    raise exception 'INVALID_TOKEN' using errcode = '42501';
  end if;
  return v_id;
end $$;

-- Pilihan soal dalam urutan TAMPILAN milik siswa (sama dengan get_question).
create or replace function public.choices_for(p_pq public.player_questions)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_agg(q.choices -> o order by ord)
    from public.questions q,
         unnest(p_pq.choice_order) with ordinality as t(o, ord)
   where q.id = p_pq.question_id
$$;

-- Selesaikan serangan yang lewat batas waktu di satu room:
--   terlihat target > 12 detik lalu dan belum ditangkis → kena (poin dicuri)
--   tidak pernah terlihat 20 detik (target offline)     → batal
create or replace function public.resolve_attacks(p_room_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attacks;
begin
  -- Satu transaksi per room yang menyelesaikan serangan; polling lain melewatinya.
  if not pg_try_advisory_xact_lock(hashtext('attacks:' || p_room_id::text)) then
    return;
  end if;
  update public.attacks set status = 'fizzled', resolved_at = now()
   where room_id = p_room_id and status = 'pending'
     and seen_at is null and created_at < now() - interval '20 seconds';

  for a in
    select * from public.attacks
     where room_id = p_room_id and status = 'pending' and seen_at < now() - interval '12 seconds'
     order by id
     for update skip locked
  loop
    perform public.attack_hit(a.id);
  end loop;
end $$;

-- Serangan mengenai target: pindahkan poin. Hanya berlaku sekali (status pending).
create or replace function public.attack_hit(p_attack_id bigint)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  a     public.attacks;
  v_pts integer;
begin
  select * into a from public.attacks where id = p_attack_id and status = 'pending' for update;
  if a.id is null then
    return 0;
  end if;
  select least(40, greatest(score, 0)) into v_pts from public.room_players where id = a.target_id for update;
  update public.room_players set score = score - v_pts where id = a.target_id;
  update public.room_players set score = score + v_pts where id = a.attacker_id;
  update public.attacks set status = 'hit', points = v_pts, resolved_at = now() where id = a.id;
  return v_pts;
end $$;

-- -----------------------------------------------------------------------------
-- Penilaian jawaban: sama dengan 0001, ditambah energi dan Semangat (×2).
-- -----------------------------------------------------------------------------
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
  v_energy  smallint := v_player.energy;
  v_boosted boolean := false;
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
    if v_player.boost then
      v_points := v_points * 2;   -- skill Semangat
      v_boosted := true;
    end if;
    v_streak := case when v_attempt = 1 then v_player.streak + 1 else 0 end;
    v_energy := least(5, v_player.energy + 1);
    update public.player_questions
       set attempts = v_attempt, solved_at = now(), points = v_points
     where player_id = v_player.id and idx = p_idx;
    update public.room_players
       set score = score + v_points, streak = v_streak, solved = solved + 1,
           first_try = first_try + (v_attempt = 1)::int, cooldown_until = null,
           energy = v_energy, boost = false
     where id = v_player.id;
  else
    v_streak := 0;
    update public.player_questions set attempts = v_attempt
     where player_id = v_player.id and idx = p_idx;
    update public.room_players
       set streak = 0, wrong_count = wrong_count + 1, cooldown_until = now() + interval '2 seconds'
     where id = v_player.id;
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
    'fakta', case when v_correct or v_reveal is not null then v_q.fakta end,
    'energy', v_energy,
    'boosted', v_boosted
  );
end $$;

-- -----------------------------------------------------------------------------
-- Skill: obor | tameng | semangat
-- -----------------------------------------------------------------------------
create or replace function public.use_skill(p_token text, p_skill text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_player public.room_players := public.player_from_token(p_token);
  v_room   public.rooms;
  v_cost   smallint;
  v_pq     public.player_questions;
  v_q      public.questions;
  v_hapus  integer;
begin
  select * into v_room from public.rooms where id = v_player.room_id;
  if not public.room_is_live(v_room) then
    raise exception 'ROOM_NOT_PLAYING' using errcode = '42501';
  end if;
  v_cost := case p_skill when 'obor' then 1 when 'tameng' then 1 when 'semangat' then 2 end;
  if v_cost is null then
    raise exception 'SKILL_INVALID' using errcode = '22023';
  end if;
  if v_player.energy < v_cost then
    raise exception 'ENERGY_LOW' using errcode = '22023';
  end if;

  if p_skill = 'obor' then
    -- Soal yang sedang dikerjakan harus sudah dibuka; Obor sekali per soal.
    select * into v_pq from public.player_questions
     where player_id = v_player.id and idx = v_player.solved;
    if v_pq.player_id is null or v_pq.solved_at is not null then
      raise exception 'QUESTION_NOT_OPEN' using errcode = '22023';
    end if;
    if v_player.torch_idx is not distinct from v_player.solved then
      raise exception 'SKILL_ACTIVE' using errcode = '22023';
    end if;
    select * into v_q from public.questions where id = v_pq.question_id;
    -- Pilihan salah pertama menurut urutan acak siswa (tetap sama bila diminta ulang).
    select ord - 1 into v_hapus
      from unnest(v_pq.choice_order) with ordinality as t(o, ord)
     where o <> v_q.correct_index
     order by md5(v_player.id::text || ord::text)
     limit 1;
    update public.room_players set energy = energy - v_cost, torch_idx = solved where id = v_player.id;
  elsif p_skill = 'tameng' then
    if v_player.shield then
      raise exception 'SKILL_ACTIVE' using errcode = '22023';
    end if;
    update public.room_players set energy = energy - v_cost, shield = true where id = v_player.id;
  else
    if v_player.boost then
      raise exception 'SKILL_ACTIVE' using errcode = '22023';
    end if;
    update public.room_players set energy = energy - v_cost, boost = true where id = v_player.id;
  end if;

  select * into v_player from public.room_players where id = v_player.id;
  return jsonb_build_object('energy', v_player.energy, 'shield', v_player.shield,
                            'boost', v_player.boost, 'hapus', v_hapus);
end $$;

-- -----------------------------------------------------------------------------
-- Duel monster liar: mengulang soal yang SUDAH dijawab benar (latihan mengingat).
-- Poin tidak berubah; menang memberi energi paling cepat sekali per 15 detik.
-- -----------------------------------------------------------------------------
create or replace function public.duel_monster(p_token text, p_idx integer, p_choice integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_player  public.room_players := public.player_from_token(p_token);
  v_room    public.rooms;
  v_pq      public.player_questions;
  v_q       public.questions;
  v_correct boolean;
  v_gain    boolean := false;
begin
  select * into v_room from public.rooms where id = v_player.room_id;
  if not public.room_is_live(v_room) then
    raise exception 'ROOM_NOT_PLAYING' using errcode = '42501';
  end if;
  select * into v_pq from public.player_questions
   where player_id = v_player.id and idx = p_idx and solved_at is not null;
  if v_pq.player_id is null then
    raise exception 'QUESTION_NOT_OPEN' using errcode = '22023';
  end if;
  if p_choice is null or p_choice not between 0 and 2 then
    raise exception 'CHOICE_INVALID' using errcode = '22023';
  end if;
  select * into v_q from public.questions where id = v_pq.question_id;
  v_correct := v_pq.choice_order[p_choice + 1] = v_q.correct_index;

  if v_correct and (v_player.duel_at is null or v_player.duel_at < now() - interval '15 seconds') then
    v_gain := v_player.energy < 5;
    update public.room_players set energy = least(5, energy + 1), duel_at = now() where id = v_player.id;
  end if;
  select energy into v_player.energy from public.room_players where id = v_player.id;
  return jsonb_build_object('correct', v_correct, 'energy', v_player.energy, 'gain', v_gain,
                            'kunci', array_position(v_pq.choice_order, v_q.correct_index) - 1);
end $$;

-- -----------------------------------------------------------------------------
-- Kirim Monster ke teman yang poinnya lebih tinggi.
-- -----------------------------------------------------------------------------
create or replace function public.send_monster(p_token text, p_target uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_room_id uuid;
  v_room    public.rooms;
  v_me      public.room_players;
  v_target  public.room_players;
  v_status  text := 'pending';
  v_id      bigint;
begin
  -- Urutan kunci sama dengan reach_finish: room dulu, lalu siswa.
  select room_id into v_room_id from public.room_players where token_hash = public.hash_token(p_token);
  select * into v_room from public.rooms where id = v_room_id for update;
  v_me := public.player_from_token(p_token);

  if not public.room_is_live(v_room) then
    raise exception 'ROOM_NOT_PLAYING' using errcode = '42501';
  end if;
  if not v_room.attacks_enabled then
    raise exception 'ATTACKS_OFF' using errcode = '42501';
  end if;
  if v_me.energy < 2 then
    raise exception 'ENERGY_LOW' using errcode = '22023';
  end if;
  if v_me.finished_at is not null then
    raise exception 'ATTACK_INVALID' using errcode = '22023';
  end if;
  if v_me.attack_at is not null and v_me.attack_at > now() - interval '20 seconds' then
    raise exception 'COOLDOWN' using errcode = '22023';
  end if;

  select * into v_target from public.room_players
   where id = p_target and room_id = v_room.id and not is_kicked
   for update;
  -- Hanya ke teman yang poinnya lebih tinggi, belum finis, sudah menjawab ≥ 1 soal.
  if v_target.id is null or v_target.id = v_me.id or v_target.finished_at is not null
     or v_target.score <= v_me.score or v_target.solved < 1 then
    raise exception 'ATTACK_INVALID' using errcode = '22023';
  end if;
  if exists (select 1 from public.attacks where target_id = v_target.id and status = 'pending') then
    raise exception 'TARGET_BUSY' using errcode = '22023';
  end if;

  if v_target.shield then
    v_status := 'shielded';
    update public.room_players set shield = false where id = v_target.id;
  end if;
  update public.room_players set energy = energy - 2, attack_at = now() where id = v_me.id;

  insert into public.attacks (room_id, attacker_id, target_id, idx, status, resolved_at)
  values (v_room.id, v_me.id, v_target.id, floor(random() * v_target.solved)::smallint, v_status,
          case when v_status = 'shielded' then now() end)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'status', v_status, 'energy', v_me.energy - 2);
end $$;

-- Target menangkis: jawab benar soal lama sebelum waktu habis.
create or replace function public.defend_attack(p_token text, p_attack_id bigint, p_choice integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me_id   uuid := public.player_id_from_token(p_token);
  a         public.attacks;
  v_pq      public.player_questions;
  v_q       public.questions;
  v_correct boolean;
  v_pts     integer := 0;
begin
  select * into a from public.attacks
   where id = p_attack_id and target_id = v_me_id and status = 'pending'
   for update;
  if a.id is null then
    raise exception 'ATTACK_GONE' using errcode = 'P0002';
  end if;
  if p_choice is null or p_choice not between 0 and 2 then
    raise exception 'CHOICE_INVALID' using errcode = '22023';
  end if;
  select * into v_pq from public.player_questions where player_id = v_me_id and idx = a.idx;
  select * into v_q from public.questions where id = v_pq.question_id;
  v_correct := v_pq.choice_order[p_choice + 1] = v_q.correct_index;

  if v_correct and (a.seen_at is null or a.seen_at >= now() - interval '12 seconds') then
    update public.attacks set status = 'blocked', resolved_at = now() where id = a.id;
  else
    v_pts := public.attack_hit(a.id);
    v_correct := false;
  end if;
  return jsonb_build_object('blocked', v_correct, 'points', v_pts,
                            'kunci', array_position(v_pq.choice_order, v_q.correct_index) - 1);
end $$;

-- -----------------------------------------------------------------------------
-- Polling siswa (menggantikan get_room_state untuk Pulau Arka): status room,
-- data diri + energi, peringkat + posisi teman, serangan yang masuk, kabar serangan.
-- p_x / p_z = posisi pemain sekarang (null bila tidak di Pulau Arka).
-- -----------------------------------------------------------------------------
create or replace function public.poll_room(p_token text, p_x real default null, p_z real default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     uuid := public.player_id_from_token(p_token);
  v_player public.room_players;
  v_room   public.rooms;
  v_in     public.attacks;
  v_pq     public.player_questions;
  v_incoming jsonb;
begin
  select * into v_player from public.room_players where id = v_id;
  perform public.close_if_expired(v_player.room_id);
  perform public.resolve_attacks(v_player.room_id);

  -- Serangan monster yang sedang mengincar saya (soal lama, urutan tampilan saya).
  -- Baris attacks dikunci sebelum baris siswa (lihat catatan urutan kunci).
  update public.attacks set seen_at = coalesce(seen_at, now())
   where id = (select id from public.attacks where target_id = v_id and status = 'pending' order by id limit 1)
     and status = 'pending'
  returning * into v_in;

  update public.room_players
     set last_seen = now(),
         pos_x = case when p_x between -200 and 200 then p_x end,
         pos_z = case when p_z between -200 and 200 then p_z end
   where id = v_id
  returning * into v_player;
  select * into v_room from public.rooms where id = v_player.room_id;

  if v_in.id is not null then
    select * into v_pq from public.player_questions where player_id = v_player.id and idx = v_in.idx;
    v_incoming := jsonb_build_object(
      'id', v_in.id,
      'from', (select nickname from public.room_players where id = v_in.attacker_id),
      'expires_at', v_in.seen_at + interval '12 seconds',
      'prompt', (select prompt from public.questions where id = v_pq.question_id),
      'choices', public.choices_for(v_pq));
  end if;

  return jsonb_build_object(
    'server_now', now(),
    'room', jsonb_build_object(
      'id', v_room.id, 'pin', v_room.pin, 'title', v_room.title, 'status', v_room.status,
      'question_count', v_room.question_count, 'game_mode', v_room.game_mode,
      'attacks_enabled', v_room.attacks_enabled,
      'started_at', v_room.started_at, 'ends_at', v_room.ends_at),
    'me', jsonb_build_object(
      'player_id', v_player.id, 'nickname', v_player.nickname,
      'score', v_player.score, 'solved', v_player.solved,
      'finished_at', v_player.finished_at, 'finish_rank', v_player.finish_rank,
      'energy', v_player.energy, 'shield', v_player.shield, 'boost', v_player.boost,
      'attack_ready_at', v_player.attack_at + interval '20 seconds'),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'nickname', p.nickname, 'character', p.character,
               'score', p.score, 'solved', p.solved, 'finish_rank', p.finish_rank,
               -- posisi hanya bila baru saja terlihat (siswa yang menutup tab tidak "membeku" di peta)
               'x', case when p.last_seen > now() - interval '10 seconds' then p.pos_x end,
               'z', case when p.last_seen > now() - interval '10 seconds' then p.pos_z end,
               'busy', exists (select 1 from public.attacks t where t.target_id = p.id and t.status = 'pending'))
             order by p.score desc, p.finished_at asc nulls last, p.joined_at)
        from public.room_players p
       where p.room_id = v_room.id and not p.is_kicked), '[]'::jsonb),
    'incoming', v_incoming,
    -- Kabar serangan 30 detik terakhir yang melibatkan saya (untuk notifikasi).
    'news', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'status', a.status, 'points', a.points,
               'attacker', pa.nickname, 'target', pt.nickname,
               'mine', a.attacker_id = v_player.id) order by a.id)
        from public.attacks a
        join public.room_players pa on pa.id = a.attacker_id
        join public.room_players pt on pt.id = a.target_id
       where a.room_id = v_room.id and a.status <> 'pending'
         and a.resolved_at > now() - interval '30 seconds'
         and (a.attacker_id = v_player.id or a.target_id = v_player.id)), '[]'::jsonb)
  );
end $$;

-- -----------------------------------------------------------------------------
-- Guru: sakelar serangan antar siswa + monitor dengan posisi & kabar serangan.
-- -----------------------------------------------------------------------------
create or replace function public.set_room_attacks(p_room_id uuid, p_enabled boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.rooms set attacks_enabled = coalesce(p_enabled, true)
   where id = p_room_id and host_id = auth.uid();
  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
end $$;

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
  perform public.resolve_attacks(p_room_id);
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
               'last_seen', p.last_seen, 'energy', p.energy,
               'x', case when p.last_seen > now() - interval '10 seconds' then p.pos_x end,
               'z', case when p.last_seen > now() - interval '10 seconds' then p.pos_z end,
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
       where q.quiz_set_id = v_room.quiz_set_id), '[]'::jsonb),
    -- 12 serangan terakhir untuk "kabar serangan" di proyektor.
    'attacks', coalesce((
      select jsonb_agg(x order by (x->>'id')::bigint desc) from (
        select jsonb_build_object('id', a.id, 'status', a.status, 'points', a.points,
                                  'attacker', pa.nickname, 'target', pt.nickname,
                                  'at', coalesce(a.resolved_at, a.created_at)) as x
          from public.attacks a
          join public.room_players pa on pa.id = a.attacker_id
          join public.room_players pt on pt.id = a.target_id
         where a.room_id = v_room.id
         order by a.id desc limit 12) t), '[]'::jsonb)
  );
end $$;

-- -----------------------------------------------------------------------------
-- Hak eksekusi
-- -----------------------------------------------------------------------------
revoke execute on function
  public.player_id_from_token(text),
  public.choices_for(public.player_questions),
  public.resolve_attacks(uuid),
  public.attack_hit(bigint),
  public.use_skill(text, text),
  public.duel_monster(text, integer, integer),
  public.send_monster(text, uuid),
  public.defend_attack(text, bigint, integer),
  public.poll_room(text, real, real),
  public.set_room_attacks(uuid, boolean)
from public, anon, authenticated;

grant execute on function
  public.use_skill(text, text),
  public.duel_monster(text, integer, integer),
  public.send_monster(text, uuid),
  public.defend_attack(text, bigint, integer),
  public.poll_room(text, real, real)
to anon, authenticated;

grant execute on function public.set_room_attacks(uuid, boolean) to authenticated;
