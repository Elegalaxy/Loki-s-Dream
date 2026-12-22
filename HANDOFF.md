# HANDOFF

Last Updated By: Claude (implementation session), 2026-12-22

## Current Goal

Finish the first playable: add Claude (understand, narrate, check) on top of the keyless game.

## Recent Changes (files touched)

- Steps 1 to 12 of `doc/plans/2026-12-22-first-playable.md` are done and pushed. The game is playable to an ending in the browser with no key.
- `src/{sim,content,llm,persist,harness,ui}` built; `src/llm` has template narration and the keyword matcher only.
- Balance pass 1 changed enemy damage and toughness (plan 2.5, design doc).

## Active Decisions / Constraints

- Provider: Claude, bring your own key. Haiku 5.5 understands and extracts facts, Sonnet 5.6 narrates (a setting).
- No model calls before Step 13; tests never call a real model; SDK only in `src/llm/anthropic.ts`.
- Never commit `.env` or any API key.
- Work in the worktree `../Loki-s-Dream-worktrees/first-playable`; one commit per step, push to `origin/main`.

## Open design questions (for the user, none block Steps 13 to 17)

- The 10-turn fallback can fire beat 1 and close the Low Door, so the teaching dive can be missed.
- The Toll Door (debt job) and the Wrongway Door can be skipped.
- Sneaking draws no strike, so a player who always sneaks rarely dies.

## Exact Next Step

Step 13: LLM interface, fake client and understand. Then 14 to 17.
