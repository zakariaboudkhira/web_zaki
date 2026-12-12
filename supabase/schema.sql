-- ============================================================
--  ZAKI · Supabase schema (نسخة 1)
--  شغّل هذا الملف كاملًا من: Supabase Dashboard → SQL Editor → New query
--  آمن للتشغيل أكثر من مرة (idempotent) قدر الإمكان.
-- ============================================================

-- 1) امتداد توليد UUID
create extension if not exists pgcrypto;

-- 2) تسلسل أرقام المستخدمين: 001 + 7 أرقام  (مثال: 0011000001)
create sequence if not exists public.user_code_seq start with 1000001 increment by 1;

-- ============================================================
--  الجداول
-- ============================================================

-- الملفات الشخصية (صف واحد لكل مستخدم Auth)
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  user_code    text not null unique default ('001' || lpad(nextval('public.user_code_seq')::text, 7, '0')),
  username     text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  onboarding_done boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ترقية آمنة لمن شغّل نسخة سابقة من الملف
alter table public.profiles add column if not exists onboarding_done boolean not null default false;

-- الأصدقاء (علاقة متبادلة: صفّان لكل صداقة)
create table if not exists public.friends (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  friend_id  uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

-- غرف الشات
create table if not exists public.rooms (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique default lpad(floor(random() * 100000000000000)::text, 14, '0'),
  name       text not null check (char_length(name) between 1 and 40),
  color      text not null default '#7c3aed',
  kind       text not null default 'group' check (kind in ('group', 'direct')),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.rooms add column if not exists kind text not null default 'group';

-- أعضاء الغرف
create table if not exists public.room_members (
  room_id   uuid not null references public.rooms (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- الرسائل
create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  room_id    uuid not null references public.rooms (id) on delete cascade,
  sender_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists messages_room_created_idx on public.messages (room_id, created_at desc);
create index if not exists friends_user_idx          on public.friends (user_id);
create index if not exists room_members_user_idx     on public.room_members (user_id);

-- ============================================================
--  إنشاء الملف الشخصي تلقائيًا عند التسجيل
--  يعتمد على البيانات الوصفية: username و display_name
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uname text;
  dname text;
begin
  uname := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  uname := regexp_replace(uname, '[^a-z0-9_]', '', 'g');

  if char_length(uname) < 3 then
    raise exception 'username_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles p where p.username = uname) then
    raise exception 'username_taken' using errcode = '23505';
  end if;

  dname := trim(coalesce(new.raw_user_meta_data ->> 'display_name', uname));
  if char_length(dname) = 0 then
    dname := uname;
  end if;

  insert into public.profiles (id, username, display_name)
  values (new.id, uname, left(dname, 40));

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- تحديث updated_at تلقائيًا
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

-- ============================================================
--  دوال مساعدة
-- ============================================================

-- هل المستخدم الحالي عضو في الغرفة؟
create or replace function public.is_room_member(p_room uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = p_room and m.user_id = auth.uid()
  );
$$;

-- البحث عن مستخدم بالـ ID أو باسم المستخدم
create or replace function public.find_user(p_query text)
returns table (user_code text, username text, display_name text)
language sql
security definer
set search_path = public
stable
as $$
  select p.user_code, p.username, p.display_name
  from public.profiles p
  where p.user_code = regexp_replace(coalesce(p_query, ''), '\D', '', 'g')
     or lower(p.username) = lower(trim(coalesce(p_query, '')))
  limit 10;
$$;

-- هل اسم المستخدم متاح؟ (قبل التسجيل، متاح للزوار)
create or replace function public.username_available(p_username text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select not exists (
    select 1 from public.profiles p
    where p.username = lower(trim(regexp_replace(coalesce(p_username, ''), '[^a-zA-Z0-9_]', '', 'g')))
  );
$$;

-- إضافة صديق بالـ ID (صداقة متبادلة في عملية واحدة)
create or replace function public.add_friend_by_code(p_code text)
returns table (user_code text, username text, display_name text)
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
    raise exception 'cannot_add_self' using errcode = '22023';
  end if;

  insert into public.friends (user_id, friend_id)
  values (me, target.id), (target.id, me)
  on conflict do nothing;

  return query select target.user_code, target.username, target.display_name;
end;
$$;

-- قائمة أصدقائي
create or replace function public.my_friends()
returns table (user_code text, username text, display_name text, added_at timestamptz)
language sql
security definer
set search_path = public
stable
as $$
  select p.user_code, p.username, p.display_name, f.created_at
  from public.friends f
  join public.profiles p on p.id = f.friend_id
  where f.user_id = auth.uid()
  order by f.created_at desc;
$$;

-- إنشاء غرفة (المُنشئ يصبح عضوًا تلقائيًا)
create or replace function public.create_room(p_name text, p_color text default '#7c3aed')
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  me   uuid := auth.uid();
  room public.rooms;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.rooms (name, color, owner_id)
  values (left(trim(p_name), 40), coalesce(nullif(trim(p_color), ''), '#7c3aed'), me)
  returning * into room;

  insert into public.room_members (room_id, user_id) values (room.id, me)
  on conflict do nothing;

  return room;
end;
$$;

-- الانضمام إلى غرفة برمزها
create or replace function public.join_room_by_code(p_code text)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  me   uuid := auth.uid();
  room public.rooms;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into room from public.rooms r
  where r.code = regexp_replace(coalesce(p_code, ''), '\D', '', 'g')
  limit 1;

  if room.id is null then
    raise exception 'room_not_found' using errcode = 'P0002';
  end if;

  insert into public.room_members (room_id, user_id) values (room.id, me)
  on conflict do nothing;

  return room;
end;
$$;

-- فتح محادثة مباشرة مع صديق (تُنشأ مرة واحدة ثم تُعاد)
create or replace function public.open_direct_room(p_friend_code text)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  me       uuid := auth.uid();
  friend_p public.profiles%rowtype;
  room     public.rooms;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into friend_p
  from public.profiles p
  where p.user_code = regexp_replace(coalesce(p_friend_code, ''), '\D', '', 'g')
     or lower(p.username) = lower(trim(coalesce(p_friend_code, '')))
  limit 1;

  if friend_p.id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if friend_p.id = me then
    raise exception 'cannot_chat_self' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.friends f where f.user_id = me and f.friend_id = friend_p.id
  ) then
    raise exception 'not_friends' using errcode = '42501';
  end if;

  select r.* into room
  from public.rooms r
  where r.kind = 'direct'
    and exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = me)
    and exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = friend_p.id)
  limit 1;

  if room.id is not null then
    return room;
  end if;

  insert into public.rooms (name, color, kind, owner_id)
  values (left(friend_p.display_name, 40), '#7c3aed', 'direct', me)
  returning * into room;

  insert into public.room_members (room_id, user_id)
  values (room.id, me), (room.id, friend_p.id)
  on conflict do nothing;

  return room;
end;
$$;

-- غرفي
create or replace function public.my_rooms()
returns table (id uuid, code text, name text, color text, owner_id uuid, created_at timestamptz, member_count bigint)
language sql
security definer
set search_path = public
stable
as $$
  select r.id, r.code, r.name, r.color, r.owner_id, r.created_at,
         (select count(*) from public.room_members m2 where m2.room_id = r.id) as member_count
  from public.rooms r
  join public.room_members m on m.room_id = r.id
  where m.user_id = auth.uid()
  order by r.created_at desc;
$$;

-- ============================================================
--  أمان الصفوف (RLS)
-- ============================================================
alter table public.profiles     enable row level security;
alter table public.friends      enable row level security;
alter table public.rooms        enable row level security;
alter table public.room_members enable row level security;
alter table public.messages     enable row level security;

-- profiles: الجميع المسجلون يرون الملفات، وتعديل ملفك فقط
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- friends: ترى/تحذف صداقاتك فقط (الإضافة عبر الدالة)
drop policy if exists friends_select_own on public.friends;
create policy friends_select_own on public.friends
  for select to authenticated using (user_id = auth.uid());

drop policy if exists friends_delete_own on public.friends;
create policy friends_delete_own on public.friends
  for delete to authenticated using (user_id = auth.uid());

-- rooms: أعضاء الغرفة فقط
drop policy if exists rooms_select_member on public.rooms;
create policy rooms_select_member on public.rooms
  for select to authenticated using (public.is_room_member(id) or owner_id = auth.uid());

drop policy if exists rooms_update_owner on public.rooms;
create policy rooms_update_owner on public.rooms
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists rooms_delete_owner on public.rooms;
create policy rooms_delete_owner on public.rooms
  for delete to authenticated using (owner_id = auth.uid());

-- room_members: أعضاء الغرفة فقط يرون القائمة
drop policy if exists room_members_select on public.room_members;
create policy room_members_select on public.room_members
  for select to authenticated using (public.is_room_member(room_id));

drop policy if exists room_members_leave on public.room_members;
create policy room_members_leave on public.room_members
  for delete to authenticated using (user_id = auth.uid());

-- messages: قراءة وإرسال للأعضاء فقط
drop policy if exists messages_select_member on public.messages;
create policy messages_select_member on public.messages
  for select to authenticated using (public.is_room_member(room_id));

drop policy if exists messages_insert_member on public.messages;
create policy messages_insert_member on public.messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_room_member(room_id));

drop policy if exists messages_delete_own on public.messages;
create policy messages_delete_own on public.messages
  for delete to authenticated using (sender_id = auth.uid());

-- ============================================================
--  الصلاحيات
-- ============================================================
revoke all on function public.find_user(text)            from public, anon;
revoke all on function public.username_available(text)   from public, anon;
revoke all on function public.add_friend_by_code(text)   from public, anon;
revoke all on function public.my_friends()               from public, anon;
revoke all on function public.create_room(text, text)    from public, anon;
revoke all on function public.join_room_by_code(text)    from public, anon;
revoke all on function public.my_rooms()                 from public, anon;
revoke all on function public.open_direct_room(text)     from public, anon;

grant execute on function public.find_user(text)          to authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.add_friend_by_code(text) to authenticated;
grant execute on function public.my_friends()             to authenticated;
grant execute on function public.create_room(text, text)  to authenticated;
grant execute on function public.join_room_by_code(text)  to authenticated;
grant execute on function public.my_rooms()               to authenticated;
grant execute on function public.open_direct_room(text)  to authenticated;

grant select, update on public.profiles to authenticated;
grant select, delete on public.friends to authenticated;
grant select, update, delete on public.rooms to authenticated;
grant select, delete on public.room_members to authenticated;
grant select, insert, delete on public.messages to authenticated;

-- ============================================================
--  Realtime للرسائل (اختياري لكن مفيد للشات الفوري)
-- ============================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.messages;
    exception when duplicate_object then null;
    end;
  end if;
end;
$$;
