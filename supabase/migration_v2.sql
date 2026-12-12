-- ============================================================
--  ZAKI · Migration v2
--  يضيف: طلبات الصداقة، لايكات البروفايلات، لايكات الرسائل،
--        الإشعارات، وحذف الصديق من الطرفين.
--  شغّل هذا الملف كاملًا من: Supabase Dashboard → SQL Editor
--  آمن للتشغيل أكثر من مرة (idempotent).
-- ============================================================

-- 0) وقت آخر مشاهدة للإشعارات
alter table public.profiles
  add column if not exists notifications_seen_at timestamptz;

-- ============================================================
--  الجداول
-- ============================================================

-- طلبات الصداقة
create table if not exists public.friend_requests (
  id           uuid primary key default gen_random_uuid(),
  requester    uuid not null references public.profiles (id) on delete cascade,
  addressee    uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (requester <> addressee)
);

-- يمنع وجود طلبين معلّقين بين نفس الشخصين (بأي اتجاه)
create unique index if not exists friend_requests_pending_pair_idx
  on public.friend_requests (least(requester, addressee), greatest(requester, addressee))
  where status = 'pending';

create index if not exists friend_requests_addressee_idx
  on public.friend_requests (addressee, status, created_at desc);

-- لايكات البروفايلات
create table if not exists public.profile_likes (
  liker      uuid not null references public.profiles (id) on delete cascade,
  target     uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (liker, target),
  check (liker <> target)
);

create index if not exists profile_likes_target_idx
  on public.profile_likes (target, created_at desc);

-- لايكات الرسائل
create table if not exists public.message_likes (
  message_id bigint not null references public.messages (id) on delete cascade,
  liker      uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, liker)
);

create index if not exists message_likes_message_idx
  on public.message_likes (message_id);

-- ============================================================
--  طلبات الصداقة: الدوال
-- ============================================================

-- إرسال طلب صداقة (أو قبول تلقائي إن كان الطلب معاكسًا)
create or replace function public.send_friend_request(p_code text)
returns table (user_code text, username text, display_name text, request_status text)
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := auth.uid();
  target public.profiles%rowtype;
  req    public.friend_requests%rowtype;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into target
  from public.profiles p
  where p.user_code = regexp_replace(coalesce(p_code, ''), '\D', '', 'g')
     or lower(p.username) = lower(trim(coalesce(p_code, '')))
  limit 1;

  if target.id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if target.id = me then
    raise exception 'cannot_add_self' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.friends f where f.user_id = me and f.friend_id = target.id
  ) then
    raise exception 'already_friends' using errcode = '23505';
  end if;

  select * into req
  from public.friend_requests r
  where r.status = 'pending'
    and ((r.requester = me and r.addressee = target.id)
      or (r.requester = target.id and r.addressee = me))
  limit 1;

  if req.id is not null then
    -- هو أرسل لي طلبًا سابقًا: نقبله مباشرة
    if req.requester = target.id then
      update public.friend_requests
         set status = 'accepted', responded_at = now()
       where id = req.id;
      insert into public.friends (user_id, friend_id)
      values (me, target.id), (target.id, me)
      on conflict do nothing;
      return query select target.user_code, target.username, target.display_name, 'accepted'::text;
      return;
    end if;
    -- طلبي أنا ما زال معلّقًا
    return query select target.user_code, target.username, target.display_name, 'pending'::text;
    return;
  end if;

  insert into public.friend_requests (requester, addressee)
  values (me, target.id);

  return query select target.user_code, target.username, target.display_name, 'pending'::text;
end;
$$;

-- الطلبات الواردة لي
create or replace function public.incoming_requests()
returns table (request_id uuid, user_code text, username text, display_name text, created_at timestamptz)
language sql
security definer
set search_path = public
stable
as $$
  select r.id, p.user_code, p.username, p.display_name, r.created_at
  from public.friend_requests r
  join public.profiles p on p.id = r.requester
  where r.addressee = auth.uid() and r.status = 'pending'
  order by r.created_at desc;
$$;

-- قبول أو رفض طلب
create or replace function public.respond_friend_request(p_request uuid, p_accept boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me  uuid := auth.uid();
  req public.friend_requests%rowtype;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into req
  from public.friend_requests r
  where r.id = p_request and r.addressee = me and r.status = 'pending';

  if req.id is null then
    raise exception 'request_not_found' using errcode = 'P0002';
  end if;

  if p_accept then
    update public.friend_requests
       set status = 'accepted', responded_at = now()
     where id = req.id;
    insert into public.friends (user_id, friend_id)
    values (me, req.requester), (req.requester, me)
    on conflict do nothing;
  else
    update public.friend_requests
       set status = 'rejected', responded_at = now()
     where id = req.id;
  end if;

  return true;
end;
$$;

-- حذف صديق من الطرفين
create or replace function public.remove_friend(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := auth.uid();
  target public.profiles%rowtype;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into target
  from public.profiles p
  where p.user_code = regexp_replace(coalesce(p_code, ''), '\D', '', 'g')
     or lower(p.username) = lower(trim(coalesce(p_code, '')))
  limit 1;

  if target.id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  delete from public.friends
  where (user_id = me and friend_id = target.id)
     or (user_id = target.id and friend_id = me);

  delete from public.friend_requests
  where status = 'pending'
    and ((requester = me and addressee = target.id)
      or (requester = target.id and addressee = me));

  return true;
end;
$$;

-- ============================================================
--  اللايكات: الدوال
-- ============================================================

-- بروفايل مستخدم (مع حالة الصداقة واللايكات)
create or replace function public.user_profile(p_code text)
returns table (
  user_code text,
  username text,
  display_name text,
  likes_count bigint,
  liked_by_me boolean,
  is_friend boolean,
  request_pending boolean,
  request_incoming boolean,
  is_self boolean
)
language sql
security definer
set search_path = public
stable
as $$
  select
    p.user_code,
    p.username,
    p.display_name,
    (select count(*) from public.profile_likes pl where pl.target = p.id),
    exists (select 1 from public.profile_likes pl where pl.target = p.id and pl.liker = auth.uid()),
    exists (select 1 from public.friends f where f.user_id = auth.uid() and f.friend_id = p.id),
    exists (
      select 1 from public.friend_requests r
      where r.requester = auth.uid() and r.addressee = p.id and r.status = 'pending'
    ),
    exists (
      select 1 from public.friend_requests r
      where r.requester = p.id and r.addressee = auth.uid() and r.status = 'pending'
    ),
    p.id = auth.uid()
  from public.profiles p
  where p.user_code = regexp_replace(coalesce(p_code, ''), '\D', '', 'g')
     or lower(p.username) = lower(trim(coalesce(p_code, '')))
  limit 1;
$$;

-- لايك / إلغاء لايك على بروفايل
create or replace function public.toggle_profile_like(p_code text)
returns table (liked boolean, likes_count bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := auth.uid();
  target public.profiles%rowtype;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into target
  from public.profiles p
  where p.user_code = regexp_replace(coalesce(p_code, ''), '\D', '', 'g')
     or lower(p.username) = lower(trim(coalesce(p_code, '')))
  limit 1;

  if target.id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if target.id = me then
    raise exception 'cannot_like_self' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.profile_likes pl where pl.liker = me and pl.target = target.id
  ) then
    delete from public.profile_likes pl where pl.liker = me and pl.target = target.id;
    return query select false, (select count(*) from public.profile_likes pl where pl.target = target.id);
  else
    insert into public.profile_likes (liker, target) values (me, target.id)
    on conflict do nothing;
    return query select true, (select count(*) from public.profile_likes pl where pl.target = target.id);
  end if;
end;
$$;

-- لايك / إلغاء لايك على رسالة
create or replace function public.toggle_message_like(p_message bigint)
returns table (liked boolean, likes_count bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  me      uuid := auth.uid();
  msg     public.messages%rowtype;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into msg from public.messages m where m.id = p_message;
  if msg.id is null then
    raise exception 'message_not_found' using errcode = 'P0002';
  end if;
  if not public.is_room_member(msg.room_id) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.message_likes ml where ml.message_id = msg.id and ml.liker = me
  ) then
    delete from public.message_likes ml where ml.message_id = msg.id and ml.liker = me;
    return query select false, (select count(*) from public.message_likes ml where ml.message_id = msg.id);
  else
    insert into public.message_likes (message_id, liker) values (msg.id, me)
    on conflict do nothing;
    return query select true, (select count(*) from public.message_likes ml where ml.message_id = msg.id);
  end if;
end;
$$;

-- ============================================================
--  الإشعارات
-- ============================================================

-- قائمة الإشعارات (طلبات صداقة + لايكات بروفايل + لايكات رسائل)
create or replace function public.my_notifications()
returns table (
  kind text,
  ref_id text,
  actor_code text,
  actor_username text,
  actor_name text,
  preview text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  select 'friend_request'::text, r.id::text, p.user_code, p.username, p.display_name,
         null::text, r.created_at
  from public.friend_requests r
  join public.profiles p on p.id = r.requester
  where r.addressee = auth.uid() and r.status = 'pending'

  union all

  select 'profile_like'::text, pl.liker::text, p.user_code, p.username, p.display_name,
         null::text, pl.created_at
  from public.profile_likes pl
  join public.profiles p on p.id = pl.liker
  where pl.target = auth.uid() and pl.liker <> auth.uid()

  union all

  select 'message_like'::text, ml.message_id::text, p.user_code, p.username, p.display_name,
         left(m.body, 90), ml.created_at
  from public.message_likes ml
  join public.messages m on m.id = ml.message_id
  join public.profiles p on p.id = ml.liker
  where m.sender_id = auth.uid() and ml.liker <> auth.uid()

  order by created_at desc
  limit 60;
$$;

-- عدد الإشعارات الجديدة (الطلبات + لايكات لم تُشاهد بعد)
create or replace function public.notifications_count()
returns integer
language sql
security definer
set search_path = public
stable
as $$
  select
    (select count(*)::integer
       from public.friend_requests r
      where r.addressee = auth.uid() and r.status = 'pending')
    +
    (select count(*)::integer
       from public.profile_likes pl
       join public.profiles me on me.id = auth.uid()
      where pl.target = auth.uid()
        and pl.liker <> auth.uid()
        and pl.created_at > coalesce(me.notifications_seen_at, 'epoch'::timestamptz))
    +
    (select count(*)::integer
       from public.message_likes ml
       join public.messages m on m.id = ml.message_id
       join public.profiles me on me.id = auth.uid()
      where m.sender_id = auth.uid()
        and ml.liker <> auth.uid()
        and ml.created_at > coalesce(me.notifications_seen_at, 'epoch'::timestamptz));
$$;

-- تعليم الإشعارات كمقروءة
create or replace function public.mark_notifications_seen()
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles
     set notifications_seen_at = now()
   where id = auth.uid();
$$;

-- ============================================================
--  أمان الصفوف (RLS)
-- ============================================================
alter table public.friend_requests enable row level security;
alter table public.profile_likes   enable row level security;
alter table public.message_likes   enable row level security;

drop policy if exists friend_requests_select_own on public.friend_requests;
create policy friend_requests_select_own on public.friend_requests
  for select to authenticated
  using (requester = auth.uid() or addressee = auth.uid());

drop policy if exists profile_likes_select_own on public.profile_likes;
create policy profile_likes_select_own on public.profile_likes
  for select to authenticated
  using (liker = auth.uid() or target = auth.uid());

drop policy if exists message_likes_select_member on public.message_likes;
create policy message_likes_select_member on public.message_likes
  for select to authenticated
  using (
    liker = auth.uid()
    or exists (
      select 1 from public.messages m
      where m.id = message_likes.message_id
        and public.is_room_member(m.room_id)
    )
  );

grant select on public.friend_requests to authenticated;
grant select on public.profile_likes   to authenticated;
grant select on public.message_likes   to authenticated;

-- ============================================================
--  صلاحيات الدوال
-- ============================================================
revoke all on function public.send_friend_request(text)          from public, anon;
revoke all on function public.incoming_requests()                from public, anon;
revoke all on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke all on function public.remove_friend(text)                from public, anon;
revoke all on function public.user_profile(text)                 from public, anon;
revoke all on function public.toggle_profile_like(text)          from public, anon;
revoke all on function public.toggle_message_like(bigint)        from public, anon;
revoke all on function public.my_notifications()                 from public, anon;
revoke all on function public.notifications_count()              from public, anon;
revoke all on function public.mark_notifications_seen()          from public, anon;

grant execute on function public.send_friend_request(text)          to authenticated;
grant execute on function public.incoming_requests()                to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.remove_friend(text)                to authenticated;
grant execute on function public.user_profile(text)                 to authenticated;
grant execute on function public.toggle_profile_like(text)          to authenticated;
grant execute on function public.toggle_message_like(bigint)        to authenticated;
grant execute on function public.my_notifications()                 to authenticated;
grant execute on function public.notifications_count()              to authenticated;
grant execute on function public.mark_notifications_seen()          to authenticated;
