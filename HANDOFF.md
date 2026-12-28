# HANDOFF

Last Updated By: Claude (implementation session), 2026-12-28

## Current Goal

Plan `doc/plans/2026-12-28-rule-fixes-and-embered-spire.md` is done. The live site offers The Ebb Doors and The Embered Spire. The user is playtesting.

## Recent Changes (files touched)

- A0-A3: the two dive skips closed, a failed sneak past enemies is struck, rebalanced (`src/sim`, `src/content`).
- B1-B5: per-world words, a save per world with a world picker, The Embered Spire, harness `--world`.
- B6: the Spire moved to `worlds` (`src/content/index.ts`); per-world background word for fact extraction; docs.

## Active Decisions / Constraints

- Beats 1 and 3 have no turn fallback. Beat 5 still has one, so the Lantern Door and the Ness decision can be skipped (left on purpose).
- Turn target 60-120 for careful and talkative players.
- State field names (`dive`, `tide`, zone `city`) are shared by all worlds; only the shown words differ.
- Never regenerate `tests/fixtures`: they stand for saves already in players' browsers.
- Provider: Claude, bring your own key. Haiku 5.5 understands and extracts facts, Sonnet 5.6 narrates (a setting).
- Tests never call a real model; SDK only in `src/llm/anthropic.ts`. Never commit `.env` or any key.
- Every push to `main` deploys to GitHub Pages.

## Not verified

- No real API call: prose quality, rejection rate, latency, cost per turn and cache hit rate are unmeasured, for both worlds.
- The Spire has been played by bots only, not by a person.
- A few random-bot runs in 500 (seed x) pass 300 turns; they end by turn 330.

## Exact Next Step

Take the user's playtest notes. Otherwise the plan's section 6 lists optional follow-ups.
