begin;
insert into storage.buckets (id, name, public)
values ('reservation-vouchers', 'reservation-vouchers', false)
on conflict (id) do update set public = false;

create table if not exists public.reservations (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  agency text,
  tour_number text,
  guest_name text,
  arrival_date date,
  departure_date date,
  adults integer,
  children integer,
  rooms integer,
  room_type text,
  meal_plan text,
  rate_per_room numeric,
  currency text,
  dietary_requirements text,
  contact_person text,
  contact_number text,
  notes text,
  voucher_path text,
  created_at timestamptz not null default now(),
  constraint reservation_dates_valid check (
    arrival_date is null or departure_date is null or departure_date >= arrival_date
  )
);

alter table public.reservations enable row level security;
grant select, insert, update, delete on public.reservations to authenticated;

drop policy if exists "Owners can read their reservations" on public.reservations;
create policy "Owners can read their reservations"
  on public.reservations for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Owners can add their reservations" on public.reservations;
create policy "Owners can add their reservations"
  on public.reservations for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "Owners can update their reservations" on public.reservations;
create policy "Owners can update their reservations"
  on public.reservations for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
drop policy if exists "Owners can delete their reservations" on public.reservations;
create policy "Owners can delete their reservations"
  on public.reservations for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Owners can manage their private vouchers" on storage.objects;
create policy "Owners can manage their private vouchers"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'reservation-vouchers'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'reservation-vouchers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reservations') then
    alter publication supabase_realtime add table public.reservations;
  end if;
end $$;
commit;

