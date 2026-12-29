# Loki's Dream: Game Design

Status: decisions for the first playable settled with the user on 2026-12-22. The first playable is built (2026-12-22); no real model call has been made yet. Build plan: [plans/2026-12-22-first-playable.md](plans/2026-12-22-first-playable.md).

Tags: `[CONFIRMED]` = the user decided it. `[PROVISIONAL]` = Claude's proposal, to be tuned or approved. `[LATER]` = deliberately after the first playable. `[OPEN]` = needs a user decision. Numbers are `[PROVISIONAL]` unless marked otherwise. The full number table is in the plan (section 2.5) until the code exists; after that `src/content` and `src/sim/constants.ts` hold it.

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
2. `[CONFIRMED]` **Understand** (free text only). One call to a cheap model maps the input to a known action with a target and an approach. Preset choices skip this step: each already carries its action.
3. `[CONFIRMED]` **Resolve.** The engine rolls against stats and the danger level and applies the result in code. The result shows on screen at once, before any prose.
4. `[CONFIRMED]` **Narrate.** A second call turns the result into prose. It may describe the result but not add to it.
5. `[CONFIRMED]` **Check.** The prose is checked against the result (section 4.2). It appears only after it passes.
6. `[PROVISIONAL]` The engine builds the next scene and its choices as part of step 3, so the player can act without waiting for the prose.

### 4.1 Contracts between engine and LLM

- `[PROVISIONAL]` **Understand** input: the free text, plus the scene's visible targets, exits, and inventory (ids and names). Output: JSON `{ action, target, item, manner, approach, goal, needs, absent, confidence }`. The engine validates every field against the scene. Invalid output is retried once; after that, or at low confidence, the text becomes `improvise`. `absent` is the name of something the player wants to act on that is not listed. Code looks it up in the world and the engine refuses it at no turn cost; a report naming something that is listed is invalid.
- `[PROVISIONAL]` **Narrate** input: the engine's structured result, the scene facts, the world bible (cached), and the history (section 13.2). Output: prose only, under a length cap.
- `[PROVISIONAL]` With no key, a failed call or no network, the game stays playable: template text narrates, authored labels name the choices, and free text goes through a small keyword matcher.

### 4.2 Narration check

- `[CONFIRMED]` Two passes. First, keyword checks in code. Then a cheap model lists the facts stated in the prose, and code compares that list with the engine's result. The model only extracts; code decides.
- `[PROVISIONAL]` Keyword pass: rejects prose that names a known item, NPC or place that is not in the scene, the result or the recent history, or that says the player died or lived against the result.
- `[PROVISIONAL]` Extraction pass: items gained and lost, characters who act, where the player ends up, who died. Anything the engine did not produce is a violation. Whoever the turn's own plain account names may act, and an ending may leave you where its words say.
- `[PROVISIONAL]` On a violation, regenerate once with the violation named, then fall back to template text. If the extraction call itself fails, prose that passed the keyword pass is accepted.

## 5. Stats and the light RPG layer

- `[CONFIRMED]` Light RPG: level and rank, 4 stats, a few skills, inventory, danger levels on choices. Balance is testable with a headless harness.
- `[PROVISIONAL]` Four stats, 1 to 5: Might (force, damage), Agility (dodge, stealth, speed), Wits (investigation, planning), Presence (talk, intimidate, charm). A new character has 1 in each and 4 points to spend, at most 3 in one stat. HP is separate: 100 to start, 100 maximum.
- `[PROVISIONAL]` Skills: six, each +10 to one kind of check. You choose one at levels 3, 5, 7 and 9. You gain a stat point at levels 2, 4, 6, 8 and 10.
- `[PROVISIONAL]` Experience comes from beats and successful checks, more for riskier ones. A kind of check that can be repeated for ever (talk, sneak, flee, defend) pays only the first time it succeeds on a target. 100 per level, level cap 10. Rank is a named tier tied to level bands; the names belong to the world.

## 6. Choices, archetypes and danger

- `[CONFIRMED]` Each turn offers choices that differ in approach. Nine archetypes: aggressive, cautious, strategic, creative, greedy, gambit, stealthy, diplomatic, exploratory.
  - aggressive: direct force, combat, confrontation. cautious: defend, retreat, observe, minimize risk. strategic: plan, prepare, gather information first. creative: unconventional, lateral, surprising solution. greedy: loot, exploit, self-interest. gambit: high-risk high-reward bold move. stealthy: sneak, bypass, deceive, ambush. diplomatic: talk, negotiate, persuade. exploratory: investigate, search, examine.
- `[CONFIRMED]` **Choice labels** are authored templates that the engine fills in (for example "Force the {door}"). `[LATER]` Labels polished by the LLM, if the templates feel repetitive.
- `[PROVISIONAL]` Aggressive and cautious anchor quiet scenes. In active or forced scenes anchors are optional and the engine picks the archetypes that fit. A world's tone may swap an anchor (horror prefers stealthy to aggressive).
- `[CONFIRMED]` Danger levels on choices. `[PROVISIONAL]` Three tiers: normal, risky, lethal, with a catastrophic sub-tier of lethal. The engine computes the tier from the real chance of dying, so the label is honest. The player sees it on the choice (a setting may hide it, `[LATER]`).
- `[CONFIRMED]` "Catastrophic survival" reward, carried over. `[PROVISIONAL]` Surviving a lethal action pays a modest reward half the time. Surviving a catastrophic one always pays a mythic reward. At most one survival reward per scene. Rewards follow the computed odds, never the raised improvise label (section 7). The engine rolls the reward from a content table; the narrator only describes it and must say the player should have died.
- `[PROVISIONAL]` Choice count: 3 to 5, never padded. Fewer in tense scenes.

## 7. Free text and the "improvise" check

- `[CONFIRMED]` Free text that does not map to a known action becomes an "improvise" check. No LLM judge.
- `[CONFIRMED]` **Scoring.** Code picks the stat from the approach. The check is one difficulty step harder, and its danger label is one tier higher.
- `[CONFIRMED]` **Success** can reach any result the scene allows, even by a route no choice offered. It cannot create items or facts.
- `[CONFIRMED]` **Failure** has the normal cost plus a complication, such as lost time or raised alarm.
- `[CONFIRMED]` If the action is impossible in the world, code decides that, and the narrator explains why.
- `[PROVISIONAL]` Approach to stat: force = Might, finesse = Agility, cunning = Wits, social = Presence.
- `[PROVISIONAL]` "Any result the scene allows" is a closed list of goals: harm, evade, pass, learn, sway, obtain, protect. The engine checks that the scene has a target for that goal.
- `[PROVISIONAL]` Impossible means the target or item is not in the scene, or the action needs an ability the player lacks (for example flight). An impossible action costs no turn. This holds for typed text read by the model as well as by the keyword matcher, and for an improvisation aimed at something that is not there.
- `[PROVISIONAL]` Free text that turns out lethal or worse asks for confirmation before the roll, because the player has not seen its danger label yet.

## 8. Action list

- `[CONFIRMED]` Eleven actions: `attack`, `defend`, `flee`, `sneak`, `talk`, `investigate`, `use_item`, `take`, `go`, `rest`, `improvise`.
- `[PROVISIONAL]` `talk` has a manner: persuade, intimidate, deceive or ask. Each action maps to a stat, a base difficulty and an effect per outcome tier.

## 9. Resolution

- `[CONFIRMED]` The engine rolls against stats and the danger level and applies the result in code, using the seeded named RNG streams.
- `[PROVISIONAL]` Roll 1 to 100 against a chance: 50 + 8 per stat point + 10 for a fitting skill + 10 for a fitting item, plus or minus difficulty, clamped to 5–95.
- `[PROVISIONAL]` Outcome tiers: critical success, success, partial (success with a cost), failure, critical failure. Each tier has an authored effect set per action, so the narrator is told exactly what happened.
- `[PROVISIONAL]` Outside combat the cost of a poor roll is mostly a raised alarm (the next check there is one step harder). Enemies block walking past them; sneaking or fleeing gets by. The effects per action are in the plan (section 2.5).
- `[PROVISIONAL]` (2026-12-28) Sneaking past enemies is a risk. A failed sneak is struck by the strongest of them at the full damage of a failed flee (a critical failure half as much again, plus the scrape). Sneak and flee stay different: a partial flee is hit, while a partial sneak slips by unhurt and only raises the alarm. The danger label counts the strike. Measured (500 runs, 2026-12-28): a player who always sneaks dies 1.04 times a game, against 0.42 for a careful one.

## 10. Death and resurrection

- `[CONFIRMED]` The resurrection penalty from the first version, applied by code: HP set to 50, some items dropped, and a "scarred" status for a few turns.
- `[PROVISIONAL]` Half of your ordinary items drop (rounded down, seeded pick; story items never drop). They stay where you died and can be recovered until that door closes. Scarred lasts 5 turns and gives −10 to every check. You wake at the world's respawn point.
- `[LATER]` Hardcore mode (permadeath).

## 11. Story structure

- `[CONFIRMED]` Hybrid: each world has an authored arc of key beats, and play between beats is free.
- `[PROVISIONAL]` A beat is data: a trigger, the scene it sets up, and the flags it sets. Beats fire on progress, with a turn budget as a fallback: after 10 free turns in the city the next beat comes to you. `[CONFIRMED]` The exceptions are the first beat, which waits until you have dived the Low Door so the teaching dive cannot be missed, from 2026-12-28 (user decision, to close two dive skips), the third, which waits until you have dived the Wrongway Door, and, also from 2026-12-28 (user decision, to close the last skip), the fifth, which waits until you have dived the Lantern Door, so the dive and what you do about the lantern below cannot be passed by waiting in the city. The order of beats is fixed in the first playable; what you do inside them is not. `[PROVISIONAL]` (2026-12-28, user request) In the third world (12.3) every beat waits. The fourth (12.4) follows the first two: beats 1, 3 and 5 wait.
- `[CONFIRMED]` A full game takes a careful or talkative player about 60 to 120 turns (user decision 2026-12-28; it was 60 to 100, which cannot be kept with every dive required and sneaking dangerous). Harness deaths stay between 0.3 and 2 a run for those players. Measured (500 runs, 2026-12-28): careful 99.6 turns and 0.42 deaths, talker 110.7 and 0.43.

## 12. Worlds

- `[CONFIRMED]` One preset world in the first playable. More presets later (the second, 12.2, and the third, 12.3, were added on 2026-12-28; the fourth, 12.4, on 2026-12-29). A world builder only after that (`[LATER]`).
- `[CONFIRMED]` Worlds are original, in genres the user likes. Not the world, characters or names of an existing work.
- `[CONFIRMED]` World schema carried over from the first version: identity, setting, tone, themes, factions, lore. `[PROVISIONAL]` The rebuild adds engine data: locations and connections, NPCs with attitudes, items, enemies, beats, and the rank ladder. Prose fields feed the cached world bible; engine fields are typed data in `src/content`.
- `[LATER]` The five first-version worlds on tag `flutter-v1-final` (`lib/data/preset_worlds.dart`) are candidates for more presets, The Embered Spire first. The power-system templates there are a source for power rules; some taglines name existing works, so use only the generic mechanics.

### 12.1 First world: The Ebb Doors

- `[CONFIRMED]` **Premise.** In a harbour city, doors stand open on the seabed at low tide. Licensed divers clear them before the water returns.
- `[CONFIRMED]` **Ranks** are lanterns: Unlit, Tallow, Brass, Silver, Storm.
- `[CONFIRMED]` **Key beats:**
  1. Your crew is lost behind a door, and only you come back.
  2. The licensing office blames you, and you work off the debt alone. `[PROVISIONAL]` (2026-12-28) Working it off is a required choice in the Toll Door's Strongroom, and it opens the Wrongway Door.
  3. You find a door that was opened from the city side.
  4. You side with the office's registrar or with a smuggler.
  5. A lost crewmate's lantern is still burning below: rescue them or leave them. `[CONFIRMED]` (2026-12-28) This beat waits for the dive.
  6. At the deepest door, you close it from inside, leave it open, or claim it. Each choice is an ending.
- `[PROVISIONAL]` **The tide clock.** Every dive has a tide budget. Each action spends one, resting spends two. At zero the water returns and hurts more every turn.
- `[PROVISIONAL]` **Why you come back from death.** A diver's lantern is tied to a flame kept in the city's Flame House. When a diver dies, the flame pulls them back and keeps something in return. Your crew did not come back because someone put out their flames. This ties the resurrection rule to the mystery in beats 3 to 5.
- `[PROVISIONAL]` **Tone:** tense and melancholy, with dry humour. **Themes:** debt, who gets left behind, what a city will pay to stay rich.
- `[PROVISIONAL]` City, character and item names are in the plan (section 2.6).

### 12.2 Second world: The Embered Spire

Selectable since 2026-12-28 (plan `doc/plans/2026-12-28-rule-fixes-and-embered-spire.md`). The setting is from the first version (tag `flutter-v1-final`, `lib/data/preset_worlds.dart`). `[PROVISIONAL]` throughout (2026-12-28).

- **Premise.** You carry an ember mark: what Vyrr has marked, the mountain does not let die. Your brother Ilven, a lift rigger, went up and never came back. He is not lost. He is cutting the fissures that will wake the god.
- **Place.** An eight-tier city on the flank of Mount Vyrr, under which a god sleeps. The Spire Council holds the lifts, the Cinder Guild the forges, and the Long Climb wants the god woken.
- **Clock.** The same rule as the tide clock, shown as **Breath**: the air in the gates. State fields keep their names, so saves hold.
- **Gates** (breath): the Cracked Shaft (16), the Dead Furnace (14), the Choir Vents (14), the Ashen Stair (12), the Mouth (14).
- **Ranks:** Ash, Spark, Coal, Brand, Beacon.
- **Key beats:**
  1. The lift falls and you survive the Cracked Shaft. This beat waits.
  2. The Council claims every marked climber, and relighting the Dead Furnace is the required choice that opens the way up.
  3. You find that the fissures are cut by hand. This beat waits.
  4. You give your word to the Council or to the Long Climb, which picks your way up the Ashen Stair.
  5. You find Ilven at the Waking Engine: bring him down or leave him to his climb. This beat waits.
  6. At the Sleeper's Eye, you sing the god to sleep, let it wake, or take up its dream. Each choice is an ending.
- **The cost of each ending:** asleep keeps the city safe and the marked go on paying; awake raises the mountain, empties the tiers and stops the paying; the dreamer holds the dream, and the city is as kind as they are.
- **Tone:** grim but humane. **Themes:** faith, sacrifice, an indifferent god.

### 12.3 Third world: Threadcaller Station

Selectable since 2026-12-28 (plan `doc/plans/2026-12-28-threadcaller-station.md`). The setting is from the first version (tag `flutter-v1-final`, `lib/data/preset_worlds.dart`). `[PROVISIONAL]` throughout (2026-12-28).

- **Premise.** A relay at the seam of mapped space, shut forty years ago, still has someone answering its calls. You came on a supply run to find out who. You are not the first of you: the far end of the line keeps a thread of everyone it hears and sends you back through the pod each time, and the one answering is an earlier you who took the name Ansel Vey.
- **Place.** A station that spins, so there is weight everywhere. About a dozen people live on the Ring, which is both where you start and where you come back. The Listening Office wants the line kept secret and the Free Habitats want it heard by everyone.
- **Clock.** The same rule as the tide clock, shown as **Charge**: the suit cell that keeps you warm and breathing. State fields keep their names, so saves hold.
- **Gates** (charge): the Supply Arm (16), the Muster Deck (14), the Archive Bay (14, with a one-way chute), the Antenna Mast (12), the Far Lattice (14).
- **Ranks:** Static, Murmur, Signal, Relay, Caller.
- **Key beats.** All six wait, so standing still never moves the story:
  1. You find the berth empty, your ship years gone.
  2. The station already counts you aboard, and striking your old name off the Muster Board is the required job.
  3. You find the replies are written in your own hand.
  4. You give your word to the Listening Office or to the Free Habitats, which picks your way up the Antenna Mast.
  5. You find Ansel Vey, who was you: take them off the desk or leave them answering.
  6. At the Open Line you let the line go quiet, leave it open, or go to answer in person. Each choice is an ending.
- **Tone:** quiet, uneasy and kind. **Themes:** isolation, identity, what is listening.

### 12.4 Fourth world: The Hush at Wellpoint

Selectable since 2026-12-29 (plan `doc/plans/2026-12-29-hush-at-wellpoint.md`, which spoils the story). The setting is from the first version (tag `flutter-v1-final`, `lib/data/preset_worlds.dart`). `[PROVISIONAL]` throughout (2026-12-29).

- **Premise.** A grey-stone fishing town between cliff and sea makes you welcome. You came on the late boat with a letter of introduction, and at low water the wells whisper your name. The town has fed names to what listens for a very long time, and yours was sent for.
- **Place.** One long street from the Old Jetty to the Cliff Road, with the ways down hanging off both ends. The Council of Five wants it kept going and the Sober Brethren want it stopped.
- **Clock.** The same rule as the tide clock, shown as **Hush**: the quiet that keeps the wells from fixing on you. State fields keep their names, so saves hold.
- **Gates** (hush): the Shore Drain (16), the Salting House (14), Greypool Well (14, joined underground to the Salting House), the Vaults (12), the Under Strand (14, from the Old Jetty).
- **Ranks:** Stranger, Lodger, Neighbour, Kin, Elder.
- **Key beats.** 1, 3 and 5 wait, as in the first two worlds:
  1. You follow a boy into the drain and the water whispers your name.
  2. The town counts you its own, and carrying the Council’s basket is the required job.
  3. You learn what the wells are fed.
  4. You give your word to the Council or to the Brethren, which picks your way into the Vaults.
  5. You find who sent for you, and settle whose name stays on the slip.
  6. At the Deep Ear you give it nothing, climb back and stay, or tell it every name. Each choice is an ending.
- **Tone:** grim, polite and wrong. **Themes:** complicity, small-town secrets, what a kindness costs.

## 13. LLM use

- `[CONFIRMED]` Cost control: short narration, the world bible cached in the prompt, a cheaper model for the understand step.

### 13.1 Models and cost

- `[CONFIRMED]` Provider: Claude, one key. Understand and fact extraction: Haiku 5.5 (`claude-haiku-5-5`). Narrate: Sonnet 5.6 (`claude-sonnet-5-6`) by default, and the narrator model is a setting (Haiku 5.5, Sonnet 5.6 or Opus 5.6).
- Estimated cost, from prices looked up on 2026-12-22. Assumes a 4,000-token cached bible, 2,000 fresh tokens, about 600 output tokens including thinking, and 10% retries and cache misses. Not measured yet.

| Narrator | $ per 1M in / cached / out | Per turn | 100 turns |
| --- | --- | ---: | ---: |
| Haiku 5.5 | 0.10 / 0.01 / 0.50 | about $0.001 | about $0.10 |
| Sonnet 5.6 (default) | 2 / 0.10 / 10 | about $0.012 | about $1.20 |
| Opus 5.6 | 4 / 0.20 / 20 | about $0.024 | about $2.40 |

- `[PROVISIONAL]` The provider sits behind an `LlmClient` interface so the model can change and tests use a fake. Understand and extraction use the API's structured outputs, so the first version's JSON repair is not carried over.
- `[PROVISIONAL]` The settings screen shows the tokens used and the estimated cost.

### 13.2 History

- `[CONFIRMED]` The narrator sees the last 3 turns of prose plus a fact summary of up to about 300 words. Code builds the summary from the engine's event log: beats, NPC attitudes and major events. No LLM summary.
- `[PROVISIONAL]` The world opens with an authored passage (premise, who you are, the crew), shown before turn 1 and given to the narrator as the first of the history.
- `[LATER]` "Author mode": turn a finished playthrough into novel chapters using the same world bible.

## 14. Open questions

None block the first playable. All `[PROVISIONAL]` numbers are tuned with the harness. To revisit after playing it:

1. Is Sonnet's prose good enough, or is another narrator worth its price?
2. Do the authored choice labels feel repetitive?
3. Does free text feel restrictive, and does the improvise check feel fair?
4. Is the 5-minute prompt cache long enough for a player's reading pace?

## 15. Risks

- Prose quality and cost per turn are outside the engine's control; the harness tests rules, not prose.
- Mapping free text to actions can feel restrictive if the action list is too small.
- The narration check can miss a paraphrase or reject valid text. Checked prose cannot stream, so each turn has a wait; the instant result card covers it.
- A key in the browser can be read by anyone with access to that browser, and Anthropic advises against browser calls for shared apps. This is acceptable only while each player uses their own key. Settings should recommend a key limited to one workspace with a spend limit.
- A leaked key: keys are never in the repo, the save or the logs (see `CLAUDE.md`).
