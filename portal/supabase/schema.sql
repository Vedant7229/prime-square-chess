-- =====================================================================
-- Prime Square Chess Academy — Student & Parent Portal
-- Supabase schema: tables, Storage bucket, RLS policies.
-- Run once in the Supabase SQL editor (safe to re-run).
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Role helper
-- Admin = auth user whose app_metadata.role = 'admin'. app_metadata can
-- only be set with the service role key, so users cannot grant it to
-- themselves. Make the owner an admin with:
--   update auth.users
--      set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}'
--    where email = 'owner@example.com';
-- (They must sign in again for the new JWT claim to take effect.)
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

-- ---------------------------------------------------------------------
-- students
-- ---------------------------------------------------------------------
create table if not exists public.students (
  id               uuid primary key default gen_random_uuid(),
  auth_user_id     uuid unique references auth.users (id) on delete set null,
  student_code     text not null unique
                   check (student_code ~ '^PSCA-[0-9]+$'),
  full_name        text not null,
  age              int check (age between 3 and 99),
  date_joined      date not null default current_date,
  level            text not null default 'Beginner'
                   check (level in ('Beginner', 'Intermediate', 'Advanced')),
  photo_url        text,          -- Storage object path in 'student-photos'
  parent_name      text,
  address          text,
  city             text,
  state            text,
  country          text,
  lichess_username text,
  fide_id          text,
  coach_note       text,
  homework         text,
  created_at       timestamptz not null default now()
);

create index if not exists students_level_idx on public.students (level);
create index if not exists students_auth_user_idx on public.students (auth_user_id);

-- ---------------------------------------------------------------------
-- lichess_snapshots (cached Lichess API data, one row per student)
-- ---------------------------------------------------------------------
create table if not exists public.lichess_snapshots (
  student_id          uuid primary key references public.students (id) on delete cascade,
  ratings_json        jsonb not null default '{}'::jsonb,  -- {rapid, blitz, bullet, puzzle}
  rating_history_json jsonb not null default '{}'::jsonb,  -- daily points per perf
  games_last_30_days  int not null default 0,
  wins                int not null default 0,
  losses              int not null default 0,
  draws               int not null default 0,
  active_days_last_30 int not null default 0 check (active_days_last_30 between 0 and 30),
  last_synced_at      timestamptz
);

-- ---------------------------------------------------------------------
-- attendance
-- ---------------------------------------------------------------------
create table if not exists public.attendance (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  class_date date not null,
  status     text not null check (status in ('present', 'absent', 'no_class')),
  unique (student_id, class_date)
);

create index if not exists attendance_date_idx on public.attendance (class_date);

-- ---------------------------------------------------------------------
-- Row-Level Security
-- admin: full CRUD. student: SELECT own rows only. No student writes.
-- Server-side Lichess auto-sync writes snapshots with the service role
-- key (bypasses RLS) — never expose that key to the browser.
-- ---------------------------------------------------------------------
alter table public.students          enable row level security;
alter table public.lichess_snapshots enable row level security;
alter table public.attendance        enable row level security;

-- students
drop policy if exists "admin all students" on public.students;
create policy "admin all students" on public.students
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "student reads own profile" on public.students;
create policy "student reads own profile" on public.students
  for select to authenticated
  using (auth_user_id = auth.uid());

-- lichess_snapshots
drop policy if exists "admin all snapshots" on public.lichess_snapshots;
create policy "admin all snapshots" on public.lichess_snapshots
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "student reads own snapshot" on public.lichess_snapshots;
create policy "student reads own snapshot" on public.lichess_snapshots
  for select to authenticated
  using (exists (
    select 1 from public.students s
    where s.id = lichess_snapshots.student_id and s.auth_user_id = auth.uid()
  ));

-- attendance
drop policy if exists "admin all attendance" on public.attendance;
create policy "admin all attendance" on public.attendance
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "student reads own attendance" on public.attendance;
create policy "student reads own attendance" on public.attendance
  for select to authenticated
  using (exists (
    select 1 from public.students s
    where s.id = attendance.student_id and s.auth_user_id = auth.uid()
  ));

-- ---------------------------------------------------------------------
-- Storage: student photos (private bucket; serve via signed URLs)
-- Object path convention: {student_id}/{filename}
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-photos', 'student-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admin all student photos" on storage.objects;
create policy "admin all student photos" on storage.objects
  for all to authenticated
  using (bucket_id = 'student-photos' and public.is_admin())
  with check (bucket_id = 'student-photos' and public.is_admin());

drop policy if exists "student reads own photo" on storage.objects;
create policy "student reads own photo" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'student-photos'
    and exists (
      select 1 from public.students s
      where s.auth_user_id = auth.uid()
        and s.id::text = (storage.foldername(name))[1]
    )
  );
