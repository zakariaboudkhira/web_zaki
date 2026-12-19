-- ============================================================
--  ZAKI · Migration v11
--  Loup-Garou: الانضمام بالرمز فقط + وضع 3 لاعبين بذئب واحد
--  ------------------------------------------------------------
--  مكمّل لـ migration_v7.sql و migration_v8.sql و migration_v9.sql و migration_v10.sql.
--  شغّله مرة واحدة من Supabase Dashboard → SQL Editor ثم حدّث الصفحة.
--  - إلغاء كلمة السر من الغرف والانضمام بالرمز فقط.
--  - إضافة وضع 3 لاعبين: ذئب واحد عادي + قرويان، وتوزيع الأدوار عشوائي.
--  - إزالة كلمات السر من الغرف الحالية.
--  - آمن للتشغيل أكثر من مرة (idempotent).
-- ============================================================

-- 1) السماح بغرفة من 3 لاعبين بذئب واحد
alter table public.loup_rooms drop constraint if exists loup_rooms_max_check;
alter table public.loup_rooms add constraint loup_rooms_max_check check (max_players in (3, 6, 8, 10));
alter table public.loup_rooms drop constraint if exists loup_rooms_wolves_check;
alter table public.loup_rooms add constraint loup_rooms_wolves_check check (
  (max_players = 3  and wolves = 1) or
  (max_players = 6  and wolves = 1) or
  (max_players = 8  and wolves in (1, 2)) or
  (max_players = 10 and wolves in (1, 2, 3))
);

-- 2) إلغاء كلمات السر نهائيًا
update public.loup_rooms set password = '' where password <> '';
alter table public.loup_rooms alter column password set default '';

-- 3) توزيع الأدوار: وضع 3 لاعبين = ذئب واحد + قرويان (الترتيب عشوائي عبر user_id)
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
  v_leader uuid;
  v_has_white boolean := false;
  v_has_black boolean := false;
  v_roll numeric;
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

    -- توزيع الذئاب حسب قواعد الغرفة (على السيرفر):
    -- 6 لاعبين: ذئاب عادية فقط.
    -- 8 لاعبين مع ذئبين: 50% ذئب أبيض + ذئب عادي.
    -- 10 لاعبين مع 3 ذئاب: 5% (عادي + أبيض + أسود)، وإلا 47.5% أبيض أو 47.5% أسود.
    v_has_white := false;
    v_has_black := false;
    if r.max_players = 8 and r.wolves = 2 then
      if random() < 0.5 then
        v_has_white := true;
      end if;
    elsif r.max_players = 10 and r.wolves = 3 then
      v_roll := random();
      if v_roll < 0.05 then
        v_has_white := true;
        v_has_black := true;
      elsif v_roll < 0.525 then
        v_has_white := true;
      else
        v_has_black := true;
      end if;
    end if;

    if r.max_players = 3 then
      v_roles := array['wolf', 'villager', 'villager'];
      v_roles := v_roles[1:v_total];
    else
      v_roles := array[]::text[];
      if v_has_white then v_roles := array_append(v_roles, 'whitewolf'); end if;
      if v_has_black then v_roles := array_append(v_roles, 'blackwolf'); end if;
      while coalesce(array_length(v_roles, 1), 0) < r.wolves loop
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
    end if;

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
             infect_used = false,
             infected = false,
             silenced_round = null,
             silenced_by = null,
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
           started_manually = false, winner = null, hunter_id = null, resume_phase = null,
           wolf_leader_id = null, updated_at = v_now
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

    select user_id into v_leader
    from public.loup_players
    where room_id = p_room and alive and public._loup_is_wolf(role)
    order by random()
    limit 1;

    update public.loup_rooms
       set phase = 'night', round = 1, phase_ends_at = v_now + interval '40 seconds',
           hunter_id = null, resume_phase = null, wolf_leader_id = v_leader, updated_at = v_now
     where id = p_room;
    perform public._loup_add_event(p_room, 1, 'phase', 'loup.event.nightStart', '{}'::jsonb);
    return;
  end if;

  -- 6) الليل
  if r.phase = 'night' then
    -- اختيار الذئب الحاكم عشوائيًا إذا لم يكن محددًا أو لم يعد حيًا/ذئبًا
    if r.wolf_leader_id is null or not exists (
      select 1 from public.loup_players
      where room_id = p_room and user_id = r.wolf_leader_id
        and alive and public._loup_is_wolf(role)
    ) then
      select user_id into v_leader
      from public.loup_players
      where room_id = p_room and alive and public._loup_is_wolf(role)
      order by random()
      limit 1;
      update public.loup_rooms
         set wolf_leader_id = v_leader, updated_at = v_now
       where id = p_room;
      r.wolf_leader_id := v_leader;
    end if;

    v_changed := true;

    -- الذئب الحاكم وحده يختار الضحية
    if r.wolf_leader_id is null or not exists (
      select 1 from public.loup_actions a
      where a.room_id = p_room and a.round = r.round and a.phase = 'night'
        and a.action_type = 'wolf_vote' and a.actor_id = r.wolf_leader_id
        and a.target_id is not null
        and exists (
          select 1 from public.loup_players tp
          where tp.room_id = p_room and tp.user_id = a.target_id
            and tp.alive and not public._loup_is_wolf(tp.role)
        )
    ) then v_changed := false; end if;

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

    -- ضحية الذئب الحاكم
    select a.target_id into v_target
    from public.loup_actions a
    join public.loup_players tp
      on tp.room_id = a.room_id and tp.user_id = a.target_id
      and tp.alive and not public._loup_is_wolf(tp.role)
    where a.room_id = p_room and a.round = r.round and a.phase = 'night'
      and a.action_type = 'wolf_vote' and a.actor_id = r.wolf_leader_id
      and a.target_id is not null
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
             wolf_leader_id = null,
             phase_ends_at = v_now + interval '25 seconds', updated_at = v_now
       where id = p_room;
      perform public._loup_add_event(p_room, r.round, 'phase', 'loup.event.hunterTurn', '{}'::jsonb);
      return;
    end if;

    update public.loup_rooms
       set phase = 'day', phase_ends_at = v_now + interval '25 seconds',
           hunter_id = null, resume_phase = null, wolf_leader_id = null, updated_at = v_now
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
                 wolf_leader_id = null,
                 phase_ends_at = v_now + interval '25 seconds', updated_at = v_now
           where id = p_room;
          perform public._loup_add_event(p_room, r.round, 'phase', 'loup.event.hunterTurn', '{}'::jsonb);
          return;
        end if;
      end if;
    end if;

    select user_id into v_leader
    from public.loup_players
    where room_id = p_room and alive and public._loup_is_wolf(role)
    order by random()
    limit 1;

    update public.loup_rooms
       set phase = 'night', round = r.round + 1,
           phase_ends_at = v_now + interval '40 seconds',
           hunter_id = null, resume_phase = null, wolf_leader_id = v_leader, updated_at = v_now
     where id = p_room;
    perform public._loup_add_event(p_room, r.round + 1, 'phase', 'loup.event.nightStart', '{}'::jsonb);
    return;
  end if;

  -- 9) دور الصياد
  if r.phase = 'hunter' then
    if r.hunter_id is null then
      update public.loup_rooms
         set phase = 'day', hunter_id = null, resume_phase = null,
             wolf_leader_id = null,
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
      select user_id into v_leader
      from public.loup_players
      where room_id = p_room and alive and public._loup_is_wolf(role)
      order by random()
      limit 1;

      update public.loup_rooms
         set phase = 'night', round = r.round + 1,
             phase_ends_at = v_now + interval '40 seconds',
             hunter_id = null, resume_phase = null, wolf_leader_id = v_leader, updated_at = v_now
       where id = p_room;
      perform public._loup_add_event(p_room, r.round + 1, 'phase', 'loup.event.nightStart', '{}'::jsonb);
    else
      update public.loup_rooms
         set phase = 'day', phase_ends_at = v_now + interval '25 seconds',
             hunter_id = null, resume_phase = null, wolf_leader_id = null, updated_at = v_now
       where id = p_room;
      perform public._loup_add_event(p_room, r.round, 'phase', 'loup.event.dayStart', '{}'::jsonb);
    end if;
    return;
  end if;
end;
$$;

-- 4) إنشاء الغرفة بدون كلمة سر + دعم 3 لاعبين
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

  if p_max_players not in (3, 6, 8, 10) then raise exception 'invalid_players'; end if;

  if not (
    (p_max_players = 3  and p_wolves = 1) or
    (p_max_players = 6  and p_wolves = 1) or
    (p_max_players = 8  and p_wolves in (1, 2)) or
    (p_max_players = 10 and p_wolves in (1, 2, 3))
  ) then
    raise exception 'invalid_wolves';
  end if;

  perform public._loup_leave_user(v_uid);

  loop
    v_try := v_try + 1;
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.loup_rooms where code = v_code);
    if v_try > 30 then raise exception 'code_generation_failed'; end if;
  end loop;

  insert into public.loup_rooms (code, name, password, max_players, wolves, host_id)
  values (v_code, v_name, '', p_max_players, p_wolves, v_uid)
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

-- 5) الانضمام بالرمز فقط (بدون التحقق من كلمة السر)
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

-- الصلاحيات
revoke all on function public._loup_is_wolf(text) from public, anon, authenticated;
revoke all on function public._loup_finish_if_over(uuid) from public, anon, authenticated;
revoke all on function public._loup_advance(uuid) from public, anon, authenticated;
revoke all on function public._loup_state(uuid, uuid) from public, anon, authenticated;
revoke all on function public.loup_create_room(text, text, int, int, text, text, text) from public, anon;
revoke all on function public.loup_join_room(text, text, text, text, text) from public, anon;
revoke all on function public.loup_action(uuid, jsonb) from public, anon;
grant execute on function public.loup_create_room(text, text, int, int, text, text, text) to authenticated;
grant execute on function public.loup_join_room(text, text, text, text, text) to authenticated;
grant execute on function public.loup_action(uuid, jsonb) to authenticated;
