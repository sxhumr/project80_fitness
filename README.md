# Project 80

[![CI](https://github.com/sxhumr/project80_fitness/actions/workflows/ci.yml/badge.svg)](https://github.com/sxhumr/project80_fitness/actions/workflows/ci.yml)

A gamified 40-day fitness campaign for your phone. Each week has five sessions to log, a boss to beat and a check-in that decides next week's training level, and every session earns XP toward a rank. It rewards showing up, never the scale.

![Today screen of the demo: day 21 of 40, Athlete rank with 490 XP, today's run and the week strip](docs/media/today.png)

| Campaign map                                                               | Progress                                                                        | Run timer                                                      |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| ![Six weeks with sessions done, missed and ahead](docs/media/campaign.png) | ![Weekly average weight with a forecast and goal line](docs/media/progress.png) | ![Interval timer on the warm-up](docs/media/run.png)           |
| **Boss battle**                                                            | **Weekly check-in**                                                             | **Badges**                                                     |
| ![The week 3 boss: beat your plank record](docs/media/boss.png)            | ![Week 2 check-in result: level up](docs/media/check-in.png)                    | ![Seven badges with dates and progress](docs/media/badges.png) |

The screenshots come from the read-only demo, a fictional player frozen on day 21.

## Features

- **A real campaign.** The standard plan runs from 23 December 2026 to 31 January 2027: six weeks, 29 scheduled sessions (strength, cardio, home circuit, adventure day) and a baseline on day 1.
- **A yoga and walking plan.** A gentler 40 days for anyone who wants no running or strength work: flow, balance and restorative yoga, plus easy and long walks. It starts on any date, has its own bosses and week names, skips the fitness baseline, and offers the same 29 sessions and 965 XP, so the leaderboard stays fair.
- **Log it when it happened.** Every session can be logged on any day of its own week, past days included, and undone. Logging it again replaces it, so it never pays twice.
- **XP and ranks from the logs.** The server works out XP every time from what was logged, so an edit, an undo or a restore can't corrupt it. A perfect season is exactly 965 XP on either plan, and tests prove it.
- **Training that adapts.** A weekly check-in asks what stopped each unfinished session, then moves you up a level, repeats the level, or pauses for illness. Being too sore drops next week to two sets.
- **Workouts in the app.**
  - **Run timer:** interval timer worked out from the clock, so it survives a locked phone or a reload, and it keeps the screen awake.
  - **Strength log:** sets and reps per exercise, with a nudge to add weight once every set reaches 12 reps.
  - **Home circuit and yoga:** checklist by round, with breaths or hold times for each pose.
  - **Walks:** the same timer, with an easy start and finish.
  - **Adventure day:** activity, minutes, distance and a note.
- **The game layer.** Six bosses, seven badges, personal records, a rank-up screen and the "pot" for skipped sessions. Every boss screen says "Stop if anything hurts."
- **Progress you can trust.** Weekly average weight, a forecast clearly labelled as an estimate, a warning (never a reward) if weight drops too fast, waist, records and XP by week.
- **Apple Health import.** Bring in workouts, weight, waist, steps and sleep. The export is read on your phone, and nothing is saved until you have checked a preview.
- **Your data stays yours.** Private accounts created by whoever runs the app, a JSON backup and restore, and no personal numbers in the code: target weight and time zone are settings.
- **A leaderboard you opt in to.** Name, status and XP of the players who chose to appear, refreshed every 5 seconds while it is open. Off by default.
- **Accountability partners.** Invite someone from the leaderboard to review the reasons for your missed workouts. They see only the workout, date, reason and note.
- **A demo for visitors.** A separate account with fictional data. The server refuses all of its writes.

## Try it

Open **[project80-nine.vercel.app](https://project80-nine.vercel.app)** and press **Try the demo** on the sign-in screen. The demo is read-only: you can look at everything, and the server refuses every change.

## Status

| Area                                                                                                                                  | State                |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Milestone 1: baseline, today screen, logging (past dates and undo), strength log, weight, backup and restore                          | Done                 |
| Milestone 2: run timer, home circuit, adventure form, XP and rank-up screens, campaign map, badges, bosses, check-in, progress charts | Done                 |
| Login, read-only demo, Vercel and Turso setup                                                                                         | Done, live on Vercel |
| Seeded player accounts and the leaderboard                                                                                            | Done                 |
| Offline support and installing as an app                                                                                              | Planned              |
| Apple Health import                                                                                                                   | Done                 |
| Yoga and walking plan, with a plan and start date for each player                                                                     | Done                 |
| Accountability partners: invitations, excuse reviews and in-app notifications                                                         | Done                 |
| Partner challenges and verified sessions                                                                                              | Planned              |

## Tech stack

| Part        | Choices                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| `frontend/` | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, TanStack Query                                |
| `backend/`  | Node, Express 5, TypeScript, Zod, Drizzle ORM on libSQL (a file locally, Turso in production), Argon2id |
| `shared/`   | Pure TypeScript game rules and API types, used by both                                                  |
| Quality     | Vitest, Supertest, ESLint (`strictTypeChecked`), Prettier, GitHub Actions                               |

## How it works

```
┌─ frontend/ (React) ─────────┐  same-origin /api   ┌─ backend/ (Express) ─────────────────────┐
│ screens, run timer,         │ ──────────────────► │ routes      Zod validation, auth guards  │
│ TanStack Query hooks        │   cookie session    │ services    use cases and read models    │
│                             │ ◄────────────────── │ repositories Drizzle, scoped by account  │
└─────────────┬───────────────┘                     └──────┬────────────────────┬──────────────┘
              │ types, labels                               │ every rule          │
              ▼                                             ▼                     ▼
        ┌─ shared/ ── schedule, XP, ranks, levels, bosses, badges, weight ─┐    libSQL / Turso
        └───────────────────────────────────────────────────────────────────┘
```

- **The backend decides everything.** It loads the account's rows and runs the shared rules to produce XP, rank, badges, records and check-in results. The frontend never calculates them and never imports from `backend/`.
- **Separate layers.** Routes only parse and respond. Services hold the use cases. Repositories hold the SQL and always filter by account.
- **One origin.** The browser only calls `/api` on the site's own domain: the Vite proxy forwards it locally, and a Vercel rewrite forwards it in production. The session cookie is `HttpOnly`, `SameSite=Strict` and `Secure` in production, and no CORS is configured.
- **No server memory.** Sessions and login rate limits live in the database, so the API runs as a stateless Vercel function.

More in [`docs/architecture.md`](docs/architecture.md), with the reasons behind each choice in [`docs/decisions/`](docs/decisions/).

## Run it locally

You need Node.js 22.12 or later (24 recommended) and npm.

```bash
npm install
cp backend/.env.example backend/.env       # defaults use a local SQLite file
npm run setup                              # builds shared/ and creates the database
npm run owner:create -w @project80/backend # prompts for a username and password (12+ characters)
cp backend/users.seed.example.json backend/users.seed.json # optional: edit it, then create the players
npm run users:seed -w @project80/backend
npm run demo:seed -w @project80/backend    # optional: the read-only demo account
npm run dev                                # API on :8080, app on http://localhost:5173
```

`users.seed.json` holds real passwords, so it is git-ignored. Running the seed again adds new players and leaves existing ones alone. Players change their own password in Settings. To reset a forgotten one: `npm run users:seed -w @project80/backend -- --reset-password <username>`.

### Put a player on the yoga plan

Everyone starts on the standard plan. To put a player on the yoga and walking plan, which runs for 40 days from any date:

```bash
npm run plan:start -w @project80/backend -- <username> yoga --start YYYY-MM-DD         # shows what would change
npm run plan:start -w @project80/backend -- <username> yoga --start YYYY-MM-DD --apply # does it
```

Without `--start`, day 1 is today. Applying it clears the player's old records, after saving a copy in `backups/`; their login, settings and partner stay. Use `standard` instead of `yoga`, without a start date, to go back.

### On your phone over home Wi-Fi

```bash
npm run dev:lan
```

Vite prints a **Network** address such as `http://192.168.1.20:5173`. Open it on a phone on the same Wi-Fi. Only the web app listens on the network: it forwards `/api` to the API, which stays on your computer. If the page doesn't load, allow port 5173 through your firewall (for example `sudo ufw allow 5173/tcp`). Over plain HTTP the cookie can't be `Secure`, so keep this to your home network.

## Test it

```bash
npm run check   # format, lint, types, all tests and production builds: what CI runs
npm test        # tests only
```

- **66 tests for the rules in `shared/`.** They include the brief's own tests: 29 sessions, 965 XP for a perfect season, no double pay, records after a baseline, and check-in results. They also cover the yoga plan and reading Apple Health data.
- **116 API tests.** Signed-out requests are rejected and the demo is refused on writes. They also cover login, expiry, the database-backed rate limit, past-date logging and undo, invalid input, bosses, check-ins, imports, the leaderboard, partners, switching plans, and backup and restore.
- **47 app tests.** They cover the run timer (a locked phone, pausing, skipped intervals), reading an export file, sign-in guards, settings, the leaderboard, navigation and the shared motion components.

## Deploy to Vercel

Two Vercel projects deploy from this one repository, with a Turso database behind them: [`project80-nine.vercel.app`](https://project80-nine.vercel.app) for the app and `project80-api.vercel.app` for the API, both in Frankfurt (`fra1`, next to the database).

1. **Database.** Create a Turso database and a token: `turso db create project80`, `turso db show project80 --url`, `turso db tokens create project80`.
2. **Schema, owner and demo.** From your machine, point the backend at Turso and run the commands once:
   ```bash
   cd backend
   export DATABASE_URL=libsql://… DATABASE_AUTH_TOKEN=…
   npm run db:migrate && npm run owner:create && npm run demo:seed
   ```
3. **Backend project.**
   - Import the repository with **Root Directory** `backend`, and keep "Include files outside the root directory" on, so `shared/` is built.
   - Set `NODE_ENV=production`, `DATABASE_URL`, `DATABASE_AUTH_TOKEN` and `TRUST_PROXY=true`.
   - `backend/vercel.json` builds the app, runs it in `fra1` and sends every path to the Express function in `api/index.js`.
   - Both `vercel.json` files install from the repository root with `npm ci --include=dev`. Installing inside the project folder alone would miss the root's TypeScript, and `NODE_ENV=production` would skip the build tools.
4. **Frontend project.**
   - Import the repository again, with **Root Directory** `frontend`.
   - `frontend/vercel.json` sends `/api/*` to the backend project's URL. For your own deployment, change that URL; the session cookie then stays on the app's domain.
   - The other rewrite serves `index.html` for every route, so direct links and refreshes work.
5. **Check.** `https://<frontend>/api/health` should answer `{"ok":true}`, then sign in.

With the GitHub repository connected, every push to `main` redeploys both projects. Run `npm run db:migrate` again whenever `backend/drizzle/` gains a migration, **before** the code that needs it deploys. The app never migrates on its own. Secrets go in Vercel's environment settings only: the frontend has no `VITE_` variables, so nothing secret can reach the browser.

## Key decisions

- **Each player has their own campaign.** The plan and its start date belong to the account, and every rule takes them from there, so two people can be on different days of different plans.
- **XP is never stored.** It is calculated from the logs on every read, as the brief asked, which makes undo, restore and repeated logs safe by construction.
- **Dates are strings in the player's time zone.** The server runs in UTC, so "today" comes from the time zone saved in settings. Otherwise a session logged at 00:30 in South Africa would land on the wrong day.
- **libSQL instead of a SQLite file.** Vercel has no persistent disk, and the same driver runs a local file during development.
- **The demo is a separate account, not a flag.** Every query is scoped by account, and middleware refuses writes, so the demo can't reach a player's data even through a bug in a screen.
- **The rules sit beside the UI, not inside it.** Components render what the API returns; the run timer is a pure, tested module.

## Privacy

The app has a cookie and data policy at `/privacy`, generated from the same retention values the server enforces. Each person is asked to accept it on their first sign-in, and again whenever its version changes. Answers are stored in the `consents` table. The app's only cookie is the essential session cookie, so declining signs you out.

The repository holds no personal data: seeds, tests and screenshots use fictional numbers, and the private build brief and design references are git-ignored. There is no analytics.

## Limitations

- **No sign-up.** Players are seeded from a file, and a forgotten password is reset from the command line. A username lock after five wrong passwords can keep a player out for 15 minutes.
- **XP is self-reported.** Someone can log sessions they did not do, so the leaderboard is for friends, not prizes.
- **Online only.** No offline support or installable app yet.
- **One season.** Season 1 is built in. On the standard plan, Cardio King and Iron Will need 10 cardio and 20 strength sessions, and Season 1 has 6 and 11, so for now they only show progress. The yoga plan can earn both.
- **Plans are set from the command line.** Players can't switch plan in the app, and switching starts their 40 days again.
- **Some rules are assumptions** from the brief: sets by level, boss win conditions, one record per exercise per week, and the check-in opening at 17:00.

## Roadmap

- Offline support, installing as an app (PWA)
- Partners: verify sessions and set challenges

## Licence

Apache License 2.0; see [LICENSE](LICENSE). Copyright 2026 Sohum Ramouthar.
