# Ruwan’s HomeStay

A lightweight reservation manager built with React, TypeScript, and Vite. Add bookings manually or extract details from a PDF voucher, review stays on the calendar, and see reminders for upcoming arrivals and departures.

## Run locally

```sh
npm install
npm run dev
```

Without Supabase environment variables, local development stores reservations in this browser only. Configure Supabase before using the app for private guest data.

## Supabase setup

For an existing installation, use the Supabase project that already holds the reservations and its existing owner account. For a new installation, enable email/password authentication, create an owner account, and run [the reservations migration](supabase/migrations/202612010001_reservations.sql) in the project SQL Editor to create the reservations table and private voucher bucket.

Add the project URL and publishable key to a `.env.local` file:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

Restart the dev server and sign in with the owner account. The app uses Supabase Auth, row-level security, and owner-scoped Storage paths.

PDF vouchers are parsed locally in the browser; their contents are not sent to an AI service. When Supabase is configured, the original PDF is uploaded to the private bucket under the signed-in user’s folder.

## Vercel production setup

1. Open the existing HomeStay project in Vercel. In **Settings**, verify that the **Root Directory** points to the repository root containing `package.json` and `vite.config.ts`. Use the **Vite** framework preset, `npm run build` as the build command, and `dist` as the output directory.
2. In **Settings → Environment Variables**, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for **Production**. Copy the project URL and browser publishable key (or legacy anon key) from the existing Supabase project. Keep service-role and secret keys out of all `VITE_*` variables because Vite includes those values in browser code. Production builds require both settings.
3. Deploy the revision containing the fix to the Vercel production branch. If the revision is already deployed, use **Deployments → Redeploy** on that production deployment after saving the variables. Vite reads them at build time. See [Vercel’s environment variable instructions](https://vercel.com/docs/environment-variables/managing-environment-variables).
4. Open the production URL in a private window. Confirm the app asks you to sign in. Sign in with the original reservation owner’s account and open **Reservations → All**. Check a known booking, refresh, and confirm it is still there. Sign out and confirm the list disappears.

## If the signed-in list is empty

In the existing Supabase project, find the account’s UUID under **Authentication → Users**. The app and the reservation read policy both match that UUID against `public.reservations.user_id`. An account recreated with the same email can have a different UUID. In the SQL Editor, run this read-only check using the UUID from the dashboard. It returns counts without any guest fields.

```sql
select count(*) as total_reservations,
       count(*) filter (where user_id = 'REPLACE_WITH_OWNER_UUID'::uuid) as owned_reservations
from public.reservations;
```

If the total is positive and the owner count is zero, identify the original owner account. If ownership needs to be repaired, have a Supabase administrator verify which rows belong to the correct account and review any associated voucher paths before making changes. Keep row-level security enabled and the voucher bucket private. If the app reports a load error, check that the existing project exposes `public.reservations` through its Data API and has the authenticated SELECT grant and owner SELECT policy shown in the migration.

