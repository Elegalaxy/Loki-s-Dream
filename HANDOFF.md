# HANDOFF

Last Updated By: Claude (implementation session), 2026-12-22

## Current Goal

The first playable is built (plan Steps 1 to 17). What is left needs the user: a key for real calls, and the design questions below.

## Recent Changes (files touched)

- Step 17: authored opening passage (`src/content`, also the narrator's first history), more label variety, first screen layout for state, choices and text box, messages that move nothing, first-turn hint.
- Bible no longer says the crew is already lost at the start.
- `README.md`, `doc/ARCHITECTURE.md` written. Harness targets still met (500 runs a bot, seed x).

## Active Decisions / Constraints

- Provider: Claude, bring your own key. Haiku 5.5 understands and extracts facts, Sonnet 5.6 narrates (a setting).
- Tests never call a real model; SDK only in `src/llm/anthropic.ts`. Never commit `.env` or any key.
- Worktree `../Loki-s-Dream-worktrees/first-playable` is still there; work is pushed to `origin/main`.

## Not verified

- No real API call: prose quality, rejection rate, latency, cost per turn and cache hit rate are unmeasured.
- The "claimed" ending was not reached by hand in the browser (tests and harness reach it).

## Open design questions (for the user)

- The 10-turn fallback can fire beat 1 and close the Low Door, so the teaching dive can be missed. The opening passage points at that door.
- The Toll Door (debt job) and the Wrongway Door can be skipped.
- Sneaking draws no strike, so a player who always sneaks rarely dies.

## Exact Next Step

Enter a key in Settings, play some turns, and record cost, cache hits and how often the story check fails (debug lines `[llm]`).
