# 0005: Accountability partners review missed workouts

- Status: accepted
- Date: 2026-12-28

## Context

The pot charged R100 by a fixed rule. Players want someone who knows them to decide instead, without exposing their health data.

## Decision

- **One-way and invited.** You choose who reviews you, from the leaderboard, and they accept. A partial unique index allows one open invitation or partner per person.
- **The partner sees four things:** the workout, its date, the reason and the note, checked by a strict response schema. The check-in names the partner first, and is refused if the partner changed in between.
- **The decision replaces the automatic pot rule.** Approve is R0 and "Not this time" is R100, with one second look. Without a partner, the old rules apply.
- **The weekly bonus waits for the review.** XP is never paid and then taken back. An unanswered review closes at R0 after 3 days and still counts as excused for illness or genuine circumstances.
- **The training level never waits.** It uses only the reason given.
- **Settled means settled.** A check-in can't be undone once the partner has answered, and restoring a backup does not remove a decision.

## Consequences

- An open app asks for notifications every 5 seconds on the leaderboard, notifications and partner screens, and every 30 seconds elsewhere.
- A partner can learn that someone was ill or injured. The policy and the check-in both say so before anything is shared.
