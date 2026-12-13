-- ============================================================
--  ZAKI · Migration v4
--  يضيف:
--   1) تفضيل إشعارات الهاتف في الملف الشخصي.
--   2) حذف الإشعارات (واحد أو الكل) دون التأثير على البيانات الأصلية.
--  شغّله كاملًا من: Supabase Dashboard → SQL Editor
--  آمن للتشغيل أكثر من مرة (idempotent).
-- ============================================================

-- 1) تفضيل إشعارات الهاتف
alter table public.profiles
  add column if not exists notifications_enabled boolean not null default false;

-- 2) جدول الإشعارات المحذوفة (إخفاء فقط، لا يحذف الطلبات أو اللايكات)
create table if not exists public.notification_dismissals (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('friend_request', 'profile_like', 'message_like')),
  ref_id       text not null,
  dismissed_at timestamptz not null default now(),
  primary key (user_id, kind, ref_id)
);

alter table public.notification_dismissals enable row level security;

-- لا وصول مباشر من الواجهة: كل شيء عبر الدوال أدناه
revoke all on public.notification_dismissals from anon, authenticated;

-- 3) قائمة الإشعارات مع استبعاد المحذوفة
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
  select n.kind, n.ref_id, n.actor_code, n.actor_username, n.actor_name, n.preview, n.created_at
  from (
    select 'friend_request'::text as kind, r.id::text as ref_id,
           p.user_code as actor_code, p.username as actor_username, p.display_name as actor_name,
           null::text as preview, r.created_at
    from public.friend_requests r
    join public.profiles p on p.id = r.requester
    where r.addressee = auth.uid() and r.status = 'pending'

    union all

    select 'profile_like'::text, pl.liker::text,
           p.user_code, p.username, p.display_name,
           null::text, pl.created_at
    from public.profile_likes pl
    join public.profiles p on p.id = pl.liker
    where pl.target = auth.uid() and pl.liker <> auth.uid()

    union all

    select 'message_like'::text, ml.message_id::text,
           p.user_code, p.username, p.display_name,
           left(m.body, 90), ml.created_at
    from public.message_likes ml
    join public.messages m on m.id = ml.message_id
    join public.profiles p on p.id = ml.liker
    where m.sender_id = auth.uid() and ml.liker <> auth.uid()
  ) n
  where not exists (
    select 1 from public.notification_dismissals d
    where d.user_id = auth.uid() and d.kind = n.kind and d.ref_id = n.ref_id
  )
  order by n.created_at desc
  limit 60;
$$;

-- 4) عدد الإشعارات الجديدة مع استبعاد المحذوفة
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
      where r.addressee = auth.uid() and r.status = 'pending'
        and not exists (
          select 1 from public.notification_dismissals d
          where d.user_id = auth.uid() and d.kind = 'friend_request' and d.ref_id = r.id::text
        ))
    +
    (select count(*)::integer
       from public.profile_likes pl
       join public.profiles me on me.id = auth.uid()
      where pl.target = auth.uid()
        and pl.liker <> auth.uid()
        and pl.created_at > coalesce(me.notifications_seen_at, 'epoch'::timestamptz)
        and not exists (
          select 1 from public.notification_dismissals d
          where d.user_id = auth.uid() and d.kind = 'profile_like' and d.ref_id = pl.liker::text
        ))
    +
    (select count(*)::integer
       from public.message_likes ml
       join public.messages m on m.id = ml.message_id
       join public.profiles me on me.id = auth.uid()
      where m.sender_id = auth.uid()
        and ml.liker <> auth.uid()
        and ml.created_at > coalesce(me.notifications_seen_at, 'epoch'::timestamptz)
        and not exists (
          select 1 from public.notification_dismissals d
          where d.user_id = auth.uid() and d.kind = 'message_like' and d.ref_id = ml.message_id::text
        ));
$$;

-- 5) حذف إشعار واحد
create or replace function public.dismiss_notification(p_kind text, p_ref_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_kind not in ('friend_request', 'profile_like', 'message_like') then
    raise exception 'invalid_notification_kind';
  end if;

  if p_ref_id is null or length(p_ref_id) = 0 then
    return;
  end if;

  insert into public.notification_dismissals (user_id, kind, ref_id)
  values (auth.uid(), p_kind, p_ref_id)
  on conflict do nothing;
end;
$$;

-- 6) حذف كل الإشعارات الظاهرة حاليًا
create or replace function public.dismiss_all_notifications()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.notification_dismissals (user_id, kind, ref_id)
  select auth.uid(), n.kind, n.ref_id
  from public.my_notifications() n
  on conflict do nothing;
end;
$$;

-- 7) الصلاحيات
revoke all on function public.dismiss_notification(text, text) from public, anon;
revoke all on function public.dismiss_all_notifications()     from public, anon;
grant execute on function public.dismiss_notification(text, text) to authenticated;
grant execute on function public.dismiss_all_notifications()      to authenticated;
