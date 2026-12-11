-- 在 Supabase Dashboard → SQL Editor 中一次性运行本文件。
create table if not exists public.phd_sync_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.phd_sync_data enable row level security;
grant select, insert, update on public.phd_sync_data to authenticated;

drop policy if exists "Users read their own PhD data" on public.phd_sync_data;
drop policy if exists "Users insert their own PhD data" on public.phd_sync_data;
drop policy if exists "Users update their own PhD data" on public.phd_sync_data;
create policy "Users read their own PhD data" on public.phd_sync_data
for select to authenticated using (auth.uid() = user_id);
create policy "Users insert their own PhD data" on public.phd_sync_data
for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update their own PhD data" on public.phd_sync_data
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 增量同步：每个功能模块单独一行。客户端先比较 content_hash，只传输发生变化的模块。
create table if not exists public.phd_sync_parts (
  user_id uuid not null references auth.users(id) on delete cascade,
  part text not null,
  payload jsonb not null default '[]'::jsonb,
  content_hash text not null,
  size_bytes bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, part),
  constraint phd_sync_parts_part_check check (part in ('records','notes','diaries','observations','references','manuscripts','plans','summaries','deleted','images'))
);

alter table public.phd_sync_parts enable row level security;
grant select, insert, update, delete on public.phd_sync_parts to authenticated;

drop policy if exists "Users read their own PhD sync parts" on public.phd_sync_parts;
drop policy if exists "Users insert their own PhD sync parts" on public.phd_sync_parts;
drop policy if exists "Users update their own PhD sync parts" on public.phd_sync_parts;
drop policy if exists "Users delete their own PhD sync parts" on public.phd_sync_parts;
create policy "Users read their own PhD sync parts" on public.phd_sync_parts
for select to authenticated using (auth.uid() = user_id);
create policy "Users insert their own PhD sync parts" on public.phd_sync_parts
for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update their own PhD sync parts" on public.phd_sync_parts
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete their own PhD sync parts" on public.phd_sync_parts
for delete to authenticated using (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('phd-note-images', 'phd-note-images', false)
on conflict (id) do nothing;

drop policy if exists "Users read their own note images" on storage.objects;
drop policy if exists "Users upload their own note images" on storage.objects;
drop policy if exists "Users update their own note images" on storage.objects;
drop policy if exists "Users delete their own note images" on storage.objects;
create policy "Users read their own note images" on storage.objects
for select to authenticated using (bucket_id = 'phd-note-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users upload their own note images" on storage.objects
for insert to authenticated with check (bucket_id = 'phd-note-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users update their own note images" on storage.objects
for update to authenticated using (bucket_id = 'phd-note-images' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'phd-note-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete their own note images" on storage.objects
for delete to authenticated using (bucket_id = 'phd-note-images' and (storage.foldername(name))[1] = auth.uid()::text);
