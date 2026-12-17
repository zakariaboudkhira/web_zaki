-- ============================================================
--  ZAKI · Migration v5
--  يضيف: حساب المطور (Zaki) + الإعلانات العامة + قفل لايكات المطور.
--  شغّل هذا الملف كاملًا من: Supabase Dashboard → SQL Editor
--  آمن للتشغيل أكثر من مرة (idempotent).
--
--  هوية المطور تُحدَّد بالبريد الموقّع داخل JWT (لا يمكن انتحالها):
--    zaki@zaki.local
--  لا توجد أي كلمة مرور داخل هذا الملف أو داخل كود الواجهة.
-- ============================================================

-- ============================================================
--  1) دوال هوية المطور
-- ============================================================

create or replace function public.is_developer_user(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = p_uid
      and lower(u.email) = 'zaki@zaki.local'
  );
$$;

create or replace function public.is_developer()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.is_developer_user(auth.uid());
$$;

grant execute on function public.is_developer_user(uuid) to authenticated;
grant execute on function public.is_developer() to authenticated;

-- ============================================================
--  2) الإعلانات العامة
-- ============================================================

create table if not exists public.announcements (
  id         bigint generated always as identity primary key,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists announcements_created_idx
  on public.announcements (created_at desc);

drop trigger if exists announcements_touch_updated_at on public.announcements;
create trigger announcements_touch_updated_at
before update on public.announcements
for each row execute function public.touch_updated_at();

alter table public.announcements enable row level security;

-- الجميع (المسجلون) يقرؤون الإعلانات
drop policy if exists announcements_select on public.announcements;
create policy announcements_select on public.announcements
  for select to authenticated
  using (true);

-- المطور فقط ينشر/يعدّل/يحذف
drop policy if exists announcements_insert_dev on public.announcements;
create policy announcements_insert_dev on public.announcements
  for insert to authenticated
  with check (public.is_developer());

drop policy if exists announcements_update_dev on public.announcements;
create policy announcements_update_dev on public.announcements
  for update to authenticated
  using (public.is_developer())
  with check (public.is_developer());

drop policy if exists announcements_delete_dev on public.announcements;
create policy announcements_delete_dev on public.announcements
  for delete to authenticated
  using (public.is_developer());

grant select, insert, update, delete on public.announcements to authenticated;

-- Realtime (اختياري): ظهور الإعلان مباشرة دون إعادة تحميل
do $$
begin
  alter publication supabase_realtime add table public.announcements;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- ============================================================
--  3) قفل لايكات حساب المطور على 999999 (واجهة + قاعدة بيانات)
-- ============================================================

-- user_profile: نفس الدالة الحالية مع تثبيت لايكات المطور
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
    case
      when public.is_developer_user(p.id) then 999999::bigint
      else (select count(*) from public.profile_likes pl where pl.target = p.id)
    end,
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

grant execute on function public.user_profile(text) to authenticated;

-- toggle_profile_like: يرفض أي تغيير على لايكات المطور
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

  -- لايكات المطور مقفلة نهائيًا
  if public.is_developer_user(target.id) then
    return query select false, 999999::bigint;
    return;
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

grant execute on function public.toggle_profile_like(text) to authenticated;

-- حماية إضافية ضد الكتابة المباشرة في الجدول
create or replace function public.guard_developer_profile_likes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_developer_user(new.target) then
    return null;
  end if;
  return new;
end;
$$;

drop trigger if exists profile_likes_guard_dev on public.profile_likes;
create trigger profile_likes_guard_dev
before insert on public.profile_likes
for each row execute function public.guard_developer_profile_likes();

-- ============================================================
--  4) توحيد الاسم الظاهر لحساب المطور
-- ============================================================

update public.profiles p
set display_name = 'Zaki'
from auth.users u
where u.id = p.id
  and lower(u.email) = 'zaki@zaki.local'
  and p.display_name is distinct from 'Zaki';
