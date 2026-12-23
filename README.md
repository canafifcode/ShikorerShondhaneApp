# Shikorer Shondhane

Family website: family tree (ancestors, descendants, branches), yearly picnic events, and photo/video memories uploaded by members.

**Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage) · React Flow (tree viewer)

## Setup

1. **Create a Supabase project** at <https://supabase.com>.
2. **Run the schema:** open *SQL Editor* in the Supabase dashboard and run each file in [supabase/migrations/](supabase/migrations/) in order (`0001_init.sql`, `0002_grants.sql`, `0003_event_lifecycle.sql`, `0004_super_admin.sql`).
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
   set role = 'admin', status = 'approved', is_super_admin = true
   where email = 'you@example.com';
   ```
   Then sign in at <http://localhost:3000/admin/login>. You are now the **super admin**, and can promote other admins from the *Members* page.

## How access works

| Who | Can do |
|---|---|
| Visitors | See the home page and the list of events |
| Signed-up, not yet approved | See their account page with a "waiting for approval" notice |
| Approved members | See the family tree, people and approved media; upload photos/videos (held for review) |
| Admins | Everything above, plus run the whole site from the admin panel at `/admin` (see below) |

Admins use a separate login (`/admin/login`) and panel (`/admin`). Both sides share one Supabase account system; the admin login refuses accounts without the admin role, and every admin page checks the role again on the server. The database's row-level security enforces the same rules, so they hold even if someone calls the API directly.

## Super admin

One account is the super admin. The database enforces these rules, so they hold even if someone bypasses the website:

- Other admins can't block, demote or edit the super admin's account.
- Only the super admin can make or remove admins, or block or unblock an admin. Ordinary admins approve and block members and run everything else.
- The super admin can't be demoted or blocked at all, even by themselves.
- The super admin title can't be given or taken from the website. To hand it to someone else, run this in the SQL editor:
  ```sql
  begin;
  update public.profiles set is_super_admin = false where is_super_admin;
  update public.profiles set is_super_admin = true, role = 'admin', status = 'approved'
    where email = 'new-super-admin@example.com';
  commit;
  ```

## Admin panel

Everything is managed from `/admin`. No database access is needed after the first admin exists.

| Section | What admins do there |
|---|---|
| Dashboard | See what needs attention: accounts to approve, uploads to review, current events |
| Members | Approve or block accounts, make or remove admins, link each account to its person in the tree |
| People | Add, edit and delete people; upload photos; link parents, children and spouses; add a new relative in one step |
| Branches | Create family branches and choose each branch's head |
| Events | Create events, edit details and cover photo, **start** and **end** events, open or close uploads, delete |
| Uploads | Approve, reject or delete photos and videos from members |

**Event lifecycle:** *upcoming* → *ongoing* (admin starts it) → *ended* (admin ends it). Members can upload while an event is ongoing or ended, as long as uploads are open. An ended event can be reopened.

**Tree safety checks:** a person can have at most two parents, the same link can't be added twice, and a link that would make someone their own ancestor is refused by the database.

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
    admin/(panel)/         admin panel (guarded by requireAdmin): dashboard, members,
                           people, branches, events, media
    auth/confirm/          handles links in confirmation emails
  components/admin/        admin forms, buttons, photo uploader, sidebar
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
