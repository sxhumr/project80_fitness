# Architecture

## Layout

```
shared/     Pure TypeScript: the game rules from the build brief, plus API types. Compiled to dist/.
  src/plan.ts       Campaign dates, schedule (29 sessions), runs, exercises       (brief section 5, as written)
  src/engine.ts     XP, ranks, records, week completion, check-in result, pot     (brief section 5, as written)
  src/weeks.ts      Week names and ranges, training levels, volume, run segments
  src/sessions.ts   Labels, records derived from logs, "add weight" advice, check-in adjustments
  src/bosses.ts     The six bosses and how an attempt is judged
  src/badges.ts     The seven badges, with earned dates or progress
  src/weight.ts     Weekly averages, forecast, "losing too fast" warning
  src/checkin.ts    Miss reasons, when the check-in opens, unfinished sessions
  src/clock.ts      Dates in the player's time zone
  src/api.ts        Request and response types shared with the frontend

backend/    Express 5 API
  src/routes/       HTTP only: parse params and bodies with Zod, call a service, send JSON
  src/services/     Use cases (game.ts, auth.ts) and pure read models (views.ts)
  src/repositories/ Drizzle queries scoped to one account, except leaderboard.ts and partners.ts
  src/db/           Schema, client, migration runner; SQL migrations in drizzle/
  src/http/         Errors, auth and demo guards, request schemas
  src/app.ts        createApp(): the Express app without listen()
  src/server.ts     Local entry: listen()
  src/vercel.ts     Vercel entry, re-exported by api/index.js
  test/             Supertest against a fresh database per file, with a fixed clock

frontend/   React 19, Vite, Tailwind 4, React Router, TanStack Query
  src/api/          fetch wrapper and one hook per endpoint
  src/screens/      One file per route
  src/components/   UI kit, tab bar, week strip, weight chart, session frame
  src/lib/          Run timer (pure, tested), formatting, wake lock
  src/art/          The hills and shield illustrations from the design
```

## Request flow

```
phone ──► frontend (Vite dev server or Vercel static)
            │  /api/*  (Vite proxy locally, Vercel rewrite in production: same origin, so the cookie stays first-party)
            ▼
          backend  helmet → json → requireJson → /auth → requireAuth → blockDemoWrites → routes
                                                                                         │
                                                       service: load account rows ──► shared rules ──► response
                                                                 write in one batch
```

## Dates and time zones

All dates are `YYYY-MM-DD` strings. The server runs in UTC, so "today" comes from the time zone saved in the player's settings (`localNow` in `shared/src/clock.ts`), never from the server clock's own date. The demo account has a fixed date instead.

## What the server checks on a write

- The session exists, and the date is in that session's week and not in the future.
- Strength sets only name exercises of that session; plank "reps" are seconds and carry no weight.
- A check-in is open (evening of the week's last day), not already submitted, and has a reason for every unfinished session and nothing else.
- A boss attempt is in its week, matches the boss's type, and is judged against results from before it.
- A restore is a valid version 1 backup; it replaces the account's rows in one atomic batch.

## Leaderboard

`GET /api/leaderboard` is the only read across accounts. `repositories/leaderboard.ts` selects players who opted in and only the columns the XP rules need. The service builds rows of name, status and XP, and a strict schema refuses anything else before it is sent. A demo session never reaches that repository: it gets fixed fictional rows plus the demo player.

Other people's changes arrive by polling, because Vercel can run several copies of the backend that share no memory.

## Loading

The API is in Frankfurt, so each request from South Africa costs about 0.3 seconds and the app avoids waiting for them in turn: opening Today asks for the session and Today's data together. Fonts are served with the app. Files under `/assets` have a content hash in their name, so browsers keep them for a year; a missing one is a 404, never the app's HTML. Reads give up after 10 seconds and saves after 30, with a button or message to try again.

## Accountability partners

A partnership is one-way: a row in `partner_links` lets the partner review the requester's missed workouts. `repositories/partners.ts` states who may make each change inside the statement that makes it, so repeated or late taps change nothing.

`excuseStatus` in shared works out where a review stands from its decision, its deadline and whether the partnership is active. The pot, the weekly bonus, badges and the leaderboard all read that one status, so an unanswered review closes itself with no background job. Notifications are rows in the database, fetched by polling.

Decisions and their reasons are in [`decisions/`](decisions/).
