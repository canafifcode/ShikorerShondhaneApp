# Shikorer Shondhane

Family website: family tree (ancestors, descendants, branches), yearly picnic events, and photo/video memories uploaded by members.

**Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage) · React Flow (tree viewer)

## Setup

1. **Create a Supabase project** at <https://supabase.com>.
2. **Run the schema:** open *SQL Editor* in the Supabase dashboard and run each file in [supabase/migrations/](supabase/migrations/) in order (`0001_init.sql`, `0002_grants.sql`, `0003_event_lifecycle.sql`, `0004_super_admin.sql`, `0005_join_requests.sql`, `0006_passed_away_and_suggestions.sql`, `0007_phone_and_privacy.sql`, `0008_memories.sql`, `0009_join_photo.sql`, `0010_member_photo.sql`, `0011_remove_member.sql`).
3. **Set environment variables:** copy `.env.example` to `.env.local` and fill in the project URL and publishable key from *Project Settings → API Keys*.
4. **Set the auth redirect URL:** in *Authentication → URL Configuration*, set *Site URL* to `http://localhost:3000` (your real domain in production) and add `http://localhost:3000/auth/confirm` to *Redirect URLs*.
   **Turn off email confirmation:** in *Authentication → Sign In / Providers → Email*, switch off **Confirm email** and save. New members are then signed in as soon as they sign up and go straight to their account page to wait for approval. (Every account still needs an admin's approval before it can see anything, so the email check isn't what keeps strangers out.)
5. **Start the app:**
   ```bash
   npm install
   npm run dev
   ```
6. **Create the first admin:** sign up at <http://localhost:3000/signup>, then run this in the SQL editor:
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
| Signed-up, not yet approved | See their account page: a "waiting for approval" notice, what they sent, and a name search to point at their father, mother and themselves in the tree |
| Approved members | See the family tree, people and approved media; upload photos/videos (held for review) |
| Admins | Everything above, plus run the whole site from the admin panel at `/admin` (see below) |

Admins use a separate login (`/admin/login`) and panel (`/admin`). Both sides share one Supabase account system; the admin login refuses accounts without the admin role, and every admin page checks the role again on the server. The database's row-level security enforces the same rules, so they hold even if someone calls the API directly.

## Joining

1. **Sign-up** asks for email and password, full name (and Bangla name), gender, date of birth, an About section, father's and mother's names, and the names of any wife or husband and children. Each relative has a *Passed away* tick box with an optional date of death; approval records it. The database keeps these as a *join request* (`join_requests`), and the account starts as pending. No email confirmation is needed: the new member is signed in straight away and taken to their account page. They can also add a **photo of themselves** (optional), at sign-up or later on their account page; it is shrunk in the browser and kept in their own folder (`<user_id>/join/`, at most 3 files) until an admin decides.
2. **While waiting**, the member's account page lets them search the tree by name and say who their father and mother are, or which entry is them if someone already added them. Pending accounts can't read the tree, so this search (`join_find_people`) shows only names, birth years and parents' names, at most 8 at a time, for signed-in accounts that aren't blocked.
3. **An admin reviews** the request from *Members → Review and add to tree*. For each person named, the admin chooses: add as a new person, leave out, or an existing tree entry. The member's own picks and exact name matches are already selected. For children, the admin also chooses which spouse is the other parent.
4. **Approve and add to the tree** runs `approve_join_request`. If the member sent a photo and *Use the photo they sent* is ticked (it is by default), the photo is copied in with the tree's photos and set on their entry, replacing any photo it had; the member's own copy is then removed. It adds the new people and links, approves the account and links it to the member's entry, all in one transaction, so if anything fails nothing changes. An existing entry chosen for the member only has its empty fields filled in.

Accounts made before this, or approved with the plain *Approve* button, are linked to the tree by hand as before.

**Members' own photos.** Every member can add, change or remove their photo on their account page:

- *Waiting for approval:* the photo goes with their join request (see step 4 above).
- *Approved and linked to the tree:* the photo goes straight onto their entry, without waiting for an admin. It replaces whatever photo the entry had.
- *Approved but not linked yet:* the photo is kept on their account and moves onto their entry as soon as an admin links the account, however that's done.

These photos stay in the member's own folder (`<user_id>/profile/`, at most 3 files); the storage rules (0010) let family members see any file a tree entry uses as its photo, and stop members deleting the one in use. `set_my_photo()` checks the photo really is the member's own upload.

## Suggestions (and family who have passed away)

Most of the departed generations are known best by older family members, so any approved member can help fill them in:

- On any profile, **Suggest a change** lets a member correct or add details (including *passed away* and the date of death, and the About text), suggest a photo, or **add a missing relative**: a father, mother, wife or husband, son or daughter, or brother or sister (added as a child of the same parents). They can add a note on how they know.
- Suggestions are stored in `suggestions` and change nothing until an admin applies them. Members see their own suggestions and what happened to them on their account page, and can withdraw one that hasn't been reviewed.
- Admins review them under **Suggestions**: for edits, each suggested field is shown next to the current value and can be adjusted; for new relatives, every field and the link to the other parent can be adjusted. **Apply to the tree** runs `apply_suggestion` in one transaction. A suggested photo is copied from the member's folder into `admin/people/` so all members can see it. Rejecting can include a reason the member sees.

## Security and privacy

What protects members' information:

- **Who sees what.** Everything personal is behind Supabase row-level security, not just hidden in the app: the tree, profiles and photos are for approved members only; phone numbers, emails and join requests only for the person themselves and the admins; suggestions only for their author and the admins. Uploads go to a private bucket and are shown through short-lived signed links. The database tests check these rules.
- **Phone numbers.** Required at sign-up (stored as +8801712345678). Members can change their own on the account page; members who joined earlier are asked to add one there. Admins see them on *Members*.
- **Sessions end on their own.** After **30 minutes without activity** (15 in the admin panel) and after **7 days** however active. The browser shows a one-minute warning, then signs out, even if the page is just left open. The proxy enforces the same limits on the server using a signed, httpOnly `ss_activity` cookie and the login time inside Supabase's verified token, so editing or deleting the cookie doesn't extend a session. Limits live in [src/lib/session-policy.ts](src/lib/session-policy.ts).
- **Cookies.** Supabase's session cookies are HTTPS-only in production, not sent on requests from other sites (`SameSite=Lax`) and expire with the session. They can't be httpOnly because the browser uploads files straight to storage.
- **Nothing private is cached or indexed.** Signed-in and private pages are sent with `Cache-Control: no-store` (Back after logging out shows nothing) and `X-Robots-Tag: noindex`; `robots.txt` keeps search engines to the front pages.
- **Browser protections** ([next.config.ts](next.config.ts)): a Content Security Policy that only allows scripts from this site and data from this site and Supabase; no framing by other sites; no referrer sent to other sites (page addresses contain people's ids); camera, microphone and location turned off; HSTS in production.

**Before going live:**

1. Set `SESSION_SECRET` to 32+ random characters (`node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`). The site refuses to run in production without it.
2. In Supabase → *Authentication*: **Confirm email** is off on purpose (admin approval does the gatekeeping), so turn on **CAPTCHA protection** for sign-ups (Turnstile or hCaptcha) to stop bots creating accounts; set the minimum password length (10+ recommended); on a paid plan, also turn on **leaked password protection** and the **session time-box / inactivity timeout** as a second layer.
3. Serve the site over HTTPS only, and set `NEXT_PUBLIC_SITE_URL` to that address.
4. Give admin rights sparingly; admins can see every member's email and phone number.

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
| Suggestions | Apply or reject members' corrections and missing relatives |
| Members | Review join requests and approve members into the tree, block accounts, make or remove admins, link each account to its person in the tree |
| Tree builder | See the whole tree and drag *New man* / *New woman* onto it: above someone adds a parent, below adds a child, beside adds a husband, wife, brother or sister. A short form then asks for the name, dates and an optional photo, and offers the obvious extra link (the spouse as the other parent of a child; the existing parent as the new parent's husband or wife). On a phone, tap a person for the same choices as buttons. Try it without a database at `/dev/tree-builder-preview` (development only, saves nothing). |
| People | Add, edit and delete people; upload photos (also straight from the *Add a person* and *Add a new relative* forms); link parents, children and spouses; add a new relative in one step |
| Branches | Create family branches and choose each branch's head |
| Events | Create events, edit details and cover photo, **start** and **end** events, open or close uploads, delete |
| Uploads | Approve, reject or delete photos and videos from members |

**Event lifecycle:** *upcoming* → *ongoing* (admin starts it) → *ended* (admin ends it). Members can upload while an event is ongoing or ended, as long as uploads are open. An ended event can be reopened.

**Tree safety checks:** a person can have at most two parents, the same link can't be added twice, and a link that would make someone their own ancestor is refused by the database.

## Demo family and tests

A made-up family of 35 people over five generations lives in [supabase/seed/demo-family.json](supabase/seed/demo-family.json). It covers the tricky cases: a man with two wives and half-siblings, second cousins who married, someone who never married, and three branches.

- **Load it into Supabase:** run [supabase/seed/demo_family.sql](supabase/seed/demo_family.sql) in the SQL editor. Running it again replaces the demo; it never touches real people.
- **Remove it:** run [supabase/seed/remove_demo_family.sql](supabase/seed/remove_demo_family.sql).
- **After editing the JSON:** run `npm run seed:demo` to regenerate both SQL files.
- **Preview without a database:** with `npm run dev` running, open <http://localhost:3000/dev/tree-preview> (development only). Add `?person=arif` or `?branch=jalil` to open on a person or branch.

`npm test` runs the tree logic tests and runs every migration plus the demo seed in a real in-process Postgres (PGlite), checking the seed, the family-link rules and the account rules.

The tree page also takes `?person=<id>` and `?branch=<id>`, so you can link someone straight to a relative.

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
  components/tree/         family tree viewer (cards, details panel)
  lib/tree/                tree logic: relationships, generations, couples, layout (+ tests)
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

## Picnics and memories

Each picnic has its own page at `/events/<slug>`, linked from **Picnics & memories**.

- **Anyone** can see the picnic's name, date, place and description. Photos, videos and the cover photo are for approved members only.
- **Members** share photos and videos from the picnic's page (drag and drop or *Choose files*, up to 20 at a time, each with an optional caption) once an admin has **started** the event, until the admin **closes uploads**. Photos can be up to 15 MB and videos up to 50 MB (JPG, PNG, WebP, HEIC, MP4, MOV, WebM). Photos are shrunk in the browser before they are sent (see below), so the 15 MB limit applies to the shrunk copy.
- Everything waits for an admin under **Uploads** in the admin panel. Until then only the person who shared it (under *Your uploads*, where they can remove it) and the admins can see it.
- Approved photos and videos appear in the picnic's gallery, newest first, with who shared them. Click one to see it full screen; use the arrow keys or swipe to move through them.

How it works: files go straight from the browser to the private `media` bucket under `<user_id>/<event_id>/<file>`, so large videos never pass through the Next.js server, and a `media` row is created with status `pending`. The storage rules (0008) only accept files in a member's own folder for an event that is taking uploads, and stop members deleting a file once it has been reviewed. The gallery comes from `event_memories()`, which returns approved items only, to approved members only. Files are shown through signed URLs that last an hour.

**Photo shrinking** (`src/lib/shrink-photo.ts`): every photo uploaded from the site, whether picnic photos, suggested profile photos or admin uploads, is resized in the browser before it is sent: at most 2560 px on the longest side for picnic photos and event covers, 1024 px for profile photos, saved as WebP (JPEG on older Safari). A typical 5–10 MB phone photo becomes a few hundred KB to about 1 MB, which matters on the free plan's 1 GB of storage. The copy also drops hidden details such as the GPS location. If the browser can't read a photo (HEIC outside Safari, for example) or the copy wouldn't be smaller, the original is sent unchanged. Videos are never changed.

The Supabase free plan limits each upload to 50 MB. For longer videos, upgrade the plan or move video to a service such as Mux or Cloudflare Stream.

## Language and dark mode

- **বাংলা / English:** the button in the header (or the mobile menu) switches every member-facing page between Bangla and English. The choice is kept in the `ss_lang` cookie for a year. First-time visitors whose browser prefers Bangla get Bangla; everyone else starts in English. Dates and numbers follow the language (১৫ জানুয়ারী, ২০২৭). Phone numbers typed with Bangla digits are accepted.
- The wording lives in `src/lib/i18n/messages/`, one file per area, with English and Bangla side by side; TypeScript refuses a Bangla entry that is missing. Server components use `getI18n()`, client components `useI18n()`.
- Names, places, picnic titles and other things people type are shown as entered. On profiles and in the tree the Bangla name is shown first in Bangla mode when there is one.
- The admin panel and the browser tab titles stay in English.
- **Look:** headings and the site name use Tiro Bangla, a traditional Bengali serif; everything else uses Hind Siliguri. Both cover Bangla and English (`src/app/layout.tsx`). The green is "banyan", taken from the logo; it replaces Tailwind's emerald scale in `globals.css`. The stitched line under the header and above the footer, and the dashed frames on featured cards (`.kantha`, `.kantha-frame`), are kantha running stitch, from the quilts Bengali families sew and hand down.
- **Dark mode:** the moon/sun button. It follows the device setting until someone picks, then remembers the choice in that browser. Dark colours are in `src/app/dark-theme.css`, generated by `node scripts/gen-dark-theme.mjs node_modules/tailwindcss/theme.css src/app/dark-theme.css /dev/null` (change the banyan values in both that script and `globals.css`); add `keep-colors` to an element that should keep its light colours.
