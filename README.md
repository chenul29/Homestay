# Ruwan’s HomeStay

A lightweight reservation manager built with React, TypeScript, and Vite. Add bookings manually or extract details from a PDF voucher, review stays on the calendar, and see reminders for upcoming arrivals and departures.

## Run locally

```sh
npm install
npm run dev
```

Without Supabase environment variables, the app opens with an empty reservation list and stores any reservations in this browser only. They will not sync across devices. Configure Supabase before using the app for private guest data.

## Supabase setup

Create a Supabase project, enable email/password authentication, and create the owner account in the Supabase dashboard. Add a private Storage bucket named `reservation-vouchers`, then run this SQL in the project’s SQL editor:

```sql
create table public.reservations (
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

create policy "Owners can read their reservations"
  on public.reservations for select to authenticated
  using (auth.uid() = user_id);
create policy "Owners can add their reservations"
  on public.reservations for insert to authenticated
  with check (auth.uid() = user_id);
create policy "Owners can update their reservations"
  on public.reservations for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "Owners can delete their reservations"
  on public.reservations for delete to authenticated
  using (auth.uid() = user_id);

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

alter publication supabase_realtime add table public.reservations;
```

The Storage bucket must be **private**. Add the project URL and anon key to a `.env.local` file:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

Restart the dev server and sign in with the owner account. The app uses Supabase Auth, row-level security, and owner-scoped Storage paths; it never embeds a service-role key. Configure Supabase Auth redirect URLs for your deployed app before production use.

PDF vouchers are parsed locally in the browser; their contents are not sent to an AI service. When Supabase is configured, the original PDF is uploaded to the private bucket under the signed-in user’s folder.
