# 0001: The backend is the source of truth for every game rule

- Status: accepted
- Date: 2026-12-23

## Context

The original brief kept everything in the browser with IndexedDB. The app now needs a login, a public read-only demo and a deployment, and the player must be able to log from a phone and a laptop without the two disagreeing about XP.

## Decision

- The game rules live in `shared/`, pure TypeScript with no React and no database.
- The backend loads an account's records, runs the shared rules, and returns XP, rank, badges, records and check-in results. Nothing derived is stored: XP is recalculated from the logs on every read.
- The frontend reaches data only through the REST API and never imports from `backend/`. It imports `shared/` for types and for display helpers such as labels and the run plan.

## Consequences

- Editing, undoing or restoring a log can never leave a stale XP total behind, and logging a session twice replaces the row instead of paying again.
- Every rule has one implementation with one set of tests.
- Every view costs one read of the account's rows. For one player and 29 sessions that is a few hundred rows, so it is cheap; a multi-user version would want caching or materialised totals.
