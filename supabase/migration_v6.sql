-- ============================================================
--  ZAKI · Migration v6
--  يضيف: حالة "Seen" للرسائل (وقت قراءة الرسالة من الطرف الآخر).
--  شغّل هذا الملف كاملًا من: Supabase Dashboard → SQL Editor
--  آمن للتشغيل أكثر من مرة (idempotent).
-- ============================================================

-- 1) عمود وقت القراءة
alter table public.messages
  add column if not exists seen_at timestamptz;

-- لازمة لوصول تحديث seen_at كاملًا عبر Realtime
alter table public.messages replica identity full;

-- 2) تعليم رسائل الغرفة كمقروءة (من الطرف الآخر فقط)
create or replace function public.mark_messages_seen(p_room_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not public.is_room_member(p_room_id) then
    raise exception 'not_room_member' using errcode = '42501';
  end if;

  update public.messages
     set seen_at = v_now
   where room_id = p_room_id
     and sender_id <> v_uid
     and seen_at is null;

  return v_now;
end;
$$;

-- 3) الصلاحيات
revoke all on function public.mark_messages_seen(uuid) from public, anon;
grant execute on function public.mark_messages_seen(uuid) to authenticated;
