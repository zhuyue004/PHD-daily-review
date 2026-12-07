-- Supabase Dashboard → SQL Editor：为共享操作日志和跨设备停止状态运行一次。
create table if not exists public.phd_sync_events (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists phd_sync_events_user_created_idx
on public.phd_sync_events (user_id, created_at desc);
alter table public.phd_sync_events enable row level security;
grant select, insert, update, delete on public.phd_sync_events to authenticated;
drop policy if exists "Users read their own sync events" on public.phd_sync_events;
create policy "Users read their own sync events" on public.phd_sync_events
for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users insert their own sync events" on public.phd_sync_events;
create policy "Users insert their own sync events" on public.phd_sync_events
for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update their own sync events" on public.phd_sync_events;
create policy "Users update their own sync events" on public.phd_sync_events
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users delete their own sync events" on public.phd_sync_events;
create policy "Users delete their own sync events" on public.phd_sync_events
for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.phd_sync_control (
  user_id uuid primary key references auth.users(id) on delete cascade,
  paused boolean not null default false,
  device_id text not null default '',
  device_name text not null default '',
  reason text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.phd_sync_control enable row level security;
grant select, insert, update on public.phd_sync_control to authenticated;
drop policy if exists "Users read their own sync control" on public.phd_sync_control;
create policy "Users read their own sync control" on public.phd_sync_control
for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users insert their own sync control" on public.phd_sync_control;
create policy "Users insert their own sync control" on public.phd_sync_control
for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update their own sync control" on public.phd_sync_control;
create policy "Users update their own sync control" on public.phd_sync_control
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
