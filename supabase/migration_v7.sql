-- ============================================================
--  ZAKI · Migration v7
--  Loup-Garou: غرف + أدوار مخفية + State Machine على السيرفر
--  ------------------------------------------------------------
--  - كل منطق اللعبة (الأدوار، المؤقتات، التصويت، الاغتيال، الفوز)
--    يُنفَّذ داخل دوال SECURITY DEFINER في قاعدة البيانات.
--  - جدول loup_players يحتوي الأدوار ولا يوجد له أي policy قراءة
--    مباشرة؛ العميل لا يستلم إلا حالته الخاصة عبر _loup_state.
--  - شغّل هذا الملف من Supabase Dashboard → SQL Editor.
--  - آمن للتشغيل أكثر من مرة (idempotent).
-- ============================================================

-- ============================================================
--  1) الجداول
-- ============================================================

create table if not exists public.loup_rooms (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique,
  name              text not null,
  password          text not null default '',
  max_players       int  not null,
  wolves            int  not null,
  phase             text not null default 'waiting',
  round             int  not null default 0,
  phase_ends_at     timestamptz,
  countdown_ends_at timestamptz,
  winner            text,
  hunter_id         uuid,
  resume_phase      text,
  host_id           uuid not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint loup_rooms_max_check check (max_players in (6, 8, 10)),
  constraint loup_rooms_wolves_check check (
    (max_players = 6  and wolves = 1) or
    (max_players = 8  and wolves in (1, 2)) or
    (max_players = 10 and wolves in (1, 2, 3))
  )
);

create table if not exists public.loup_players (
  room_id          uuid not null references public.loup_rooms (id) on delete cascade,
  user_id          uuid not null,
  name             text not null,
  gender           text not null default 'male',
  avatar           text not null default 'loupgarou/avatars/01.png',
  role             text check (role is null or role in ('wolf','villager','hunter','witcher','salva','araf')),
  alive            boolean not null default true,
  is_mayor         boolean not null default false,
  confirmed        boolean not null default false,
  is_host          boolean not null default false,
  mic_on           boolean not null default false,
  heal_used        boolean not null default false,
  poison_used      boolean not null default false,
  last_seen_at     timestamptz not null default now(),
  disconnected_at  timestamptz,
  eliminated_at    timestamptz,
  eliminated_phase text,
  eliminated_round int,
  joined_at        timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.loup_actions (
  id          bigint generated always as identity primary key,
  room_id     uuid not null references public.loup_rooms (id) on delete cascade,
  round       int  not null default 0,
  phase       text not null,
  action_type text not null,
  actor_id    uuid not null,
  target_id   uuid,
  created_at  timestamptz not null default now(),
  constraint loup_actions_unique unique (room_id, round, phase, action_type, actor_id)
);

create table if not exists public.loup_events (
  id         bigint generated always as identity primary key,
  room_id    uuid not null references public.loup_rooms (id) on delete cascade,
  round      int  not null default 0,
  kind       text not null,
  key        text not null,
  params     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.loup_messages (
  id         bigint generated always as identity primary key,
  room_id    uuid not null references public.loup_rooms (id) on delete cascade,
  user_id    uuid not null,
  name       text not null,
  body       text not null,
  phase      text not null default '',
  round      int  not null default 0,
  created_at timestamptz not null default now()
);

alter table public.loup_messages add column if not exists phase text not null default '';
alter table public.loup_messages add column if not exists round int not null default 0;
alter table public.loup_rooms add column if not exists started_manually boolean not null default false;

create index if not exists loup_players_room_idx  on public.loup_players (room_id);
create index if not exists loup_players_user_idx  on public.loup_players (user_id);
create index if not exists loup_actions_room_idx  on public.loup_actions (room_id, round, phase);
create index if not exists loup_events_room_idx   on public.loup_events (room_id, id desc);
create index if not exists loup_messages_room_idx on public.loup_messages (room_id, id desc);

alter table public.loup_rooms    enable row level security;
alter table public.loup_players  enable row level security;
alter table public.loup_actions  enable row level security;
alter table public.loup_events   enable row level security;
alter table public.loup_messages enable row level security;

revoke all on public.loup_rooms, public.loup_players, public.loup_actions,
              public.loup_events, public.loup_messages
  from anon, authenticated;

-- ============================================================
--  2) دوال مساعدة داخلية
-- ============================================================

create or replace function public._loup_nick(p text)
returns text
language sql
immutable
as $$
  select coalesce(nullif(left(trim(coalesce(p, '')), 20), ''), 'Player');
$$;

create or replace function public._loup_gender(p text)
returns text
language sql
immutable
as $$
  select case when lower(coalesce(p, '')) = 'female' then 'female' else 'male' end;
$$;

create or replace function public._loup_avatar(p text)
returns text
language sql
immutable
as $$
  select case
    when coalesce(p, '') ~ '^loupgarou/avatars/(0[1-9]|1[0-8])\.png$' then p
    else 'loupgarou/avatars/01.png'
  end;
$$;

create or replace function public._loup_add_event(
  p_room uuid, p_round int, p_kind text, p_key text, p_params jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.loup_events (room_id, round, kind, key, params)
  values (p_room, coalesce(p_round, 0), p_kind, p_key, coalesce(p_params, '{}'::jsonb));
end;
$$;

-- هل انتهت اللعبة؟ (تُحدّث الغرفة وتُسجّل إعلان نظام)
create or replace function public._loup_finish_if_over(p_room uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.loup_rooms%rowtype;
  v_alive int;
  v_wolves int;
begin
  select * into r from public.loup_rooms where id = p_room;
  if not found then return true; end if;
  if r.phase = 'ended' then return true; end if;
  if r.phase in ('waiting','starting') then return false; end if;

  select
    count(*) filter (where alive),
    count(*) filter (where alive and role = 'wolf')
  into v_alive, v_wolves
  from public.loup_players
  where room_id = p_room;

  if v_wolves = 0 then
    update public.loup_rooms
       set phase = 'ended', winner = 'villagers',
           phase_ends_at = null, countdown_ends_at = null,
           hunter_id = null, resume_phase = null, updated_at = now()
     where id = p_room;
    perform public._loup_add_event(p_room, r.round, 'gameover', 'loup.event.villagersWin', '{}'::jsonb);
    return true;
  elsif v_alive > 0 and v_wolves >= (v_alive - v_wolves) then
    update public.loup_rooms
       set phase = 'ended', winner = 'wolves',
           phase_ends_at = null, countdown_ends_at = null,
           hunter_id = null, resume_phase = null, updated_at = now()
     where id = p_room;
    perform public._loup_add_event(p_room, r.round, 'gameover', 'loup.event.wolvesWin', '{}'::jsonb);
    return true;
  end if;
  return false;
end;
$$;

-- ============================================================
--  3) محرك الحالة (State Machine)
-- ============================================================

create or replace function public._loup_advance(p_room uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.loup_rooms%rowtype;
  v_now timestamptz := now();
  v_total int;
  v_alive int;
  v_max int;
  v_ids uuid[];
  v_roles text[];
  v_i int;
  v_target uuid;
  v_protect uuid;
  v_heal uuid;
  v_poison uuid;
  v_dead uuid[] := '{}'::uuid[];
  v_dead_id uuid;
  v_dead_name text;
  v_any_death boolean := false;
  v_changed boolean;
  v_expected int;
  v_voted int;
  v_count int;
  v_tie_count int;
  v_hunter uuid;
  v_rec record;
begin
  select * into r from public.loup_rooms where id = p_room for update;
  if not found then return; end if;
  v_now := now();

  -- 1) رصد انقطاع اللاعبين (بدون نبضة منذ 9 ثوانٍ)
  update public.loup_players
     set disconnected_at = v_now, mic_on = false
   where room_id = p_room
     and disconnected_at is null
     and last_seen_at < v_now - interval '9 seconds';

  -- 2) تنظيف لوبي / استبعاد تلقائي بعد 40 ثانية انقطاع
  if r.phase in ('waiting', 'starting') then
    delete from public.loup_players
     where room_id = p_room
       and disconnected_at is not null
       and v_now - disconnected_at >= interval '40 seconds';

    if not exists (select 1 from public.loup_players where room_id = p_room) then
      delete from public.loup_rooms where id = p_room;
      return;
    end if;

    if not exists (
      select 1 from public.loup_players where room_id = p_room and user_id = r.host_id
    ) then
      select user_id into v_target
      from public.loup_players
      where room_id = p_room
      order by joined_at, user_id
      limit 1;
      if v_target is not null then
        update public.loup_rooms
           set host_id = v_target, updated_at = v_now
         where id = p_room;
        update public.loup_players
           set is_host = (user_id = v_target)
         where room_id = p_room;
      end if;
    end if;

    if r.phase = 'starting' then
      select count(*) into v_total from public.loup_players where room_id = p_room;
      if v_total < r.max_players and not r.started_manually then
        update public.loup_rooms
           set phase = 'waiting', countdown_ends_at = null, started_manually = false, updated_at = v_now
         where id = p_room;
        perform public._loup_add_event(p_room, r.round, 'lobby', 'loup.event.countdownCancel', '{}'::jsonb);
        return;
      end if;
    else
      select count(*) into v_total from public.loup_players where room_id = p_room;
      if v_total >= r.max_players then
        update public.loup_rooms
           set phase = 'starting', countdown_ends_at = v_now + interval '6 seconds',
               started_manually = false, updated_at = v_now
         where id = p_room;
        r.phase := 'starting';
        r.countdown_ends_at := v_now + interval '6 seconds';
        perform public._loup_add_event(p_room, r.round, 'lobby', 'loup.event.countdownStart', '{}'::jsonb);
      end if;
    end if;

    if r.phase <> 'starting' then return; end if;
  else
    -- استبعاد تلقائي أثناء الماتش
    if r.phase not in ('ended') then
      for v_dead_id in
        select user_id
        from public.loup_players
        where room_id = p_room
          and alive
          and disconnected_at is not null
          and v_now - disconnected_at >= interval '40 seconds'
      loop
        update public.loup_players
           set alive = false, eliminated_at = v_now, eliminated_phase = 'disconnect',
               eliminated_round = r.round, is_mayor = false, mic_on = false
         where room_id = p_room and user_id = v_dead_id and alive;
        if found then
          select name into v_dead_name
          from public.loup_players
          where room_id = p_room and user_id = v_dead_id;
          perform public._loup_add_event(
            p_room, r.round, 'eliminated', 'loup.event.eliminatedDisconnect',
            jsonb_build_object('name', coalesce(v_dead_name, '?'))
          );
          v_any_death := true;
        end if;
      end loop;

      if v_any_death then
        if public._loup_finish_if_over(p_room) then return; end if;
      end if;
    end if;
  end if;

  -- 3) بدء اللعبة وتوزيع الأدوار
  if r.phase = 'starting' then
    if r.countdown_ends_at is not null and v_now < r.countdown_ends_at then return; end if;

    select count(*) into v_total from public.loup_players where room_id = p_room;
    if v_total < r.max_players and not r.started_manually then
      update public.loup_rooms
         set phase = 'waiting', countdown_ends_at = null, started_manually = false, updated_at = v_now
       where id = p_room;
      perform public._loup_add_event(p_room, r.round, 'lobby', 'loup.event.countdownCancel', '{}'::jsonb);
      return;
    end if;

    v_roles := array[]::text[];
    for v_i in 1..r.wolves loop
      v_roles := array_append(v_roles, 'wolf');
    end loop;
    v_roles := array_append(v_roles, 'hunter');
    v_roles := array_append(v_roles, 'witcher');
    v_roles := array_append(v_roles, 'salva');
    v_roles := array_append(v_roles, 'araf');
    while coalesce(array_length(v_roles, 1), 0) < v_total loop
      v_roles := array_append(v_roles, 'villager');
    end loop;
    v_roles := v_roles[1:v_total];

    select array_agg(user_id order by random()) into v_ids
    from public.loup_players where room_id = p_room;

    for v_i in 1..v_total loop
      update public.loup_players
         set role = v_roles[v_i],
             alive = true,
             is_mayor = false,
             confirmed = false,
             mic_on = false,
             heal_used = false,
             poison_used = false,
             disconnected_at = null,
             last_seen_at = v_now,
             eliminated_at = null,
             eliminated_phase = null,
             eliminated_round = null
       where room_id = p_room and user_id = v_ids[v_i];
    end loop;

    delete from public.loup_actions where room_id = p_room;
    delete from public.loup_messages where room_id = p_room;
    delete from public.loup_events where room_id = p_room;

    update public.loup_rooms
       set phase = 'reveal', round = 0, phase_ends_at = null, countdown_ends_at = null,
           started_manually = false, winner = null, hunter_id = null, resume_phase = null, updated_at = v_now
     where id = p_room;
    perform public._loup_add_event(p_room, 0, 'phase', 'loup.event.rolesRevealed', '{}'::jsonb);
    return;
  end if;

  -- 4) كشف الأدوار → انتخاب العمدة بعد تأكيد الجميع
  if r.phase = 'reveal' then
    if not exists (
      select 1 from public.loup_players where room_id = p_room and confirmed = false and alive
    ) then
      update public.loup_rooms
         set phase = 'mayor', round = 0, phase_ends_at = v_now + interval '45 seconds', updated_at = v_now
       where id = p_room;
      perform public._loup_add_event(p_room, 0, 'phase', 'loup.event.mayorStart', '{}'::jsonb);
    end if;
    return;
  end if;

  -- 5) انتخاب العمدة
  if r.phase = 'mayor' then
    select count(*) into v_total
    from public.loup_players where room_id = p_room and alive;
    select count(distinct a.actor_id) into v_voted
    from public.loup_actions a
    join public.loup_players p
      on p.room_id = a.room_id and p.user_id = a.actor_id and p.alive
    where a.room_id = p_room and a.round = r.round and a.phase = 'mayor'
      and a.action_type = 'mayor_vote';

    if v_voted < v_total and (r.phase_ends_at is null or v_now < r.phase_ends_at) then
      return;
    end if;

    select a.target_id into v_target
    from public.loup_actions a
    join public.loup_players p
      on p.room_id = a.room_id and p.user_id = a.target_id and p.alive
    where a.room_id = p_room and a.round = r.round and a.phase = 'mayor'
      and a.action_type = 'mayor_vote'
    group by a.target_id
    order by count(*) desc, random()
    limit 1;

    if v_target is null then
      select user_id into v_target
      from public.loup_players
      where room_id = p_room and alive
      order by random()
      limit 1;
    end if;

    if v_target is not null then
      update public.loup_players set is_mayor = false where room_id = p_room;
      update public.loup_players set is_mayor = true
       where room_id = p_room and user_id = v_target;
      select name into v_dead_name
      from public.loup_players where room_id = p_room and user_id = v_target;
      perform public._loup_add_event(
        p_room, r.round, 'mayor', 'loup.event.mayorElected',
        jsonb_build_object('name', coalesce(v_dead_name, '?'))
      );
    end if;

    update public.loup_rooms
       set phase = 'night', round = 1, phase_ends_at = v_now + interval '40 seconds',
           hunter_id = null, resume_phase = null, updated_at = v_now
     where id = p_room;
    perform public._loup_add_event(p_room, 1, 'phase', 'loup.event.nightStart', '{}'::jsonb);
    return;
  end if;

  -- 6) الليل
  if r.phase = 'night' then
    v_changed := true;

    -- كل الذئاب الأحياء يجب أن يصوّتوا لضحية
    select count(*) into v_expected
    from public.loup_players
    where room_id = p_room and alive and role = 'wolf';

    select count(distinct a.actor_id) into v_voted
    from public.loup_actions a
    join public.loup_players p
      on p.room_id = a.room_id and p.user_id = a.actor_id and p.alive and p.role = 'wolf'
    where a.room_id = p_room and a.round = r.round and a.phase = 'night'
      and a.action_type = 'wolf_vote' and a.target_id is not null;

    if v_expected = 0 or v_voted < v_expected then v_changed := false; end if;

    if v_changed and exists (
      select 1 from public.loup_players p
      where p.room_id = p_room and p.alive and p.role = 'salva'
        and not exists (
          select 1 from public.loup_actions a
          where a.room_id = p_room and a.round = r.round and a.phase = 'night'
            and a.actor_id = p.user_id and a.action_type in ('protect','skip')
        )
    ) then v_changed := false; end if;

    if v_changed and exists (
      select 1 from public.loup_players p
      where p.room_id = p_room and p.alive and p.role = 'araf'
        and not exists (
          select 1 from public.loup_actions a
          where a.room_id = p_room and a.round = r.round and a.phase = 'night'
            and a.actor_id = p.user_id and a.action_type in ('seer','skip')
        )
    ) then v_changed := false; end if;

    if v_changed and exists (
      select 1 from public.loup_players p
      where p.room_id = p_room and p.alive and p.role = 'witcher'
        and not exists (
          select 1 from public.loup_actions a
          where a.room_id = p_room and a.round = r.round and a.phase = 'night'
            and a.actor_id = p.user_id and a.action_type in ('heal','poison','skip')
        )
    ) then v_changed := false; end if;

    if not v_changed and (r.phase_ends_at is null or v_now < r.phase_ends_at) then
      return;
    end if;

    -- ضحية الذئاب
    select a.target_id into v_target
    from public.loup_actions a
    join public.loup_players ap
      on ap.room_id = a.room_id and ap.user_id = a.actor_id and ap.alive and ap.role = 'wolf'
    join public.loup_players tp
      on tp.room_id = a.room_id and tp.user_id = a.target_id and tp.alive and tp.role <> 'wolf'
    where a.room_id = p_room and a.round = r.round and a.phase = 'night'
      and a.action_type = 'wolf_vote' and a.target_id is not null
    group by a.target_id
    order by count(*) desc, random()
    limit 1;

    -- حماية الحامي
    select a.target_id into v_protect
    from public.loup_actions a
    join public.loup_players ap
      on ap.room_id = a.room_id and ap.user_id = a.actor_id and ap.alive and ap.role = 'salva'
    where a.room_id = p_room and a.round = r.round and a.phase = 'night'
      and a.action_type = 'protect' and a.target_id is not null
    limit 1;

    -- جرعة الساحر
    select a.target_id into v_heal
    from public.loup_actions a
    join public.loup_players ap
      on ap.room_id = a.room_id and ap.user_id = a.actor_id and ap.alive and ap.role = 'witcher'
    where a.room_id = p_room and a.round = r.round and a.phase = 'night'
      and a.action_type = 'heal' and a.target_id is not null
      and ap.heal_used = false
    limit 1;

    select a.target_id into v_poison
    from public.loup_actions a
    join public.loup_players ap
      on ap.room_id = a.room_id and ap.user_id = a.actor_id and ap.alive and ap.role = 'witcher'
    where a.room_id = p_room and a.round = r.round and a.phase = 'night'
      and a.action_type = 'poison' and a.target_id is not null
      and ap.poison_used = false
    limit 1;

    v_dead := '{}'::uuid[];

    if v_target is not null then
      if (v_protect is not null and v_protect = v_target)
         or (v_heal is not null and v_heal = v_target) then
        null; -- نجت الضحية
      else
        v_dead := array_append(v_dead, v_target);
      end if;
    end if;

    if v_poison is not null and not (v_poison = any(v_dead)) then
      v_dead := array_append(v_dead, v_poison);
    end if;

    -- استهلاك الجرعات المستخدمة
    update public.loup_players p
       set heal_used = true
     where p.room_id = p_room and p.alive and p.role = 'witcher'
       and exists (
         select 1 from public.loup_actions a
         where a.room_id = p_room and a.round = r.round and a.phase = 'night'
           and a.actor_id = p.user_id and a.action_type = 'heal' and a.target_id is not null
       );

    update public.loup_players p
       set poison_used = true
     where p.room_id = p_room and p.alive and p.role = 'witcher'
       and exists (
         select 1 from public.loup_actions a
         where a.room_id = p_room and a.round = r.round and a.phase = 'night'
           and a.actor_id = p.user_id and a.action_type = 'poison' and a.target_id is not null
       );

    v_hunter := null;
    v_any_death := false;

    foreach v_dead_id in array v_dead loop
      update public.loup_players
         set alive = false, eliminated_at = v_now, eliminated_phase = 'night',
             eliminated_round = r.round, is_mayor = false, mic_on = false
       where room_id = p_room and user_id = v_dead_id and alive;
      if found then
        v_any_death := true;
        select name into v_dead_name
        from public.loup_players where room_id = p_room and user_id = v_dead_id;
        if exists (
          select 1 from public.loup_players
          where room_id = p_room and user_id = v_dead_id and role = 'hunter'
        ) then
          v_hunter := v_dead_id;
        end if;
        perform public._loup_add_event(
          p_room, r.round, 'eliminated', 'loup.event.eliminatedNight',
          jsonb_build_object('name', coalesce(v_dead_name, '?'))
        );
      end if;
    end loop;

    if not v_any_death then
      perform public._loup_add_event(p_room, r.round, 'eliminated', 'loup.event.nightSaved', '{}'::jsonb);
    end if;

    if public._loup_finish_if_over(p_room) then return; end if;

    if v_hunter is not null then
      update public.loup_rooms
         set phase = 'hunter', hunter_id = v_hunter, resume_phase = 'day',
             phase_ends_at = v_now + interval '25 seconds', updated_at = v_now
       where id = p_room;
      perform public._loup_add_event(p_room, r.round, 'phase', 'loup.event.hunterTurn', '{}'::jsonb);
      return;
    end if;

    update public.loup_rooms
       set phase = 'day', phase_ends_at = v_now + interval '25 seconds',
           hunter_id = null, resume_phase = null, updated_at = v_now
     where id = p_room;
    perform public._loup_add_event(p_room, r.round, 'phase', 'loup.event.dayStart', '{}'::jsonb);
    return;
  end if;

  -- 7) النهار (نقاش) → التصويت
  if r.phase = 'day' then
    if r.phase_ends_at is not null and v_now >= r.phase_ends_at then
      update public.loup_rooms
         set phase = 'voting', phase_ends_at = v_now + interval '30 seconds', updated_at = v_now
       where id = p_room;
      perform public._loup_add_event(p_room, r.round, 'phase', 'loup.event.votingStart', '{}'::jsonb);
    end if;
    return;
  end if;

  -- 8) التصويت اليومي
  if r.phase = 'voting' then
    select count(*) into v_alive
    from public.loup_players where room_id = p_room and alive;

    select count(distinct a.actor_id) into v_voted
    from public.loup_actions a
    join public.loup_players p
      on p.room_id = a.room_id and p.user_id = a.actor_id and p.alive
    where a.room_id = p_room and a.round = r.round and a.phase = 'voting'
      and a.action_type = 'day_vote' and a.target_id is not null;

    if v_alive > 0 and v_voted < v_alive
       and (r.phase_ends_at is null or v_now < r.phase_ends_at) then
      return;
    end if;

    select max(c) into v_count
    from (
      select count(*) as c
      from public.loup_actions a
      join public.loup_players ap
        on ap.room_id = a.room_id and ap.user_id = a.actor_id and ap.alive
      join public.loup_players tp
        on tp.room_id = a.room_id and tp.user_id = a.target_id and tp.alive
      where a.room_id = p_room and a.round = r.round and a.phase = 'voting'
        and a.action_type = 'day_vote' and a.target_id is not null
      group by a.target_id
    ) t;

    if v_count is null then
      perform public._loup_add_event(p_room, r.round, 'vote', 'loup.event.voteTie', '{}'::jsonb);
    else
      select count(*) into v_tie_count
      from (
        select a.target_id
        from public.loup_actions a
        join public.loup_players ap
          on ap.room_id = a.room_id and ap.user_id = a.actor_id and ap.alive
        join public.loup_players tp
          on tp.room_id = a.room_id and tp.user_id = a.target_id and tp.alive
        where a.room_id = p_room and a.round = r.round and a.phase = 'voting'
          and a.action_type = 'day_vote' and a.target_id is not null
        group by a.target_id
        having count(*) = v_count
      ) q;

      if v_tie_count > 1 then
        perform public._loup_add_event(p_room, r.round, 'vote', 'loup.event.voteTie', '{}'::jsonb);
      else
        select a.target_id into v_target
        from public.loup_actions a
        join public.loup_players ap
          on ap.room_id = a.room_id and ap.user_id = a.actor_id and ap.alive
        join public.loup_players tp
          on tp.room_id = a.room_id and tp.user_id = a.target_id and tp.alive
        where a.room_id = p_room and a.round = r.round and a.phase = 'voting'
          and a.action_type = 'day_vote' and a.target_id is not null
        group by a.target_id
        order by count(*) desc
        limit 1;

        update public.loup_players
           set alive = false, eliminated_at = v_now, eliminated_phase = 'vote',
               eliminated_round = r.round, is_mayor = false, mic_on = false
         where room_id = p_room and user_id = v_target and alive;
        select name into v_dead_name
        from public.loup_players where room_id = p_room and user_id = v_target;
        perform public._loup_add_event(
          p_room, r.round, 'eliminated', 'loup.event.eliminatedVote',
          jsonb_build_object('name', coalesce(v_dead_name, '?'))
        );

        if public._loup_finish_if_over(p_room) then return; end if;

        if exists (
          select 1 from public.loup_players
          where room_id = p_room and user_id = v_target and role = 'hunter'
        ) then
          update public.loup_rooms
             set phase = 'hunter', hunter_id = v_target, resume_phase = 'night',
                 phase_ends_at = v_now + interval '25 seconds', updated_at = v_now
           where id = p_room;
          perform public._loup_add_event(p_room, r.round, 'phase', 'loup.event.hunterTurn', '{}'::jsonb);
          return;
        end if;
      end if;
    end if;

    update public.loup_rooms
       set phase = 'night', round = r.round + 1,
           phase_ends_at = v_now + interval '40 seconds',
           hunter_id = null, resume_phase = null, updated_at = v_now
     where id = p_room;
    perform public._loup_add_event(p_room, r.round + 1, 'phase', 'loup.event.nightStart', '{}'::jsonb);
    return;
  end if;

  -- 9) دور الصياد
  if r.phase = 'hunter' then
    if r.hunter_id is null then
      update public.loup_rooms
         set phase = 'day', hunter_id = null, resume_phase = null,
             phase_ends_at = v_now + interval '25 seconds', updated_at = v_now
       where id = p_room;
      return;
    end if;

    select a.target_id into v_target
    from public.loup_actions a
    where a.room_id = p_room and a.round = r.round and a.phase = 'hunter'
      and a.action_type = 'hunter_shoot' and a.actor_id = r.hunter_id
    limit 1;

    if not exists (
      select 1 from public.loup_actions
      where room_id = p_room and round = r.round and phase = 'hunter'
        and action_type = 'hunter_shoot' and actor_id = r.hunter_id
    ) and (r.phase_ends_at is null or v_now < r.phase_ends_at) then
      return;
    end if;

    if v_target is not null then
      update public.loup_players
         set alive = false, eliminated_at = v_now, eliminated_phase = 'hunter',
             eliminated_round = r.round, is_mayor = false, mic_on = false
       where room_id = p_room and user_id = v_target and alive;
      if found then
        select name into v_dead_name
        from public.loup_players where room_id = p_room and user_id = v_target;
        perform public._loup_add_event(
          p_room, r.round, 'eliminated', 'loup.event.eliminatedHunter',
          jsonb_build_object('name', coalesce(v_dead_name, '?'))
        );
      end if;
    end if;

    if public._loup_finish_if_over(p_room) then return; end if;

    if r.resume_phase = 'night' then
      update public.loup_rooms
         set phase = 'night', round = r.round + 1,
             phase_ends_at = v_now + interval '40 seconds',
             hunter_id = null, resume_phase = null, updated_at = v_now
       where id = p_room;
      perform public._loup_add_event(p_room, r.round + 1, 'phase', 'loup.event.nightStart', '{}'::jsonb);
    else
      update public.loup_rooms
         set phase = 'day', phase_ends_at = v_now + interval '25 seconds',
             hunter_id = null, resume_phase = null, updated_at = v_now
       where id = p_room;
      perform public._loup_add_event(p_room, r.round, 'phase', 'loup.event.dayStart', '{}'::jsonb);
    end if;
    return;
  end if;
end;
$$;

-- ============================================================
--  4) حالة آمنة للعميل (لا تكشف أدوار الآخرين)
-- ============================================================

create or replace function public._loup_state(p_room uuid, p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.loup_rooms%rowtype;
  me public.loup_players%rowtype;
  v_now timestamptz := now();
  v_players jsonb := '[]'::jsonb;
  v_events jsonb;
  v_messages jsonb;
  v_p record;
  v_voice boolean;
  v_phase text;
  v_total int;
  v_alive int;
  v_all_ids uuid[];
  v_alive_ids uuid[];
  v_dead_ids uuid[];
  v_wolf_ids uuid[];
  v_active_ids uuid[];
  v_can_speak boolean := false;
  v_can_hear uuid[] := '{}'::uuid[];
  v_heard_by uuid[] := '{}'::uuid[];
  v_viewer_wolf boolean;
  v_actions jsonb;
  v_seer jsonb;
  v_wolfmates jsonb := '[]'::jsonb;
  v_potions jsonb;
begin
  select * into r from public.loup_rooms where id = p_room;
  if not found then return null; end if;

  select * into me from public.loup_players where room_id = p_room and user_id = p_uid;
  if not found then return null; end if;

  v_phase := r.phase;
  v_viewer_wolf := (me.role = 'wolf' and me.alive);

  for v_p in
    select * from public.loup_players
    where room_id = p_room
    order by joined_at, user_id
  loop
    if v_phase in ('waiting','starting','reveal','mayor') then
      v_voice := true;
    elsif v_phase = 'night' then
      v_voice := v_viewer_wolf and v_p.role = 'wolf' and v_p.alive;
    elsif v_phase in ('day','voting') then
      v_voice := v_p.alive;
    elsif v_phase = 'hunter' then
      v_voice := v_p.alive or v_p.user_id = r.hunter_id;
    else
      v_voice := false;
    end if;

    v_players := v_players || jsonb_build_array(jsonb_build_object(
      'user_id', v_p.user_id,
      'name', v_p.name,
      'gender', v_p.gender,
      'avatar', v_p.avatar,
      'alive', v_p.alive,
      'is_mayor', v_p.is_mayor,
      'is_host', v_p.is_host,
      'confirmed', v_p.confirmed,
      'mic', (v_p.mic_on and v_voice),
      'disconnected', v_p.disconnected_at is not null,
      'voice', v_voice
    ));
  end loop;

  select count(*), count(*) filter (where alive)
    into v_total, v_alive
  from public.loup_players where room_id = p_room;

  -- صلاحيات الصوت (قناة الذئاب ليلاً / الصمت لغير الذئاب / الموتى مستمعون نهارًا)
  if v_phase in ('waiting','starting','reveal','mayor') then
    select coalesce(array_agg(user_id order by user_id), '{}'::uuid[]) into v_all_ids
    from public.loup_players where room_id = p_room;
    v_can_speak := true;
    v_can_hear := v_all_ids;
    v_heard_by := v_all_ids;
  elsif v_phase = 'night' then
    if v_viewer_wolf then
      select coalesce(array_agg(user_id order by user_id), '{}'::uuid[]) into v_wolf_ids
      from public.loup_players
      where room_id = p_room and alive and role = 'wolf';
      v_can_speak := true;
      v_can_hear := v_wolf_ids;
      v_heard_by := v_wolf_ids;
    end if;
  elsif v_phase in ('day','voting') then
    select
      coalesce(array_agg(user_id order by user_id) filter (where alive), '{}'::uuid[]),
      coalesce(array_agg(user_id order by user_id) filter (where not alive), '{}'::uuid[])
      into v_alive_ids, v_dead_ids
    from public.loup_players where room_id = p_room;
    if me.alive then
      v_can_speak := true;
      v_can_hear := v_alive_ids;
      v_heard_by := v_alive_ids || v_dead_ids;
    else
      v_can_speak := false;
      v_can_hear := v_alive_ids;
      v_heard_by := '{}'::uuid[];
    end if;
  elsif v_phase = 'hunter' then
    select coalesce(array_agg(user_id order by user_id) filter (where alive or user_id = r.hunter_id), '{}'::uuid[])
      into v_active_ids
    from public.loup_players where room_id = p_room;
    if me.alive or me.user_id = r.hunter_id then
      v_can_speak := true;
      v_can_hear := v_active_ids;
      v_heard_by := v_active_ids;
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'type', action_type,
    'target_id', target_id
  )), '[]'::jsonb)
  into v_actions
  from public.loup_actions
  where room_id = p_room and round = r.round and phase = r.phase
    and actor_id = p_uid;

  if me.role = 'witcher' then
    v_potions := jsonb_build_object('heal', not me.heal_used, 'poison', not me.poison_used);
  end if;

  if me.role = 'araf' then
    select jsonb_build_object(
      'target_id', a.target_id,
      'name', tp.name,
      'role', tp.role
    )
    into v_seer
    from public.loup_actions a
    join public.loup_players tp
      on tp.room_id = a.room_id and tp.user_id = a.target_id
    where a.room_id = p_room and a.round = r.round and a.phase = 'night'
      and a.actor_id = p_uid and a.action_type = 'seer' and a.target_id is not null
    order by a.created_at desc
    limit 1;
  end if;

  if me.role = 'wolf' and me.alive and v_phase = 'night' then
    select coalesce(jsonb_agg(p.user_id order by p.user_id), '[]'::jsonb)
    into v_wolfmates
    from public.loup_players p
    where p.room_id = p_room and p.alive and p.role = 'wolf' and p.user_id <> p_uid;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id,
    'round', q.round,
    'kind', q.kind,
    'key', q.key,
    'params', q.params,
    'created_at', q.created_at
  ) order by q.id), '[]'::jsonb)
  into v_events
  from (
    select * from public.loup_events
    where room_id = p_room
    order by id desc
    limit 40
  ) q;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id,
    'user_id', q.user_id,
    'name', q.name,
    'body', q.body,
    'phase', q.phase,
    'round', q.round,
    'created_at', q.created_at
  ) order by q.id), '[]'::jsonb)
  into v_messages
  from (
    select * from public.loup_messages m
    where m.room_id = p_room
      and (
        m.phase <> 'night'
        or (v_phase = 'night' and v_viewer_wolf and m.round = r.round)
      )
    order by m.id desc
    limit 50
  ) q;

  return jsonb_build_object(
    'server_now', v_now,
    'room', jsonb_build_object(
      'id', r.id,
      'code', r.code,
      'name', r.name,
      'password', r.password,
      'max_players', r.max_players,
      'wolves', r.wolves,
      'phase', r.phase,
      'round', r.round,
      'phase_ends_at', r.phase_ends_at,
      'countdown_ends_at', r.countdown_ends_at,
      'winner', r.winner,
      'hunter_id', r.hunter_id,
      'host_id', r.host_id,
      'total_count', v_total,
      'alive_count', v_alive
    ),
    'me', jsonb_build_object(
      'user_id', me.user_id,
      'name', me.name,
      'gender', me.gender,
      'avatar', me.avatar,
      'is_host', me.is_host,
      'is_mayor', me.is_mayor,
      'alive', me.alive,
      'role', me.role,
      'confirmed', me.confirmed,
      'mic', (me.mic_on and v_can_speak),
      'can_speak', v_can_speak,
      'audio', jsonb_build_object(
        'can_speak', v_can_speak,
        'can_hear', coalesce(to_jsonb(v_can_hear), '[]'::jsonb),
        'heard_by', coalesce(to_jsonb(v_heard_by), '[]'::jsonb)
      ),
      'actions', v_actions,
      'potions', v_potions,
      'seer', v_seer,
      'wolf_teammates', v_wolfmates
    ),
    'players', v_players,
    'events', v_events,
    'messages', v_messages
  );
end;
$$;

-- ============================================================
--  5) المغادرة
-- ============================================================

create or replace function public._loup_leave_core(p_room uuid, p_uid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.loup_rooms%rowtype;
  pl public.loup_players%rowtype;
  v_new_host uuid;
begin
  select * into r from public.loup_rooms where id = p_room for update;
  if not found then return; end if;

  select * into pl from public.loup_players where room_id = p_room and user_id = p_uid;
  if not found then return; end if;

  if r.phase in ('waiting','starting') then
    delete from public.loup_players where room_id = p_room and user_id = p_uid;
    perform public._loup_add_event(
      p_room, r.round, 'lobby', 'loup.event.playerLeft',
      jsonb_build_object('name', pl.name)
    );

    if not exists (select 1 from public.loup_players where room_id = p_room) then
      delete from public.loup_rooms where id = p_room;
      return;
    end if;

    if r.host_id = p_uid then
      select user_id into v_new_host
      from public.loup_players
      where room_id = p_room
      order by joined_at
      limit 1;
      if v_new_host is not null then
        update public.loup_rooms set host_id = v_new_host, updated_at = now() where id = p_room;
        update public.loup_players set is_host = (user_id = v_new_host) where room_id = p_room;
      end if;
    end if;

    if r.phase = 'starting' then
      update public.loup_rooms
         set phase = 'waiting', countdown_ends_at = null, started_manually = false, updated_at = now()
       where id = p_room;
      perform public._loup_add_event(p_room, r.round, 'lobby', 'loup.event.countdownCancel', '{}'::jsonb);
    end if;
    return;
  end if;

  if r.phase = 'ended' then
    delete from public.loup_players where room_id = p_room and user_id = p_uid;
    return;
  end if;

  if pl.alive then
    update public.loup_players
       set alive = false, eliminated_at = now(), eliminated_phase = 'leave',
           eliminated_round = r.round, is_mayor = false, mic_on = false,
           disconnected_at = now()
     where room_id = p_room and user_id = p_uid;
    perform public._loup_add_event(
      p_room, r.round, 'eliminated', 'loup.event.eliminatedLeft',
      jsonb_build_object('name', pl.name)
    );
    if not public._loup_finish_if_over(p_room) then
      perform public._loup_advance(p_room);
    end if;
  else
    update public.loup_players
       set mic_on = false, disconnected_at = coalesce(disconnected_at, now())
     where room_id = p_room and user_id = p_uid;
  end if;
end;
$$;

create or replace function public._loup_leave_user(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rec record;
begin
  for v_rec in
    select p.room_id, r.phase, p.alive
    from public.loup_players p
    join public.loup_rooms r on r.id = p.room_id
    where p.user_id = p_uid
  loop
    if v_rec.phase in ('waiting','starting','ended') or v_rec.alive then
      perform public._loup_leave_core(v_rec.room_id, p_uid);
    end if;
  end loop;
end;
$$;

-- ============================================================
--  6) الدوال العامة (RPC)
-- ============================================================

create or replace function public.loup_create_room(
  p_name text,
  p_password text,
  p_max_players int,
  p_wolves int,
  p_nick text,
  p_gender text,
  p_avatar text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room uuid;
  v_code text;
  v_try int := 0;
  v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  v_name := left(trim(coalesce(p_name, '')), 40);
  if char_length(v_name) < 1 then raise exception 'invalid_name'; end if;

  if p_max_players not in (6, 8, 10) then raise exception 'invalid_players'; end if;

  if not (
    (p_max_players = 6  and p_wolves = 1) or
    (p_max_players = 8  and p_wolves in (1, 2)) or
    (p_max_players = 10 and p_wolves in (1, 2, 3))
  ) then
    raise exception 'invalid_wolves';
  end if;

  if char_length(coalesce(p_password, '')) > 32 then raise exception 'invalid_password'; end if;

  perform public._loup_leave_user(v_uid);

  loop
    v_try := v_try + 1;
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.loup_rooms where code = v_code);
    if v_try > 30 then raise exception 'code_generation_failed'; end if;
  end loop;

  insert into public.loup_rooms (code, name, password, max_players, wolves, host_id)
  values (v_code, v_name, coalesce(p_password, ''), p_max_players, p_wolves, v_uid)
  returning id into v_room;

  insert into public.loup_players (room_id, user_id, name, gender, avatar, is_host, last_seen_at)
  values (
    v_room, v_uid, public._loup_nick(p_nick), public._loup_gender(p_gender),
    public._loup_avatar(p_avatar), true, now()
  );

  perform public._loup_add_event(v_room, 0, 'lobby', 'loup.event.roomCreated', '{}'::jsonb);

  return public._loup_state(v_room, v_uid);
end;
$$;

create or replace function public.loup_join_room(
  p_code text,
  p_password text,
  p_nick text,
  p_gender text,
  p_avatar text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.loup_rooms%rowtype;
  v_count int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_room
  from public.loup_rooms
  where code = upper(trim(coalesce(p_code, '')))
  for update;
  if not found then raise exception 'room_not_found'; end if;

  if v_room.password <> '' and coalesce(p_password, '') <> v_room.password then
    raise exception 'bad_password';
  end if;

  -- عضو سابق في نفس الغرفة: تحديث الملف والعودة
  if exists (
    select 1 from public.loup_players where room_id = v_room.id and user_id = v_uid
  ) then
    update public.loup_players
       set name = public._loup_nick(p_nick),
           gender = public._loup_gender(p_gender),
           avatar = public._loup_avatar(p_avatar),
           last_seen_at = now(),
           disconnected_at = null
     where room_id = v_room.id and user_id = v_uid;
    perform public._loup_advance(v_room.id);
    return public._loup_state(v_room.id, v_uid);
  end if;

  if v_room.phase not in ('waiting','starting') then
    raise exception 'room_in_progress';
  end if;

  select count(*) into v_count from public.loup_players where room_id = v_room.id;
  if v_count >= v_room.max_players then raise exception 'room_full'; end if;

  perform public._loup_leave_user(v_uid);

  insert into public.loup_players (room_id, user_id, name, gender, avatar, last_seen_at)
  values (
    v_room.id, v_uid, public._loup_nick(p_nick), public._loup_gender(p_gender),
    public._loup_avatar(p_avatar), now()
  );

  perform public._loup_add_event(
    v_room.id, v_room.round, 'lobby', 'loup.event.playerJoined',
    jsonb_build_object('name', public._loup_nick(p_nick))
  );

  if v_count + 1 >= v_room.max_players then
    update public.loup_rooms
       set phase = 'starting', countdown_ends_at = now() + interval '6 seconds',
           started_manually = false, updated_at = now()
     where id = v_room.id;
    perform public._loup_add_event(v_room.id, v_room.round, 'lobby', 'loup.event.countdownStart', '{}'::jsonb);
  end if;

  return public._loup_state(v_room.id, v_uid);
end;
$$;

create or replace function public.loup_get_state(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not exists (
    select 1 from public.loup_players where room_id = p_room_id and user_id = v_uid
  ) then
    raise exception 'not_in_room';
  end if;

  update public.loup_players
     set last_seen_at = now(), disconnected_at = null
   where room_id = p_room_id and user_id = v_uid;

  perform public._loup_advance(p_room_id);
  return public._loup_state(p_room_id, v_uid);
end;
$$;

create or replace function public.loup_action(p_room_id uuid, p_action jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.loup_rooms%rowtype;
  v_me public.loup_players%rowtype;
  v_type text;
  v_atype text;
  v_target uuid;
  v_body text;
  v_round int;
  v_count int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_me from public.loup_players where room_id = p_room_id and user_id = v_uid;
  if not found then raise exception 'not_in_room'; end if;

  update public.loup_players
     set last_seen_at = now(), disconnected_at = null
   where room_id = p_room_id and user_id = v_uid;

  perform public._loup_advance(p_room_id);

  select * into v_room from public.loup_rooms where id = p_room_id;
  if not found then raise exception 'not_in_room'; end if;
  select * into v_me from public.loup_players where room_id = p_room_id and user_id = v_uid;
  if not found then raise exception 'not_in_room'; end if;

  v_type := coalesce(p_action ->> 'type', '');
  v_round := v_room.round;

  if v_type = 'ping' then
    null;

  elsif v_type = 'set_mic' then
    if coalesce((p_action ->> 'on')::boolean, false) then
      if not (
        v_room.phase in ('waiting','starting','reveal','mayor')
        or (v_room.phase = 'night' and v_me.role = 'wolf' and v_me.alive)
        or (v_room.phase in ('day','voting') and v_me.alive)
        or (v_room.phase = 'hunter' and (v_me.alive or v_room.hunter_id = v_uid))
      ) then
        raise exception 'muted_by_phase';
      end if;
    end if;
    update public.loup_players
       set mic_on = coalesce((p_action ->> 'on')::boolean, false)
     where room_id = p_room_id and user_id = v_uid;

  elsif v_type = 'chat' then
    v_body := left(trim(coalesce(p_action ->> 'body', '')), 300);
    if char_length(v_body) = 0 then raise exception 'empty_message'; end if;
    if v_room.phase = 'ended' then raise exception 'game_ended'; end if;
    if not (
      v_room.phase in ('waiting','starting','reveal','mayor')
      or (v_room.phase = 'night' and v_me.role = 'wolf' and v_me.alive)
      or (v_room.phase in ('day','voting') and v_me.alive)
      or (v_room.phase = 'hunter' and (v_me.alive or v_room.hunter_id = v_uid))
    ) then
      raise exception 'muted_by_phase';
    end if;
    insert into public.loup_messages (room_id, user_id, name, body, phase, round)
    values (p_room_id, v_uid, v_me.name, v_body, v_room.phase, v_room.round);

  elsif v_type = 'confirm_role' then
    if v_room.phase <> 'reveal' then raise exception 'invalid_phase'; end if;
    if v_me.role is null then raise exception 'no_role'; end if;
    update public.loup_players set confirmed = true
     where room_id = p_room_id and user_id = v_uid;

  elsif v_type = 'mayor_vote' then
    if v_room.phase <> 'mayor' then raise exception 'invalid_phase'; end if;
    if not v_me.alive then raise exception 'dead_cannot_vote'; end if;
    v_target := nullif(trim(coalesce(p_action ->> 'target_id', '')), '')::uuid;
    if v_target is null or not exists (
      select 1 from public.loup_players
      where room_id = p_room_id and user_id = v_target and alive
    ) then raise exception 'invalid_target'; end if;

    insert into public.loup_actions (room_id, round, phase, action_type, actor_id, target_id)
    values (p_room_id, v_round, 'mayor', 'mayor_vote', v_uid, v_target)
    on conflict (room_id, round, phase, action_type, actor_id)
    do update set target_id = excluded.target_id, created_at = now();

  elsif v_type = 'day_vote' then
    if v_room.phase <> 'voting' then raise exception 'invalid_phase'; end if;
    if not v_me.alive then raise exception 'dead_cannot_vote'; end if;
    v_target := nullif(trim(coalesce(p_action ->> 'target_id', '')), '')::uuid;
    if v_target is null or v_target = v_uid or not exists (
      select 1 from public.loup_players
      where room_id = p_room_id and user_id = v_target and alive
    ) then raise exception 'invalid_target'; end if;

    insert into public.loup_actions (room_id, round, phase, action_type, actor_id, target_id)
    values (p_room_id, v_round, 'voting', 'day_vote', v_uid, v_target)
    on conflict (room_id, round, phase, action_type, actor_id)
    do update set target_id = excluded.target_id, created_at = now();

  elsif v_type = 'hunter_shoot' then
    if v_room.phase <> 'hunter' or v_room.hunter_id is distinct from v_uid then
      raise exception 'invalid_phase';
    end if;
    v_target := nullif(trim(coalesce(p_action ->> 'target_id', '')), '')::uuid;
    if v_target is not null and (
      v_target = v_uid or not exists (
        select 1 from public.loup_players
        where room_id = p_room_id and user_id = v_target and alive
      )
    ) then raise exception 'invalid_target'; end if;

    insert into public.loup_actions (room_id, round, phase, action_type, actor_id, target_id)
    values (p_room_id, v_round, 'hunter', 'hunter_shoot', v_uid, v_target)
    on conflict (room_id, round, phase, action_type, actor_id)
    do update set target_id = excluded.target_id, created_at = now();

  elsif v_type = 'night_action' then
    if v_room.phase <> 'night' then raise exception 'invalid_phase'; end if;
    if not v_me.alive then raise exception 'dead_cannot_act'; end if;
    v_atype := coalesce(p_action ->> 'action', '');
    v_target := nullif(trim(coalesce(p_action ->> 'target_id', '')), '')::uuid;

    if v_atype = 'skip' then
      if v_me.role not in ('salva','araf','witcher') then raise exception 'invalid_action'; end if;
      if v_me.role = 'araf' and exists (
        select 1 from public.loup_actions
        where room_id = p_room_id and round = v_round and phase = 'night'
          and actor_id = v_uid and action_type = 'seer'
      ) then raise exception 'already_acted'; end if;
      delete from public.loup_actions
       where room_id = p_room_id and round = v_round and phase = 'night'
         and actor_id = v_uid and action_type in ('protect','seer','heal','poison');
      insert into public.loup_actions (room_id, round, phase, action_type, actor_id, target_id)
      values (p_room_id, v_round, 'night', 'skip', v_uid, null)
      on conflict (room_id, round, phase, action_type, actor_id)
      do update set target_id = null, created_at = now();
    else
      if v_atype = 'wolf_vote' then
        if v_me.role <> 'wolf' then raise exception 'invalid_action'; end if;
        if v_target is null or v_target = v_uid or not exists (
          select 1 from public.loup_players
          where room_id = p_room_id and user_id = v_target and alive and role <> 'wolf'
        ) then raise exception 'invalid_target'; end if;

      elsif v_atype = 'protect' then
        if v_me.role <> 'salva' then raise exception 'invalid_action'; end if;
        if v_target is null or not exists (
          select 1 from public.loup_players
          where room_id = p_room_id and user_id = v_target and alive
        ) then raise exception 'invalid_target'; end if;

      elsif v_atype = 'seer' then
        if v_me.role <> 'araf' then raise exception 'invalid_action'; end if;
        if exists (
          select 1 from public.loup_actions
          where room_id = p_room_id and round = v_round and phase = 'night'
            and actor_id = v_uid and action_type = 'seer'
        ) then raise exception 'already_acted'; end if;
        if v_target is null or v_target = v_uid or not exists (
          select 1 from public.loup_players
          where room_id = p_room_id and user_id = v_target and alive
        ) then raise exception 'invalid_target'; end if;

      elsif v_atype = 'heal' then
        if v_me.role <> 'witcher' then raise exception 'invalid_action'; end if;
        if v_me.heal_used then raise exception 'potion_used'; end if;
        if v_target is null or not exists (
          select 1 from public.loup_players
          where room_id = p_room_id and user_id = v_target and alive
        ) then raise exception 'invalid_target'; end if;

      elsif v_atype = 'poison' then
        if v_me.role <> 'witcher' then raise exception 'invalid_action'; end if;
        if v_me.poison_used then raise exception 'potion_used'; end if;
        if v_target is null or v_target = v_uid or not exists (
          select 1 from public.loup_players
          where room_id = p_room_id and user_id = v_target and alive
        ) then raise exception 'invalid_target'; end if;

      else
        raise exception 'invalid_action';
      end if;

      insert into public.loup_actions (room_id, round, phase, action_type, actor_id, target_id)
      values (p_room_id, v_round, 'night', v_atype, v_uid, v_target)
      on conflict (room_id, round, phase, action_type, actor_id)
      do update set target_id = excluded.target_id, created_at = now();

      if v_atype in ('protect','seer','heal','poison') then
        delete from public.loup_actions
         where room_id = p_room_id and round = v_round and phase = 'night'
           and actor_id = v_uid and action_type <> v_atype;
      end if;
    end if;

  elsif v_type = 'start' then
    if v_room.host_id <> v_uid then raise exception 'not_host'; end if;
    if v_room.phase not in ('waiting','starting') then raise exception 'invalid_phase'; end if;
    select count(*) into v_count from public.loup_players where room_id = p_room_id;
    if v_count < 2 or v_count <= v_room.wolves then
      raise exception 'not_enough_players';
    end if;
    update public.loup_rooms
       set phase = 'starting', countdown_ends_at = now(),
           started_manually = true, updated_at = now()
     where id = p_room_id;

  elsif v_type = 'close_room' then
    if v_room.host_id <> v_uid then raise exception 'not_host'; end if;
    if v_room.phase not in ('waiting','starting') then raise exception 'invalid_phase'; end if;
    delete from public.loup_rooms where id = p_room_id;
    return jsonb_build_object('closed', true);

  elsif v_type = 'leave' then
    perform public._loup_leave_core(p_room_id, v_uid);
    return jsonb_build_object('left', true);

  else
    raise exception 'invalid_action';
  end if;

  perform public._loup_advance(p_room_id);
  return public._loup_state(p_room_id, v_uid);
end;
$$;

create or replace function public.loup_leave_room(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public._loup_leave_core(p_room_id, v_uid);
  return jsonb_build_object('ok', true);
end;
$$;

-- ============================================================
--  7) الصلاحيات
-- ============================================================

revoke all on function public._loup_nick(text) from public, anon, authenticated;
revoke all on function public._loup_gender(text) from public, anon, authenticated;
revoke all on function public._loup_avatar(text) from public, anon, authenticated;
revoke all on function public._loup_add_event(uuid, int, text, text, jsonb) from public, anon, authenticated;
revoke all on function public._loup_finish_if_over(uuid) from public, anon, authenticated;
revoke all on function public._loup_advance(uuid) from public, anon, authenticated;
revoke all on function public._loup_state(uuid, uuid) from public, anon, authenticated;
revoke all on function public._loup_leave_core(uuid, uuid) from public, anon, authenticated;
revoke all on function public._loup_leave_user(uuid) from public, anon, authenticated;

revoke all on function public.loup_create_room(text, text, int, int, text, text, text) from public, anon;
revoke all on function public.loup_join_room(text, text, text, text, text) from public, anon;
revoke all on function public.loup_get_state(uuid) from public, anon;
revoke all on function public.loup_action(uuid, jsonb) from public, anon;
revoke all on function public.loup_leave_room(uuid) from public, anon;

grant execute on function public.loup_create_room(text, text, int, int, text, text, text) to authenticated;
grant execute on function public.loup_join_room(text, text, text, text, text) to authenticated;
grant execute on function public.loup_get_state(uuid) to authenticated;
grant execute on function public.loup_action(uuid, jsonb) to authenticated;
grant execute on function public.loup_leave_room(uuid) to authenticated;
