# HANDOFF

Last Updated By: Claude (docs setup session), 2026-12-22

## Current Goal

Rebuild Loki's Dream as a game: a deterministic TypeScript engine owns state and rules; a hosted LLM only maps free text to actions and narrates results. Docs are set up; no code yet.

## Recent Changes (files touched)

- `main` cleared on 2026-12-22 (`c5445b9`); Flutter version archived on branch `archive/flutter-v1` and tag `flutter-v1-final`.
- `CLAUDE.md`: placeholders filled (architecture with an `src/llm` layer, project rules).
- `doc/GAME_DESIGN.md`: first design doc from the brief; user decisions `[CONFIRMED]`, brief open questions `[OPEN]`.
- Portfolio: `../docs/ideas/lokis-dream.md` set to `active`; `../docs/ideas/README.md` row and changelog updated.

## Active Decisions / Constraints

- Decided by the user: hybrid story arc, unmappable free text becomes an "improvise" check (no LLM judge), light RPG layer, one preset world first, resurrection penalty applied by code, bring-your-own key, local saves, no Firebase/auth.
- Never commit `.env` or any API key (the first version leaked one; the user has revoked it).
- Numbers are not set; anything proposed is `[PROVISIONAL]`.
- Preset worlds must be original (no existing work's world, characters or names).
- Same repo as v1; read carry-over code with `git show flutter-v1-final:<path>`, never check out the tag here.

## Exact Next Step

User decides the open questions in `doc/GAME_DESIGN.md` section 14 (models for understand/narrate, first world and its key beats, action list, improvise scoring, narration check). Then the planner (Opus) writes `doc/plans/<date>-first-playable.md` for approval. Do not write code before the plan is approved.
