# Trenches v0.1 Technical Specification

*For: Claude Code build · Status: Ready to build · Scope: Core tracking loop only*

## 1. Purpose of this document

This is the build spec for Trenches v0.1 — the smallest useful version of the product. It is written to be handed directly to Claude Code so it can scaffold and build the application. Everything here is deliberately narrow: one parent, one baby, three trackers, a daily summary. No AI assistant, no family sharing, no payments yet.

## 2. Tech stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **Backend/DB:** Supabase (PostgreSQL, Supabase Auth, Row-Level Security)
- **Hosting:** Vercel
- **Type:** Mobile-first responsive web app (PWA), installable to a phone home screen

## 3. User roles (v0.1)

Just one role: a single registered parent, with one baby profile. No caregivers, no sharing, no permissions system yet.

## 4. Data model

### `users`

Handled by Supabase Auth natively (id, email, created\_at). No custom table needed yet.

### `profiles`

| Field | Type | Notes |
| --- | --- | --- |
| id | uuid | matches auth.users.id |
| display\_name | text | optional |
| timezone | text | default from browser |
| units | text | 'metric' or 'imperial' |
| created\_at | timestamptz |  |

### `babies`

| Field | Type | Notes |
| --- | --- | --- |
| id | uuid | primary key |
| user\_id | uuid | owner, foreign key to auth.users |
| name | text |  |
| date\_of\_birth | date |  |
| feeding\_method | text | 'breast', 'formula', 'mixed', nullable |
| created\_at | timestamptz |  |

### `activities`

One shared table for feeding, sleep and nappy events, distinguished by `type`. Simpler to build and query than three separate tables at this stage.

| Field | Type | Notes |
| --- | --- | --- |
| id | uuid | primary key |
| baby\_id | uuid | foreign key to babies |
| type | text | 'feed', 'sleep', 'nappy' |
| started\_at | timestamptz |  |
| ended\_at | timestamptz | nullable (null while in progress) |
| details | jsonb | type-specific fields, see below |
| note | text | free-text, optional |
| created\_at | timestamptz |  |

**`details` shape by type:**

- feed: `{ method: 'breast'|'bottle'|'formula', side: 'left'|'right'|'both'|null, amount_ml: number|null }`
- sleep: `{ location: 'crib'|'arms'|'stroller'|'other'|null }`
- nappy: `{ contents: 'wet'|'dirty'|'both' }`

Using `jsonb` for type-specific fields avoids a wide table full of mostly-null columns and keeps the schema stable as we add detail later.

### Row-Level Security

Every table scoped so a user can only read/write their own `babies` and the `activities` belonging to babies they own. This is a hard requirement, not a nice-to-have — set up RLS policies before writing any app code.

## 5. Screens (v0.1)

### 5.1 Auth

- Sign up (email + password via Supabase Auth)
- Log in
- Forgot password

### 5.2 Onboarding (first run only)

- Add baby: name, date of birth, feeding method
- Nothing else — no preferences, no notification setup yet

### 5.3 Home / Today

- Baby's current age (e.g. "3 weeks, 2 days")
- Today's counts: feeds, naps, nappies
- Timeline of today's logged activities, most recent first
- Three large, thumb-reachable buttons: "Log Feed", "Log Sleep", "Log Nappy"

### 5.4 Quick log flow

- Tapping a log button opens a lightweight form (bottom sheet, not a new page)
- Defaults to "now" for the time, editable
- Type-specific fields per the `details` shape above
- One tap to save, returns to Today view instantly (optimistic UI)

### 5.5 History

- Scrollable list of past activities, grouped by day
- Basic filter by type (feed/sleep/nappy/all)
- Tap any entry to edit or delete it

### 5.6 Daily Summary

- Shown at the bottom of the Today view or as a separate tab
- Plain-language, arithmetic-only (no AI, no prediction): e.g. "5 feeds today, averaging every 2h 40m" / "3 naps totalling 4h 10m"
- Must never claim a fixed schedule — just a recap of what happened

### 5.7 Settings

- Edit baby profile
- Edit own profile (units, timezone)
- Log out
- Export my data (plain JSON or CSV download — satisfies the PRD's data portability requirement even at this stage)
- Delete account and data

## 6. Explicitly out of scope for v0.1

Do not build any of the following yet — they are planned for later phases:

- Parent wellbeing tracking
- Together Time
- Multiple caregivers / shared family access
- AI assistant
- Routine prediction engine
- Push notifications and reminders
- Subscriptions/payments
- Multi-child support

If Claude Code or any contributor is tempted to add one of these "while they're in there," don't — keeping v0.1 small is what lets us test the core loop with real parents quickly.

## 7. Build order

1. Project scaffold: Next.js + TypeScript + Tailwind, Supabase client setup
2. Supabase schema + RLS policies (section 4)
3. Auth flow (sign up, log in, forgot password)
4. Onboarding: add baby
5. Today view with the three quick-log buttons (static/dummy data first, then wire to DB)
6. Quick log flow for all three activity types
7. History view with edit/delete
8. Daily summary (arithmetic only)
9. Settings: profile edit, data export, account deletion
10. Mobile PWA polish: manifest, icons, installability, responsive pass

## 8. Acceptance criteria for v0.1

- A new user can sign up, add a baby, and log a feed, sleep and nappy entry within their first two minutes in the app, unaided.
- All activity records are correctly timestamped and persist across sessions.
- A user cannot see or access another user's baby or activity data (verified via RLS testing, not just UI hiding).
- The daily summary numbers are verifiably correct against the raw logged data.
- A user can export and delete their own data.
- The app is usable one-handed on a phone screen, works in a mobile browser, and can be added to a home screen as a PWA.

## 9. What happens after v0.1

Once this is built and in front of 5+ real parents for honest feedback, the next build phases (in rough order) pick back up the full PRD: shared family access and caregiver permissions, parent wellbeing tracking, notifications/reminders, the routine prediction engine, the AI assistant, Together Time, and subscriptions. Each of those will get its own scoped spec like this one when we get there — we are not abandoning the original product vision, just sequencing it so we learn from real usage before investing in the expensive, hard-to-build-well pieces.
