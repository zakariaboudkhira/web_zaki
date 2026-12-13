-- ============================================================
--  ZAKI · Migration v3
--  يضيف: تعديل الرسائل، الرد على رسالة، تفاعلات الرسائل.
--  شغّله كاملًا من: Supabase Dashboard → SQL Editor
--  آمن للتشغيل أكثر من مرة (idempotent).
-- ============================================================

-- 1) أعمدة الرد والتعديل
alter table public.messages
  add column if not exists reply_to bigint references public.messages (id) on delete set null;

alter table public.messages
  add column if not exists edited_at timestamptz;

create index if not exists messages_reply_idx on public.messages (reply_to);

-- لازمة لوصول أحداث UPDATE/DELETE كاملة عبر Realtime
alter table public.messages replica identity full;

-- 2) صلاحية تعديل رسائلك فقط
drop policy if exists messages_update_own on public.messages;
create policy messages_update_own on public.messages
  for update to authenticated
  using (sender_id = auth.uid())
  with check (sender_id = auth.uid());

-- 3) جدول تفاعلات الرسائل
create table if not exists public.message_reactions (
  id         uuid primary key default gen_random_uuid(),
  message_id bigint not null references public.messages (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 8),
  created_at timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

create index if not exists message_reactions_message_idx on public.message_reactions (message_id);

alter table public.message_reactions enable row level security;

drop policy if exists message_reactions_select on public.message_reactions;
create policy message_reactions_select on public.message_reactions
  for select to authenticated
  using (
    exists (
      select 1 from public.messages m
      where m.id = message_id and public.is_room_member(m.room_id)
    )
  );

drop policy if exists message_reactions_insert on public.message_reactions;
create policy message_reactions_insert on public.message_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.messages m
      where m.id = message_id and public.is_room_member(m.room_id)
    )
  );

drop policy if exists message_reactions_delete on public.message_reactions;
create policy message_reactions_delete on public.message_reactions
  for delete to authenticated
  using (user_id = auth.uid());

-- 4) الصلاحيات
grant update on public.messages to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;
