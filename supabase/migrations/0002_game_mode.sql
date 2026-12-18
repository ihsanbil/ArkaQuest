-- =============================================================================
-- ArkaQuest — 0002: mode permainan per kelas
--
-- Guru memilih satu mode untuk seluruh kelas. Server tidak peduli mode:
-- aturan soal, poin, dan finis tetap sama (lihat 0001). Mode hanya menentukan
-- dunia 3D yang dimainkan siswa dan label progres di monitor guru.
--   petualangan : Lembah Pahlawan (gerbang, simpang, jembatan, Penjaga Candi)
--   kurir       : Lari Kurir Proklamasi (lari 3 lajur)
--   sungai      : Arung Sungai (perahu, cabang 3 arus)
--   menara      : Panjat Menara Merdeka (pijakan jawaban)
--   benteng     : Pertahanan Benteng (3 meriam, kapal datang)
-- =============================================================================

alter table public.rooms
  add column game_mode text not null default 'petualangan'
  check (game_mode in ('petualangan', 'kurir', 'sungai', 'menara', 'benteng'));

-- Ganti mode selama kelas masih di lobi (guru bisa berubah pikiran sebelum Mulai).
create or replace function public.set_room_mode(p_room_id uuid, p_game_mode text)
returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare v_room public.rooms;
begin
  if p_game_mode not in ('petualangan', 'kurir', 'sungai', 'menara', 'benteng') then
    raise exception 'MODE_INVALID' using errcode = '22023';
  end if;
  update public.rooms set game_mode = p_game_mode
   where id = p_room_id and host_id = auth.uid() and status = 'lobby'
  returning * into v_room;
  if v_room.id is null then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  return v_room;
end $$;

-- Sama dengan 0001, ditambah room.game_mode supaya siswa masuk ke dunia yang benar.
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
      'question_count', v_room.question_count, 'game_mode', v_room.game_mode,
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

revoke execute on function public.set_room_mode(uuid, text) from public, anon;
grant execute on function public.set_room_mode(uuid, text) to authenticated;
