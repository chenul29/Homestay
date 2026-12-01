# Ruwan’s HomeStay

A lightweight reservation manager built with React, TypeScript, and Vite. Add bookings manually or extract details from a PDF voucher, review stays on the calendar, and see reminders for upcoming arrivals and departures.

## Run locally

```sh
npm install
npm run dev
```

Without Supabase environment variables, the app opens with an empty reservation list and stores any reservations in this browser only. They will not sync across devices. Configure Supabase before using the app for private guest data.

## Supabase setup

Create a Supabase project, enable email/password authentication, and create the owner account in the Supabase dashboard. Run [the reservations migration](supabase/migrations/202612010001_reservations.sql) in the project SQL Editor to create the reservations table and private voucher bucket.

Add the project URL and publishable key to a `.env.local` file:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

Restart the dev server and sign in with the owner account. The app uses Supabase Auth, row-level security, and owner-scoped Storage paths; it never embeds a service-role key. Configure Supabase Auth redirect URLs for your deployed app before production use.

PDF vouchers are parsed locally in the browser; their contents are not sent to an AI service. When Supabase is configured, the original PDF is uploaded to the private bucket under the signed-in user’s folder.

