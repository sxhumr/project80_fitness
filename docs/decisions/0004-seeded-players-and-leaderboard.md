# 0004: Seeded player accounts and an opt-in leaderboard

- Status: accepted
- Date: 2026-12-28

## Context

Several people now play, and they want to compare XP. The app still holds health data on the public internet.

## Decision

- **Players are seeded, with no sign-up.** `npm run users:seed` creates `player` accounts from a git-ignored file. They use the game exactly as the owner does. Existing accounts are never changed by a seed.
- **Appearing is a choice.** `show_on_leaderboard` is off by default and only the person can turn it on, after accepting the current policy. Declining the policy turns it off.
- **A separate display name.** It is unique ignoring case and can't be the person's own username or contain "@". It is not part of backups, so a restore can't publish anyone.
- **Three fields only.** The API sends name, status and XP, checked by a strict schema.
- **Polling, not push.** The open leaderboard asks every 5 seconds while the tab is visible. The backend keeps no memory between requests.

## Consequences

- Every poll recalculates the XP of every visible player. That is fine for a small group; a large one would need a cached total.
- XP comes from what people log, so it can be inflated.
