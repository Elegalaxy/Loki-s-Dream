# HANDOFF

Last Updated By: Claude (implementation session), 2026-12-29

## Current Goal

Plan `doc/plans/2026-12-29-hush-at-wellpoint.md` is done. The live site offers four worlds: The Ebb Doors, The Embered Spire, Threadcaller Station and The Hush at Wellpoint. The user is playtesting.

## Recent Changes (files touched)

- Fourth world, The Hush at Wellpoint, released (`src/content/worlds/hushAtWellpoint`, design 12.4). Its clock is Hush. The plan file spoils the story.
- Start screen: up to 30rem wide, the Saved game panel sticks to the foot of the screen (`src/ui/styles.css`).
- `check.ts` also treats "you are drowned" as a death.
- Earlier: Threadcaller Station, playtest report with "Copy report" in Settings, edit pass on The Embered Spire.

## Active Decisions / Constraints

- Beats 1, 3 and 5 have no turn fallback. The last beat keeps one: its endings are only at the end of its dive. Threadcaller Station is the exception: all six of its beats wait.
- A locked way is shown only with an authored reason and once the player has heard of it. The other ways open in the turn that first names them.
- Turn target 60-120 for careful and talkative players.
- State field names (`dive`, `tide`, zone `city`) are shared by all worlds; only the shown words differ.
- Never regenerate `tests/fixtures`: they stand for saves already in players' browsers.
- Provider: Claude, bring your own key. Haiku 5.5 understands and extracts facts, Sonnet 5.6 narrates (a setting).
- Tests never call a real model; SDK only in `src/llm/anthropic.ts`. Never commit `.env` or any key.
- Every push to `main` deploys to GitHub Pages.

## Not verified

- No real API call: prose quality, rejection rate, latency, cost per turn and cache hit rate are unmeasured, for all four worlds.
- The Spire, the Station and Wellpoint have been played by bots only, not by a person.
- A few random-bot runs in 500 (seed x) pass 300 turns in the Spire or the Station; they end by turn 330.

## Exact Next Step

Take the user's playtest notes and copied report (Settings).
