# Loki's Dream: Game Design

Status: first draft written from the portfolio brief (`../docs/ideas/lokis-dream.md`) on 2026-12-22. No code yet.

Tags: `[CONFIRMED]` = the user decided it. `[PROVISIONAL]` = Claude's proposal, to be tuned or approved. `[LATER]` = deliberately after the first playable. `[OPEN]` = needs a user decision. No number in this doc is `[CONFIRMED]` yet.

## 1. Concept

- `[CONFIRMED]` An LLM-narrated text RPG in preset worlds. You are the protagonist. Each turn you pick one of 3 to 5 choices or type your own action.
- `[CONFIRMED]` Code runs the world; the LLM tells the story. Stats, items, location, NPC attitudes, quest flags, the clock, danger and death live in the engine. The LLM never changes state.
- `[CONFIRMED]` The name is Loki's Dream.

## 2. Pillars

- `[CONFIRMED]` The engine is the truth.
- `[CONFIRMED]` Open choice, real stakes: free text is allowed, but every action resolves through the engine's checks.
- `[CONFIRMED]` Divergent choices: choices differ in approach, not wording (the archetype catalog, section 6).
- `[CONFIRMED]` A story with a spine: an authored arc of key beats, with free play between them.

## 3. Platform and stack

- `[CONFIRMED]` TypeScript web game: React, Vite, Vitest, a deterministic seeded sim, and a headless harness CLI. Same stack as Kitchen Line and Tithe Engine. Local saves. No Firebase, no auth, no backend.
- `[CONFIRMED]` Bring your own key in the first playable: entered in settings, stored locally, never in the repo. A small server proxy only if other people play (`[LATER]`).
- Layers and import rules are in `CLAUDE.md`. The LLM layer is `src/llm`, and `src/sim` never imports it.

## 4. The turn loop

1. `[CONFIRMED]` **Scene.** The engine knows where you are, who is there and what is possible. It offers 3 to 5 archetype choices plus a free-text box.
2. `[CONFIRMED]` **Understand** (free text only). One LLM call maps the input to a known action with a target and an approach. A cheaper model may do this step. Preset choices skip this step: each already carries its action.
3. `[CONFIRMED]` **Resolve.** The engine rolls against stats and the danger level and applies the result in code.
4. `[CONFIRMED]` **Narrate.** A second LLM call turns the result into prose. It may describe the result but not add to it. Narration that mentions an item, death or fact the engine did not produce is rejected and regenerated.
5. `[PROVISIONAL]` After narration the engine builds the next scene and its choices. Who writes the choice labels (the LLM from engine-supplied options, or authored templates) is `[OPEN]`, see section 14.

### 4.1 Contracts between engine and LLM

- `[PROVISIONAL]` Understand input: the free text, plus the current scene's legal actions, visible targets, and inventory (ids and names). Output: JSON `{ action, target?, item?, approach, confidence }`, validated by the engine against the scene. An invalid or low-confidence result falls back to "improvise" (section 7).
- `[PROVISIONAL]` Narrate input: the engine's structured result (what was attempted, outcome tier, damage, items gained or lost, location change, NPC reactions, death), the scene facts, a short world bible (cached in the prompt), and a short history summary. Output: prose only, under a length cap.
- `[PROVISIONAL]` Narration check: the engine lists the "facts" it produced (item names, NPC names, locations, death or survival). The checker rejects text that names a known item, NPC or location the result did not involve, or that says the player died or lived against the result. Reject, retry once with the violation named, then fall back to a plain template line. Simple keyword checks first, structured output later if they are too weak (`[OPEN]`).
- `[PROVISIONAL]` If there is no key, the call fails, or the network is down, the game stays playable with template text for narration and authored choice labels.

## 5. Stats and the light RPG layer

- `[CONFIRMED]` Light RPG: level and rank, 4 stats, a few skills, inventory, danger levels on choices. Balance is testable with a headless harness.
- `[PROVISIONAL]` Four stats (names and effects `[OPEN]`; working set): Might (force, damage), Agility (dodge, stealth, speed), Wits (investigation, planning, improvise), Presence (talk, intimidate, charm). Health is a separate value from the stats.
- `[PROVISIONAL]` Skills: a short list that adds a flat bonus to one kind of check, gained by use or by story beats. List and numbers in the plan.
- `[PROVISIONAL]` Level and rank: experience from beats and risky successes raises level; rank is a named tier tied to level bands (names fit the world). Numbers `[OPEN]` until the harness exists.
- `[OPEN]` Starting and maximum HP. The only HP number from the user is HP 50 after resurrection (section 10).

## 6. Choices, archetypes and danger

- `[CONFIRMED]` Each turn offers choices that differ in approach. Eight archetypes carried over from the first version: aggressive, cautious, strategic, creative, greedy, gambit, stealthy, diplomatic. (The first version's code also had a ninth, exploratory: investigate, search, examine. Whether to keep it is `[OPEN]`.)
  - aggressive: direct force, combat, confrontation. cautious: defend, retreat, observe, minimize risk. strategic: plan, prepare, gather information first. creative: unconventional, lateral, surprising solution. greedy: loot, exploit, self-interest. gambit: high-risk high-reward bold move. stealthy: sneak, bypass, deceive, ambush. diplomatic: talk, negotiate, persuade.
- `[CONFIRMED]` Aggressive and cautious anchor every turn in the first version. `[PROVISIONAL]` Keep that for quiet scenes; in active or forced scenes, anchors are optional and the engine picks the archetypes that fit. A world's tone may swap an anchor (horror prefers stealthy to aggressive).
- `[CONFIRMED]` Danger levels on choices. `[PROVISIONAL]` The three tiers from the first version: normal, risky, lethal, with a catastrophic sub-tier of lethal. The engine computes the tier from the real odds, so the label is honest and the same every time. The player sees the tier on the choice (a setting may hide it, `[LATER]`).
- `[CONFIRMED]` "Catastrophic survival" reward, carried over. `[PROVISIONAL]` In code: surviving a lethal action pays a modest reward (an item, a small heal, a minor buff, or nothing); surviving a catastrophic one pays a mythic reward (rare item, major boon, story-changing reveal). The engine rolls the reward from a content table; the narrator only describes it and must say the player should have died. Frequencies `[OPEN]`.
- `[PROVISIONAL]` Choice count: 3 to 5, never padded. Fewer in tense scenes.

## 7. Free text and the "improvise" check

- `[CONFIRMED]` Free text that does not map to a known action becomes an "improvise" check: harder and riskier than a normal action. No LLM judge.
- `[CONFIRMED]` If the action is impossible in the world, code decides that, and the narrator explains why.
- `[PROVISIONAL]` The engine, not the model, decides impossibility: the action needs a target, item or ability that does not exist in the scene or in the player's state, or it breaks a world rule flag (for example "no flight"). The understand step only proposes which action and target; the engine validates.
- `[OPEN]` How "improvise" is scored: which stat it uses (Wits, or the stat closest to the proposed approach), the difficulty penalty, how failure differs from normal failure, and whether it can succeed at things no preset choice allows.
- `[OPEN]` The action list (a first proposal is in section 8). A list that is too small makes free text feel restrictive, so improvise has to carry the rest.

## 8. Action list (first proposal)

- `[PROVISIONAL]` Core actions for the first playable: `attack`, `defend`, `flee`, `sneak`, `talk` (with an approach: persuade, intimidate, deceive, ask), `investigate`, `use_item`, `take`, `go` (move to a connected location), `rest`, `improvise`. Each action maps to a stat, a base difficulty and the effects it can have. The final list, and which are in the first playable, is `[OPEN]`.

## 9. Resolution

- `[CONFIRMED]` The engine rolls against stats and the danger level and applies the result in code, using the seeded named RNG streams.
- `[PROVISIONAL]` Outcome tiers: critical success, success, partial (success with a cost), failure, critical failure. Each tier has an authored effect set per action, so the narrator is told exactly what happened.
- `[OPEN]` The roll formula and the numbers (dice, thresholds, damage, healing). To be tuned with the harness.

## 10. Death and resurrection

- `[CONFIRMED]` The resurrection penalty from the first version, applied by code: HP set to 50, some items dropped, and a "scarred" status for a few turns.
- `[PROVISIONAL]` The engine picks which items drop (a fixed rule or seeded roll), where you wake (a world-defined respawn point), and how many turns the scar lasts. The LLM only narrates it.
- `[OPEN]` The number of items dropped, the scar's duration and effect, and whether dropped items can be recovered.
- `[LATER]` Hardcore mode (permadeath).

## 11. Story structure

- `[CONFIRMED]` Hybrid: each world has an authored arc of key beats, and play between beats is free.
- `[PROVISIONAL]` A beat is data: a trigger (location, flag, level, turn count), the scene it sets up, and the flags it sets. The engine decides when the next beat fires, so the story keeps moving even if the player wanders. Between beats the engine offers free exploration, side encounters and NPC interaction.
- `[OPEN]` How the arc is paced (beats triggered by progress, by turn budget, or both), and how much choice the player has about the order of beats.

## 12. Worlds

- `[CONFIRMED]` One preset world in the first playable. More presets later. A world builder only after that (`[LATER]`).
- `[CONFIRMED]` Worlds are original, in genres the user likes (for example a "gate-hunter" world with ranks, dungeons and a lone hunter who levels up). Not the world, characters or names of an existing work.
- `[OPEN]` Which world is first, its arc and its key beats.
- `[CONFIRMED]` World schema carried over from the first version: identity, setting, tone, themes, factions, lore. `[PROVISIONAL]` The rebuild adds engine data: locations and their connections, NPCs with attitudes, items, encounters, beats, and the world's rank ladder. Prose fields feed the cached world bible; engine fields are typed data in `src/content`.
- Carry-over candidates from tag `flutter-v1-final` (`lib/data/preset_worlds.dart`, original worlds by the user): The Embered Spire (grim fantasy, a vertical city on a volcano-god), Threadcaller Station (philosophical sci-fi, a derelict relay post), The Hush at Wellpoint, The Sunday Market, Saltbones Reach. The power-system templates (`lib/data/power_system_templates.dart`: classical magic, wild magic, divine, cultivation, system, psionic, alchemy, magitech, eldritch, mutation, cybernetic, none and others) are a source for a world's power rules. Some template taglines name existing works; use only the generic mechanics, never those names. Whether the first world is a new gate-hunter world or one of these is `[OPEN]`.

## 13. LLM use

- `[CONFIRMED]` Cost control: short narration, the world bible cached in the prompt, a cheaper model for the understand step.
- `[OPEN]` Which models and provider for understand and narrate, and the cost per turn. Needs a user decision (and a rough budget).
- `[PROVISIONAL]` The provider sits behind an `LlmClient` interface so the model can change and tests use a fake. Structured JSON output for understand; plain text for narrate.
- `[PROVISIONAL]` JSON repair for malformed understand output (carried over), then a retry, then the improvise fallback.
- `[OPEN]` How much history the narrator sees and how earlier events are summarized. `[PROVISIONAL]` The engine keeps an event log of facts (not prose); the narrator gets the last few turns of narration plus a rolling summary built from that log.
- `[LATER]` "Author mode": turn a finished playthrough into novel chapters using the same world bible.

## 14. Open questions that need the user's decision

Before the first-playable plan:

1. Which provider and models for the understand and narrate steps, and a rough cost-per-turn budget.
2. The first preset world: new gate-hunter world, or one of the five from the first version. Its arc and key beats.
3. The action list for the first playable (section 8) and whether to keep the ninth archetype, exploratory.
4. How improvise is scored (section 7).
5. How narration is checked against the engine's result: keyword checks, or structured output with fact lists (section 4.1).
6. Who writes the choice labels each turn: the LLM from engine-supplied options, or authored text per scene.
7. How much history the narrator sees and how it is summarized.

Can wait for the plan or the harness: stat names and numbers, starting HP, roll formula, level and rank curve, resurrection details (items dropped, scar duration), arc pacing, reward frequencies.

## 15. Risks

- Prose quality and cost per turn are outside the engine's control; the harness tests rules, not prose.
- Mapping free text to actions can feel restrictive if the action list is too small.
- A long story needs history summaries that stay consistent.
- Keyword-based narration checks can miss paraphrases or reject valid text.
- A leaked key: keys are never in the repo, the save or the logs (see `CLAUDE.md`).
