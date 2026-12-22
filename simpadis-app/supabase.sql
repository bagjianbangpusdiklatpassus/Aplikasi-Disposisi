-- SIMPADIS: jalankan seluruh skrip ini pada Supabase SQL Editor.
-- Akun yang mendaftar otomatis berstatus pending.
-- Administrator harus mengubah status menjadi approved sebelum akun dapat mengakses arsip.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'user' check (role in ('admin','user')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

create or replace function public.handle_new_simpadis_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, status)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    'user',
    'pending'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_simpadis on auth.users;
create trigger on_auth_user_created_simpadis
after insert on auth.users
for each row execute procedure public.handle_new_simpadis_user();

-- Tambahkan profil untuk akun yang mungkin sudah ada sebelum skrip ini dijalankan.
insert into public.profiles (id, email, full_name, role, status)
select id, email, coalesce(raw_user_meta_data->>'full_name', split_part(email, '@', 1)), 'user', 'pending'
from auth.users
on conflict (id) do nothing;

create table if not exists public.dispositions (
  id uuid primary key default gen_random_uuid(),
  agenda_no text,
  received_from text,
  letter_no text,
  letter_date date,
  received_date date,
  received_time time,
  forwarded_to text,
  forwarded_date date,
  subject text not null,
  recipients jsonb not null default '[]'::jsonb,
  recipient_other_1 text,
  recipient_other_2 text,
  directives jsonb not null default '[]'::jsonb,
  note_kabag text,
  note_kasi text,
  kasi_type text not null default 'Dik/Lat',
  resolution text,
  status text not null default 'Baru' check (status in ('Baru','Diproses','Selesai')),
  created_by uuid references auth.users(id) on delete set null,
  created_by_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.dispositions enable row level security;
grant select, insert, update, delete on public.dispositions to authenticated;

drop policy if exists "Signed-in users can read dispositions" on public.dispositions;
drop policy if exists "Signed-in users can add dispositions" on public.dispositions;
drop policy if exists "Signed-in users can update dispositions" on public.dispositions;
drop policy if exists "Signed-in users can delete dispositions" on public.dispositions;
drop policy if exists "Approved users can read dispositions" on public.dispositions;
drop policy if exists "Approved users can add dispositions" on public.dispositions;
drop policy if exists "Approved users can update dispositions" on public.dispositions;
drop policy if exists "Approved users can delete dispositions" on public.dispositions;

create policy "Approved users can read dispositions"
  on public.dispositions for select to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.status = 'approved'
  ));

create policy "Approved users can add dispositions"
  on public.dispositions for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'approved')
  );

create policy "Approved users can update dispositions"
  on public.dispositions for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'approved'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'approved'));

create policy "Approved users can delete dispositions"
  on public.dispositions for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'approved'));

create index if not exists dispositions_created_at_idx on public.dispositions (created_at desc);
create index if not exists dispositions_status_idx on public.dispositions (status);
