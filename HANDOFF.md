# HANDOFF

Last Updated By: Claude (planning session), 2026-12-22

## Current Goal

Rebuild Loki's Dream as a game: a deterministic TypeScript engine owns state and rules; Claude only maps free text to actions and narrates results. Design decisions are settled and the first-playable plan is written. No code yet.

## Recent Changes (files touched)

- `doc/GAME_DESIGN.md`: the seven open decisions are now `[CONFIRMED]`; the remaining rules and all numbers are `[PROVISIONAL]`.
- `doc/plans/2026-12-22-first-playable.md`: new, 17 steps, all `todo`.
- `CLAUDE.md`: `src/llm` and harness rules clarified (SDK only in `src/llm/anthropic.ts`, template narration, no JSON repair).
- Portfolio (outside this repo): `../docs/ideas/lokis-dream.md` and `../docs/ideas/README.md`.

## Active Decisions / Constraints

- Provider: Claude, bring your own key. Haiku 5.5 understands and extracts facts, Sonnet 5.6 narrates (a setting). Estimated 1.2 cents a turn, not measured.
- First world: The Ebb Doors (original). Six beats, three endings, a tide clock on every dive.
- 11 actions, 9 archetypes, authored choice labels. Improvise is one difficulty step harder, with a complication on failure.
- Narration check: keywords, then a cheap model lists facts and code compares. One retry, then template text.
- The game must be fully playable without a key (Step 12) before any model call is written.
- Never commit `.env` or any API key. Tests never call a real model.
- Read v1 code with `git show flutter-v1-final:<path>`; never check out the tag here.

## Exact Next Step

The user approved the plan on 2026-12-22, including defaults D1 to D6. Implement Step 1 (scaffold and architecture test) in a fresh worktree, then continue in order. The session "Loki's Dream implement" owns the implementation.
