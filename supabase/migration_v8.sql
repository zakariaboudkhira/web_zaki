-- ============================================================
--  ZAKI · Migration v8
--  إصلاح زر «إغلاق الغرفة» وزر «ابدأ اللعبة»
--  ------------------------------------------------------------
--  هذا الملف مكمّل لـ migration_v7.sql. شغّله مرة واحدة من
--  Supabase Dashboard → SQL Editor ثم حدّث الصفحة.
--  - يضيف عمود started_manually.
--  - يعيد تعريف دوال السيرفر لدعم الإجراءين:
--      { "type": "close_room" }  (للمضيف فقط أثناء الانتظار)
--      { "type": "start" }       (بدء يدوي للمضيف)
--  - آمن للتشغيل أكثر من مرة (idempotent).
-- ============================================================

alter table public.loup_rooms add column if not exists started_manually boolean not null default false;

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

-- الصلاحيات (نفس صلاحيات migration_v7)
revoke all on function public._loup_advance(uuid) from public, anon, authenticated;
revoke all on function public._loup_leave_core(uuid, uuid) from public, anon, authenticated;
revoke all on function public.loup_join_room(text, text, text, text, text) from public, anon;
revoke all on function public.loup_action(uuid, jsonb) from public, anon;
grant execute on function public.loup_join_room(text, text, text, text, text) to authenticated;
grant execute on function public.loup_action(uuid, jsonb) to authenticated;
