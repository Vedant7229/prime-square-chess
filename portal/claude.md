# Prime Square Chess Portal (`portal.primesquarechess.com`)

## Stack
Next.js (App Router), TypeScript, Tailwind CSS, Supabase (Postgres/Auth/Storage), Recharts, Lucide React. Host: Vercel.

## Token & Response Rules
- Be concise; output diffs/code only when editing, no recap prose.
- Read only files needed for the active task; skip `node_modules`, `.next`, `package-lock.json`.
- Read `../primesquarechess-web` **read-only** only once to extract colors, fonts, Tailwind config, and logo into `public/`. Never modify it.

## Auth & RLS
- Roles: `admin` (owner), `student` (parent login).
- Parent login: Student ID (e.g. `PSCA-101`) + password -> mapped to `{student_code_lowercase}@students.primesquarechess.com` in Supabase Auth.
- RLS: `admin` full CRUD; `student` `SELECT` own row/snapshot/attendance only; admin-only forced Lichess sync.

## DB Schema (Supabase Postgres)
- `students`: `id` (uuid PK), `auth_user_id` (uuid FK), `student_code` (text unique), `full_name`, `age` (int), `date_joined` (date), `level` (`Beginner`|`Intermediate`|`Advanced`), `photo_url`, `parent_name`, `address`, `city`, `state`, `country`, `lichess_username`, `fide_id`, `coach_note`, `homework`, `created_at`
- `lichess_snapshots`: `student_id` (uuid PK FK), `ratings_json` (jsonb), `rating_history_json` (jsonb), `games_last_30_days` (int), `wins`/`losses`/`draws` (int), `active_days_last_30` (int), `last_synced_at` (timestamptz)
- `attendance`: `id` (uuid PK), `student_id` (uuid FK), `class_date` (date), `status` (`present`|`absent`|`no_class`), unique(`student_id`,`class_date`)

## Lichess Sync
- Endpoints: `/api/user/{u}/rating-history` and `/api/games/user/{u}?since={30d_ms}&perfType=rapid,blitz,classical` (`Accept: application/x-ndjson`).
- **Student/Parent (`/dashboard`):** NO sync button. Server checks `last_synced_at`: `<15m` -> serve cache; `>=15m` -> fetch once, update DB, serve.
- **Admin (`/admin`):** Per-student forced sync + sequential Sync All (1 req/sec; on HTTP `429` pause 60s).

## Routes
- `/login`: Student ID + Password (and Admin) login.
- `/dashboard`: Profile card (photo, ID, age, join date, level, parent, address, clickable Lichess & FIDE links), Lichess stats (ratings, 30d games, W/L/D bar, active days/30, "Updated Xm ago"), Recharts graph (`1M`/`3M`/`6M` + `Rapid`/`Blitz`/`Puzzles` + delta), coach note, homework, monthly attendance (% + dots).
- `/admin`: Student table (search/filter), Add/Edit form (photo upload, note, homework), Student ID + password generator ("Copy for WhatsApp") + reset, forced sync.
- `/admin/attendance`: Batch roll-call by date/level, "Mark All Present", toggle absences, save.