# Prime Square Chess Academy — Student & Parent Portal

## Overview
A standalone student & parent portal deployed at `portal.primesquarechess.com` that matches the exact design system of the main academy website (`../primesquarechess-web`).

## Tech Stack
- **Framework:** Next.js (App Router), TypeScript, Tailwind CSS
- **Backend / DB / Auth / Storage:** Supabase (PostgreSQL + Auth + Storage)
- **Charts:** Recharts
- **Icons:** Lucide React
- **Hosting:** Vercel (`portal.primesquarechess.com`)

## Design System Rules
- Inspect `../primesquarechess-web` as a **read-only** reference.
- Match its exact colors, fonts, border radii, button styles, and logo assets.
- **Never** modify any files in `../primesquarechess-web`.

## Authentication & Security
- Two roles: `admin` (academy owner) and `student` (shared with parents).
- Parents log in using **Student ID** (e.g., `PSCA-101`) + **Password**.
- Map Student ID internally in Supabase Auth to `{student_code_lowercase}@students.primesquarechess.com`.
- Enforce **Supabase Row-Level Security (RLS)**:
  - `admin` has full CRUD access across all tables and storage.
  - `student` can ONLY `SELECT` their own profile, Lichess snapshot, coach notes, homework, and attendance.
  - Only `admin` can trigger forced Lichess syncs or edit any data.

## Database Schema (Supabase Postgres)
1. **`students`**
   - `id` (uuid, PK)
   - `auth_user_id` (uuid, FK -> auth.users)
   - `student_code` (text, unique, e.g., `PSCA-101`)
   - `full_name` (text), `age` (int), `date_joined` (date)
   - `level` (text: `Beginner` | `Intermediate` | `Advanced`)
   - `photo_url` (text, nullable)
   - `parent_name` (text), `address` (text), `city` (text), `state` (text), `country` (text)
   - `lichess_username` (text, nullable), `fide_id` (text, nullable)
   - `coach_note` (text, nullable), `homework` (text, nullable)
   - `created_at` (timestamptz)

2. **`lichess_snapshots`** (Cached API Data)
   - `student_id` (uuid, PK, FK -> students.id)
   - `ratings_json` (jsonb — current rapid, blitz, bullet, puzzle ratings)
   - `rating_history_json` (jsonb — daily rating history for 1M / 3M / 6M charts)
   - `games_last_30_days` (int)
   - `wins` (int), `losses` (int), `draws` (int)
   - `active_days_last_30` (int — consistency score out of 30)
   - `last_synced_at` (timestamptz)

3. **`attendance`**
   - `id` (uuid, PK)
   - `student_id` (uuid, FK -> students.id)
   - `class_date` (date)
   - `status` (text: `present` | `absent` | `no_class`)
   - Unique constraint on `(student_id, class_date)`

## Lichess API & Smart Sync Rules
- Endpoints:
  - `GET https://lichess.org/api/user/{username}/rating-history`
  - `GET https://lichess.org/api/games/user/{username}?since={30_days_ago_ms}&perfType=rapid,blitz,classical` (`Accept: application/x-ndjson`)
- **NO manual sync button on the student/parent dashboard.**
- **Smart Auto-Sync (15-min cooldown):** On `/dashboard` load, server checks `last_synced_at`. If `< 15 mins` old, return cached Supabase data immediately (even on repeated page reloads). If `>= 15 mins` old, fetch fresh data once from Lichess, update `lichess_snapshots`, and return.
- **Admin Sync (`/admin` only):** Single-student forced sync button + sequential "Sync All" button (1 request at a time, 1-second delay between students; pause 60s on HTTP `429`).

## Key Pages
- `/login`: Clean Student ID + Password login screen (and Admin login).
- `/dashboard` (Student/Parent):
  - Profile card (photo, name, Student ID, age, join date, level, parent name, address, city/state/country, clickable Lichess ID & FIDE ID).
  - Lichess Progress Snapshot (current ratings, games last 30 days, win/loss/draw bar, active days / 30 consistency score, *"Last updated X mins ago"*).
  - Interactive Rating Graph (Recharts line chart with **1M / 3M / 6M** toggles and **Rapid / Blitz / Puzzles** selector + net rating delta).
  - Coach's Monthly Note & Homework card.
  - Monthly Attendance summary (% + green/red dot history).
- `/admin` (Admin Only):
  - Student directory table with search/filter by level or FIDE status.
  - Add/Edit student form (photo upload to Supabase Storage, all details, Coach Note, Homework).
  - One-click Student ID + Password generator with **"Copy for WhatsApp"** button + Password Reset.
  - Forced Lichess Sync (per student or sequential Sync All).
- `/admin/attendance` (Admin Only):
  - Fast batch roll-call view: select date/level, **"Mark All Present"** button, toggle individual absences, save.