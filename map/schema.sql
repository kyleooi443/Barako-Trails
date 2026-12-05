-- Batangas memory map: database, rules and photo storage.
-- Run once in the Supabase SQL editor. Safe to run again.
-- Also turn on: Authentication → Sign In / Providers → Anonymous sign-ins.

create table if not exists public.pins (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lng double precision not null check (lng between 120.55 and 121.45),
  lat double precision not null check (lat between 13.45 and 14.25),
  quote text not null check (char_length(btrim(quote)) between 1 and 280),
  name text check (char_length(name) <= 40),
  photo_path text,
  track_id bigint not null,
  track_name text not null check (char_length(track_name) <= 300),
  artist_name text not null check (char_length(artist_name) <= 300),
  -- Regexes, not LIKE: '%' would also match 'https://evil.example/x.mzstatic.com/'.
  preview_url text not null check (preview_url ~ '^https://audio-ssl\.itunes\.apple\.com/'),
  artwork_url text not null check (artwork_url ~ '^https://[a-z0-9-]+\.mzstatic\.com/')
);

create index if not exists pins_user_created on public.pins (user_id, created_at);

-- Which part of the 30-second preview plays: start second and length. Added
-- after launch, so "add column if not exists" keeps reruns safe; old pins play
-- the whole preview.
alter table public.pins add column if not exists clip_start smallint not null default 0
  check (clip_start between 0 and 25);
alter table public.pins add column if not exists clip_length smallint not null default 30
  check (clip_length between 5 and 30);
alter table public.pins drop constraint if exists pins_clip_fits;
alter table public.pins add constraint pins_clip_fits check (clip_start + clip_length <= 30);

-- The map avatar's picture: a 96px JPEG kept in the row as a data URL, so the
-- map never downloads full photos. Only a small JPEG data URL gets in.
alter table public.pins add column if not exists photo_thumb text
  check (char_length(photo_thumb) <= 16000 and photo_thumb ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$');

-- The server, not the browser, decides who posted and when, so the hourly cap
-- can't be dodged with a forged timestamp.
create or replace function public.pins_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.user_id := auth.uid();
  new.created_at := now();
  if (select count(*) from public.pins
      where user_id = new.user_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limit';
  end if;
  return new;
end $$;

drop trigger if exists pins_before_insert on public.pins;
create trigger pins_before_insert before insert on public.pins
  for each row execute function public.pins_before_insert();

-- Row Level Security: everyone reads; signed-in (including anonymous) visitors
-- post; people delete only their own. Nobody edits.
alter table public.pins enable row level security;

grant select on public.pins to anon, authenticated;
grant insert, delete on public.pins to authenticated;

drop policy if exists "pins are public" on public.pins;
create policy "pins are public" on public.pins
  for select to anon, authenticated using (true);

drop policy if exists "visitors post as themselves" on public.pins;
create policy "visitors post as themselves" on public.pins
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (photo_path is null
         or photo_path ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$'))
  );

drop policy if exists "owners delete" on public.pins;
create policy "owners delete" on public.pins
  for delete to authenticated using (user_id = (select auth.uid()));

-- Photos: public to read, 2 MB JPEG or WebP, each visitor writes only to a
-- folder named after their own user id, at most 5 files an hour (the pin cap
-- doesn't cover storage, so without this one visitor could fill the 1 GB tier).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pin-photos', 'pin-photos', true, 2097152, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- A policy on storage.objects can't read storage.objects itself (Postgres stops
-- it as infinite recursion), so the hourly count runs in a security definer
-- function, outside row security. It only counts the caller's own folder.
create or replace function public.my_pin_photos_last_hour() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects o
  where o.bucket_id = 'pin-photos'
    and (storage.foldername(o.name))[1] = auth.uid()::text
    and o.created_at > now() - interval '1 hour';
$$;
revoke execute on function public.my_pin_photos_last_hour() from public, anon;
grant execute on function public.my_pin_photos_last_hour() to authenticated;

drop policy if exists "pin photos: upload to own folder" on storage.objects;
create policy "pin photos: upload to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pin-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.my_pin_photos_last_hour()) < 5
  );

drop policy if exists "pin photos: see own folder" on storage.objects;
create policy "pin photos: see own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'pin-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "pin photos: delete own" on storage.objects;
create policy "pin photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pin-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
