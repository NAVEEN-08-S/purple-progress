# Purple Progress (core build)

## Setup
1. Create a Supabase project. Run `supabase/migrations/001_core.sql` in the SQL editor (on an empty project only).
2. Copy `.env.example` to `.env` and add the project URL and anon key.
3. `npm install`, then `npm run dev`.
4. Register, confirm your email, then make yourself admin in the SQL editor:
   `update profiles set role='admin', status='approved' where email='you@example.com';`
5. For Vercel, set the same two variables, and add the site URL under Supabase Auth URL settings.

## Status (not installed, built or tested)
Written: registration, sign-in, password reset, approve/reject, row-level security, themes,
24-hour planner with subtasks, completion sync, drag to reschedule, overdue list.

Partial: compulsory locking (blocks dragging in the UI only); editing and resizing tasks are missing.

Not built: Version 12 design, overview, PTU, Life Arc, deadline panel, focus timer, notepad,
documents, community, analytics, notifications, automated tests, lockfile (so use `npm install`, not `npm ci`).
