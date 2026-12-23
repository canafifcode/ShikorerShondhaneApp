# Shikorer Shondhane

Family website: family tree (ancestors, descendants, branches), yearly picnic events, and photo/video memories uploaded by members.

**Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage) · React Flow (tree viewer)

## Setup

1. **Create a Supabase project** at <https://supabase.com>.
2. **Run the schema:** open *SQL Editor* in the Supabase dashboard and run each file in [supabase/migrations/](supabase/migrations/) in order (`0001_init.sql`, then `0002_grants.sql`).
3. **Set environment variables:** copy `.env.example` to `.env.local` and fill in the project URL and publishable key from *Project Settings → API Keys*.
4. **Set the auth redirect URL:** in *Authentication → URL Configuration*, set *Site URL* to `http://localhost:3000` (your real domain in production) and add `http://localhost:3000/auth/confirm` to *Redirect URLs*.
5. **Start the app:**
   ```bash
   npm install
   npm run dev
   ```
6. **Create the first admin:** sign up at <http://localhost:3000/signup>, confirm the email, then run this in the SQL editor:
   ```sql
   update public.profiles
   set role = 'admin', status = 'approved'
   where email = 'you@example.com';
   ```
   Then sign in at <http://localhost:3000/admin/login>. Other admins can be promoted from the *Members* page.

## How access works

| Who | Can do |
|---|---|
| Visitors | See the home page and the list of events |
| Signed-up, not yet approved | See their account page with a "waiting for approval" notice |
| Approved members | See the family tree, people and approved media; upload photos/videos (held for review) |
| Admins | Everything above, plus edit the tree, events and members, and approve uploads, at `/admin` |

Admins use a separate login (`/admin/login`) and panel (`/admin`). Both sides share one Supabase account system; the admin login refuses accounts without the admin role, and every admin page checks the role again on the server. The database's row-level security enforces the same rules, so they hold even if someone calls the API directly.

## Project layout

```
src/
  proxy.ts                 refreshes the session; sends signed-out users to the right login
  lib/
    supabase/              server and browser Supabase clients
    auth.ts                getSession, requireUser, requireAdmin
    types.ts               table types (replace with `supabase gen types` later)
  app/
    (site)/                public and member pages: home, events, tree, login, signup, account
    admin/login/           admin login
    admin/(panel)/         admin panel: dashboard, members (guarded by requireAdmin)
    auth/confirm/          handles links in confirmation emails
supabase/migrations/       database schema, security rules, storage bucket
```

## Family tree model

People are rows in `persons`; family links are rows in `relationships`:

- `parent_of`: `person_a` is a parent of `person_b`
- `spouse_of`: `person_a` and `person_b` are married (stored once, smaller id first)

`get_descendants(person_id)` and `get_ancestors(person_id)` return everyone below or above a person, with the number of generations between them:

```ts
const { data } = await supabase.rpc("get_descendants", { root: personId });
```

## Uploads

Files go straight from the browser to the private `media` bucket under `<user_id>/<event_id>/...`, so large videos never pass through the Next.js server. A `media` row is created with status `pending`; an admin approves it before other members can see it. Files are shown through signed URLs.

The Supabase free plan limits each upload to 50 MB. For longer videos, upgrade the plan or move video to a service such as Mux or Cloudflare Stream.
