# HANDOFF

Last Updated By: Claude (implementation session), 2026-12-28

## Current Goal

Plan `doc/plans/2026-12-28-rule-fixes-and-embered-spire.md` and its three follow-ups (section 6) are done, and so is `doc/plans/2026-12-28-threadcaller-station.md`. The live site offers The Ebb Doors, The Embered Spire and Threadcaller Station. The user is playtesting.

## Recent Changes (files touched)

- Third world, Threadcaller Station, released (`src/content/worlds/threadcallerStation`, design 12.3); the picker stays short with three saves.
- Playtest report with "Copy report" in Settings (`src/ui/playtestReport.ts`, `src/persist/playtest.ts`, stored as `lokis-dream.playtest.v1`).
- Edit pass on the writing of The Embered Spire (`src/content/worlds/emberedSpire`); no rule or number changed.
- Template narration gives no "the" to an item named after a person; `*.snap` files stay LF (`.gitattributes`).
- Earlier: beat 5 waits, locked ways show a reason, saved choice numbers refresh on Continue.

## Active Decisions / Constraints

- Beats 1, 3 and 5 have no turn fallback. The last beat keeps one: its endings are only at the end of its dive.
- A locked way is shown only with an authored reason and once the player has heard of it. The other ways open in the turn that first names them.
- Turn target 60-120 for careful and talkative players.
- State field names (`dive`, `tide`, zone `city`) are shared by all worlds; only the shown words differ.
- Never regenerate `tests/fixtures`: they stand for saves already in players' browsers.
- Provider: Claude, bring your own key. Haiku 5.5 understands and extracts facts, Sonnet 5.6 narrates (a setting).
- Tests never call a real model; SDK only in `src/llm/anthropic.ts`. Never commit `.env` or any key.
- Every push to `main` deploys to GitHub Pages.

## Not verified

- No real API call: prose quality, rejection rate, latency, cost per turn and cache hit rate are unmeasured, for all three worlds.
- The Spire and the Station have been played by bots only, not by a person.
- A long place name is cut with "..." in the play header at 375px (seen: The Long Sleep Pod, The Listening Post).
- A few random-bot runs in 500 (seed x) pass 300 turns; they end by turn 330.

## Exact Next Step

Take the user's playtest notes and copied report (Settings). Hold a fourth world until these have been played.
