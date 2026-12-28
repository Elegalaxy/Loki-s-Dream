# HANDOFF

Last Updated By: Claude (implementation session), 2026-12-28

## Current Goal

Plan `doc/plans/2026-12-28-rule-fixes-and-embered-spire.md`. Part A (rule fixes) is done and deployed. Part B (The Embered Spire) is next.

## Recent Changes (files touched)

- A0: old-save fixtures (`tests/oldSaves.test.ts`, `tests/fixtures/`), world-neutral bots.
- A1: the Toll Door job is a required choice that opens the Wrongway Door; beat 3 waits for its dive (`src/content/worlds/ebbDoors`).
- A2: a failed sneak past enemies is struck (`src/sim`); toughness of three enemies lowered; `sneaker` bot.
- A3: 500 runs a bot, seed x. Careful 99.6 turns / 0.42 deaths, talker 110.7 / 0.43, sneaker 68.2 / 1.04. New hashes are in the plan.

## Active Decisions / Constraints

- Beats 1 and 3 have no turn fallback. Beat 5 still has one, so the Lantern Door and the Ness decision can be skipped (left on purpose).
- Turn target 60-120 for careful and talkative players (2026-12-28).
- Never regenerate `tests/fixtures`: they stand for saves already in players' browsers.
- Provider: Claude, bring your own key. Haiku 5.5 understands and extracts facts, Sonnet 5.6 narrates (a setting).
- Tests never call a real model; SDK only in `src/llm/anthropic.ts`. Never commit `.env` or any key.
- Every push to `main` deploys to GitHub Pages.

## Not verified

- No real API call: prose quality, rejection rate, latency, cost per turn and cache hit rate are unmeasured.
- Part A was checked by tests and the harness, not by hand in the browser.
- One random-bot run in 500 (seed x-164) passes 300 turns; it ends at 330.

## Exact Next Step

Start step B1 (per-world words and world lists) in a fresh worktree from `origin/main`. It must keep the new hashes.
