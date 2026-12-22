-- Jalankan sekali melalui Supabase Dashboard > SQL Editor.
-- Semua pengguna yang berhasil login akan dapat melihat dan mengelola data disposisi.
-- Buat akun pengguna secara manual di Authentication > Users. Jangan aktifkan pendaftaran publik.

create extension if not exists pgcrypto;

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

create policy "Signed-in users can read dispositions"
  on public.dispositions for select to authenticated
  using (auth.uid() is not null);

create policy "Signed-in users can add dispositions"
  on public.dispositions for insert to authenticated
  with check (auth.uid() is not null and (created_by is null or created_by = auth.uid()));

create policy "Signed-in users can update dispositions"
  on public.dispositions for update to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

create policy "Signed-in users can delete dispositions"
  on public.dispositions for delete to authenticated
  using (auth.uid() is not null);

create index if not exists dispositions_created_at_idx on public.dispositions (created_at desc);
create index if not exists dispositions_status_idx on public.dispositions (status);
