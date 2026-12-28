# Loki's Dream: First Playable Implementation Plan

Date: 2026-12-22
Status: approved by the user on 2026-12-22, including defaults D1 to D6. All 17 steps are done (2026-12-22); no real model call has been made. Each step carries its own status.
Design source of truth: [../GAME_DESIGN.md](../GAME_DESIGN.md).

How to use this plan: the implementer does one step at a time, in order. After each step, set its Status to `done` and add a dated Progress line. After an independent check, set `verified` or `failed`. Allowed values: `todo`, `done`, `verified`, `failed`, `blocked`.

## 1. Goal

One full playthrough of The Ebb Doors in the browser: six beats, five dives, three endings, about 60 to 100 turns. The engine runs every rule. The game is playable from start to finish with template text and no key (Step 12). A player with a Claude key then gets understood free text and checked prose (Steps 13 to 16).

## 2. Assumptions

### 2.1 Design

- `[CONFIRMED]` rules are built as written, `[PROVISIONAL]` rules as defaults, `[LATER]` items not at all.
- Every number below is a placeholder. The harness tunes them in Steps 10 and 17.
- The same seed and the same commands give the same `stateHash`. Prose is never part of the state or the hash.

### 2.2 Project layout

Config, `rng.ts`, `hash.ts`, `debug.ts` and the architecture test are copied from `../Kitchen-Line` as new files. Nothing imports from a sibling project.

```text
src/
  main.tsx
  sim/       rules: rng, hash, types, constants, game, checks, danger, actions, combat,
             tide, death, improvise, scene, labels, beats, progress, facts, history, fixtures
  content/   data: worlds/ebbDoors/{bible,locations,npcs,items,enemies,beats,options,templates}.ts, index.ts
  llm/       client (interface), models, understand, narrate, extract, check, template, matcher,
             fake, anthropic (the only file that imports the SDK)
  harness/   cli, args, bots, run
  persist/   save, apiKey, settings
  ui/        App, store, turnRunner, screens, components, debug, styles.css
tests/       architecture.test.ts, noSecrets.test.ts
```

### 2.3 Conventions every step follows

- **Sim shape.** `applyCommand(state, world, command) → { state, result }`. It never mutates its input: clone once, then mutate the clone. The world definition is passed in, never imported by `sim`.
- **Validation.** Commands, model output, loaded saves and settings are untrusted. A bad command returns `{ ok: false, reason }` and leaves the state unchanged. The sim never throws on bad input.
- **Debug.** The sim never prints; its output is `TurnResult` and the event log. The UI uses `debugLog` with the tags `[ui]`, `[store]`, `[save]` and `[llm]`. The `[llm]` lines show role, model, token counts, timing and check outcome, never the key or headers.
- **Numbers** live in `src/sim/constants.ts` (rules) and `src/content` (the world), with a comment naming the design section.
- **Tests never call a real model.** Only `src/llm/anthropic.ts` can reach the network, and its tests inject a stub `fetch`.
- **UI** follows the global UI/UX guide: tabular figures, key-value rows, one primary action, icon plus color, visible focus, 44 px targets, no layout shift, and designed empty, loading and error states.
- **Definition of done for every step:** `npm run typecheck`, `npm test` and `npm run lint` pass, a dated Progress line is added, and the step is one commit pushed to `origin/main` (work in a worktree; fetch, rebase, push, never force).

### 2.4 Turn flow

```text
choice clicked ───────────────┐
free text → understand → intent ─→ applyCommand → TurnResult + next scene
             (no key: matcher)      │                    │
                                    │                    └→ result card and new choices show at once
                                    └→ narrate → keyword check → extract → compare → prose shows
                                         violation: retry once → template text
```

- At most 6 model calls per turn: understand, narrate and extract, each at most twice. A normal choice uses 2 and normal free text uses 3.
- The player may act before the prose arrives. Prose attaches to its own turn by turn number. If a newer turn starts first, the older narration still finishes, and turns are narrated in order.

### 2.5 Provisional numbers

| Area | Value |
| --- | --- |
| Stats | 4 stats, 1–5. Start: 1 each plus 4 points, maximum 3 |
| HP | Start and maximum 100 |
| Chance | 50 + 8 × stat + 10 (skill) + 10 (item) + difficulty, clamped to 5–95 |
| Difficulty steps | easy +15, normal 0, hard −15, extreme −30. Improvise moves one step harder; from extreme it goes to −45 |
| Outcome of roll r (1–100), checked in this order | critical failure: r > 100 − max(2, ⌊(100 − chance) / 10⌋). Critical success: r ≤ ⌊chance / 10⌋. Success: r ≤ chance. Partial: r ≤ chance + 15. Otherwise failure |
| Enemy threat (1–5) | Damage is uniform from 5 × threat to 10 × threat (4 to 8 before Step 10). Partial × 0.5, failure × 1, critical failure × 1.5, rounded down |
| Enemy toughness | 1–3 hits. Success deals 1, critical 2, partial 1 |
| Defend | Halves damage this turn, and the next action gets +10 |
| Danger tier | From the exact chance of dying this turn (all rolls and damage values enumerated). Lethal ≥ 5%, catastrophic ≥ 40%. Risky: worst case ≥ 25 damage, or any chance of dying below 5%. Otherwise normal |
| Deadly options | Some authored gambits carry their own damage, 60–90, so catastrophic choices exist outside low HP |
| Tide budget | 12–16 turns per dive, set per door. Each action 1, rest 2 |
| Tide out of time | 10 damage per turn, rising by 10 each turn, until you leave |
| Rest | City +25 HP. Dive +15 HP |
| Base difficulty | Easy: go, take, use item, rest. Normal: the others |
| Non-combat costs (added in Step 4) | Enemies block `go`; `sneak` gets past them (from 2026-12-28 a failed sneak past enemies is also struck, see Who strikes). A partial or worse rest, go or take, a partial sneak, and any failed sneak or investigate raise the alarm. A critical failure in go, sneak, take or investigate also deals 3–8 damage, never the last HP. Use item: critical success keeps the item, partial gets 50%, failure does nothing, critical failure loses it. Investigate: 2 clues on a success or better, 1 on a partial. Rest heals the full amount at every tier |
| Who strikes (added in Step 5) | One enemy per turn: the target of an attack, else the highest threat present. Defend braces at every tier. A flee that is struck down falls in the room it was leaving. From 2026-12-28 a failed or critically failed sneak past enemies is struck by the strongest, at 100% of a failed flee's damage; a partial sneak is not. Talk, investigate, take and use item draw no strike |
| Tide details (added in Step 5) | Arriving at a door is free. Damage starts on the first action that costs more than is left. Closing a door bars entry from outside and loses what was dropped inside |
| Place difficulty (added in Step 5) | A location may shift every check there, e.g. `hard` is one step harder than the action's base |
| Cold Lungs (added in Step 5) | +10 to flee, and to any check while the dive has no tide left |
| Survival stay (added in Step 5) | "Once per scene" means once per stay at a location. A lethal miss does not use it up. The reward is an item from the world's table, new ones first |
| Improvise details (added in Step 6) | No goal: a check with nothing to gain (the keyword matcher may give none). A missing target takes the first thing present. `pass` uses sneak, `evade` uses flee, `protect` uses defend. "One step harder" counts from the matched action's difficulty. Abilities in `needs` are met by a skill or a held item with that id. A target that is not in the scene makes it impossible |
| Confirmation (added in Step 6) | Any typed or mapped intent whose shown label is lethal or worse asks first, not only improvise. Offered choices never ask |
| Choices (added in Step 7) | At most 5 when quiet, 4 when active or forced. Go and rest cannot fail, so they show no chance, only the danger label. A world's anchor swap (horror) is not built; The Ebb Doors does not need it. Quiet-scene anchors: aggressive is pushing on or intimidating, cautious is resting |
| Beat firing (added in Step 8) | A beat fires when the player is at its trigger place with its flag set, or after 10 city turns since the last beat. At most one a turn. Firing sets flags and may close a door; it never moves the player, so the fallback brings the lead, not the place. The first beat has no fallback (user decision, 2026-12-22): it waits for the Low Door dive |
| Decisions and endings (added in Step 8) | Only authored choices set decision flags or end the story, never free text. They take effect on partial or better; go and rest choices always. A taken decision is no longer offered |
| Open decisions (changed in Step 9) | A decision choice stays on offer from its beat onward, wherever it was written, until it or an alternative (`excludes`) is taken, so the beat fallback cannot skip it. Story choices are offered first: endings, then decisions, then the current beat's own. Other beat choices still last only while their beat is current |
| Passing NPCs (added in Step 9) | A location may show an NPC only while a flag is set or clear (`npcWhen`), so beat 4 and 5 decisions can change who appears |
| Door opening (added in Step 9) | Beats open the way: the Toll and Wrongway doors after the debt beat, the Lantern Door after the sides beat, the Last Door after the lantern beat. Only the Low Door closes (at the debt beat), so every decision stays reachable |
| Endings in play (added in Step 9) | At the Far Side: close is a rest, leave open is going back, claim is a goalless improvised check that can be retried. Ness is rescued by a goalless improvised check and left by walking away |
| Experience (added in Step 8) | Partial counts as success. None for go, rest or a goalless improvise. Levels use the computed danger, not the raised improvise label. No experience on a turn you die |
| Complication (improvise failure) | One seeded pick: tide −1, alarm +1 (next check here is one step harder), or attitude −1. Only those that apply |
| NPC attitude | −3 to +3. Talk: critical +2, success +1, failure −1, critical failure −2 |
| Experience | Beat 60. Successful check: normal 5, risky 12, lethal 30. Talk, sneak, flee and defend pay once per target (defend: per place), since they can be repeated for ever (Step 10). 100 per level, cap 10 |
| Level rewards | Stat point at 2, 4, 6, 8, 10 (stat maximum 5). Skill choice at 3, 5, 7, 9 |
| Ranks | Unlit 1–2, Tallow 3–4, Brass 5–6, Silver 7–8, Storm 9–10 |
| Survival reward | Lethal 50% modest. Catastrophic 100% mythic. At most one per scene |
| Resurrection | HP 50, half of ordinary items dropped (rounded down), scarred 5 turns at −10 |
| Beat fallback | After 10 free city turns, the next beat comes to you (not the first, which waits for its dive) |
| Text limits | Free text 300 characters. Prose 60–130 words. Fact summary 300 words |
| Model calls | Effort `low` for all three roles. `max_tokens`: understand and extract 1,024, narrate 2,048. Timeout 30 s, 1 SDK retry |
| Harness bots (added in Step 10) | careful: follows the beats, does the debt job in the Toll Door, takes and searches where it passes (up to 3 tries), talks until it has the clue, rests or heals below 60 HP, avoids lethal fights. talker: careful, but talks to everyone 3 times in any manner. reckless: gambits and attacks, no healing. From 2026-12-28, careful and talker in a fight: heal below 60 HP, else attack at 35 HP or more if the chance of dying is under 15%, else sneak onward if under 15%, else the sneak or flee least likely to kill. sneaker: careful, but always sneaks past enemies. random: any offered choice, following the story 30% of turns. improviser: half random intents, half careful |
| Travel list (added in Step 12) | The play screen lists the open exits under the choices, because a wanted exit is often not among the 3 to 5 offered (55 to 76% of turns). A button sends a normal `go` intent, so it can never set a decision or an ending; it is disabled while enemies are present |

Checked with a small script on 2026-12-22: with stat 2 and normal difficulty the chance is 66%, giving 6% critical success, 60% success, 15% partial, 16% failure and 3% critical failure. With the Step 10 damage numbers, average damage per exchange runs from 2.1 HP (threat 1) to 10.5 HP (threat 5). At full HP nothing is lethal; at 25 HP a threat-5 enemy is (20%). Late characters reach 87–95% on normal and hard checks, so later doors need hard and extreme ones.

### 2.6 Content: The Ebb Doors

**City (Carrow Quay), 6 locations:** the Steps (hub), the Licensing Hall, Snuffers' Row (market and smugglers), the Flame House (where you wake after death), the Gull Loft (your room, rest), the Flats (exposed seabed, where dives start).

**Dives, 3 rooms each:**

| Door | Beat | Purpose | Tide | Threats |
| --- | ---: | --- | ---: | --- |
| The Low Door | 1 | Teaches the turn loop. The crew is lost | 16 | 1 |
| The Toll Door | 2 | Solo salvage job to pay the debt | 14 | 1–2 |
| The Wrongway Door | 3 | Evidence that it was opened from the city side | 14 | 2–3 |
| The Lantern Door | 5 | Rescue Ness or leave her | 12 | 3–4 |
| The Last Door | 6 | The final choice | 14 | 4–5 |

Beat 4 (choosing a side) plays out in the city.

**NPCs:** Odile Marsh (registrar), Bram Tolley (inspector who blames you), Wick Sorrel (smuggler), Pell (keeper of the Flame House), Hask (rival diver), Ness Arrow (lost crewmate).

**Items, about 12:** diver's knife, pry bar, tide glass (+2 tide once), lamp oil, salve (+30 HP), rope, chalk map, office seal, smuggler's token, plus story items that never drop: your lantern, the snuffed wick, the harbour key. Mythic rewards: the Storm Glass, the Drowned Bell.

**Enemies, about 7, threat 1–5:** silt crabs, drowned porter, mirror eel, bell wraith, door leech, lampless diver, the Undertow.

**Skills:** Blade Drill (attack), Soft Step (sneak), Harbour Tongue (talk), Keen Eye (investigate), Quick Hands (take and use item), Cold Lungs (tide checks and flee).

**Endings:** close the door from inside, leave it open, claim it. Facts from beats 4 and 5 change each ending's text and which NPCs appear.

All names are original and can be changed in content without touching rules.

## 3. Decisions

**Confirmed by the user on 2026-12-22:** Claude with Haiku 5.5 for understand and extraction and Sonnet 5.6 for narration, The Ebb Doors, 11 actions and 9 archetypes, the improvise rules, keyword plus extraction checks, authored labels, and 3 turns of prose plus a code-built summary. Details are in the design doc.

**Defaults, accepted by the user with the plan on 2026-12-22:**

- **D1. No JSON repair.** The API's structured outputs replace it.
- **D2. Player acts without waiting for prose** (2.4).
- **D3. Free text that turns out lethal asks for confirmation.** The player has not seen its label yet.
- **D4. Beat order is fixed.** Freedom is inside and between beats.
- **D5. One save slot**, saved after every turn. Changed 2026-12-28: one slot per world (plan `2026-12-28-rule-fixes-and-embered-spire.md`, step B2).
- **D6. Refused narration.** The narrate call opts into the API's server-side fallback model. Haiku has none, so a refused understand call becomes improvise, and a refused extraction accepts prose that passed the keyword check.

## 4. Data model (src/sim/types.ts, main shapes)

```ts
type Stat = 'might' | 'agility' | 'wits' | 'presence'
type ActionKind = 'attack' | 'defend' | 'flee' | 'sneak' | 'talk' | 'investigate'
  | 'use_item' | 'take' | 'go' | 'rest' | 'improvise'
type Archetype = 'aggressive' | 'cautious' | 'strategic' | 'creative' | 'greedy'
  | 'gambit' | 'stealthy' | 'diplomatic' | 'exploratory'
type Approach = 'force' | 'finesse' | 'cunning' | 'social'
type Goal = 'harm' | 'evade' | 'pass' | 'learn' | 'sway' | 'obtain' | 'protect'
type Tier = 'critSuccess' | 'success' | 'partial' | 'failure' | 'critFailure'
type Danger = 'normal' | 'risky' | 'lethal' | 'catastrophic'

interface Intent {                       // what a choice or free text asks for
  action: ActionKind; target: string | null; item: string | null
  manner?: 'persuade' | 'intimidate' | 'deceive' | 'ask'
  approach?: Approach; goal?: Goal; needs?: string[]   // needs: ability ids, e.g. 'flight'
}
interface Option { id: string; archetype: Archetype; intent: Intent; label: string
  chance: number | null; danger: Danger }
interface Scene { locationId: string; mood: 'quiet' | 'active' | 'forced'
  npcs: string[]; enemies: EnemyState[]; items: string[]; exits: string[]; options: Option[] }

type Command =
  | { type: 'choose'; optionId: string }
  | { type: 'intent'; intent: Intent; confirmed: boolean }
  | { type: 'spendPoint'; stat: Stat } | { type: 'learnSkill'; skill: string }

type Fact =                              // everything the narrator may claim happened
  | { kind: 'damage'; who: string; amount: number } | { kind: 'heal'; amount: number }
  | { kind: 'itemGained' | 'itemLost' | 'itemUsed'; item: string }
  | { kind: 'moved'; to: string } | { kind: 'attitude'; npc: string; delta: number }
  | { kind: 'enemyDown' | 'enemyFled'; enemy: string } | { kind: 'learned'; clue: string }
  | { kind: 'complication'; what: 'tide' | 'alarm' | 'attitude' }
  | { kind: 'beat'; beat: string } | { kind: 'levelUp'; level: number }
  | { kind: 'died' } | { kind: 'returned'; at: string } | { kind: 'cheatedDeath'; reward: string | null }
  | { kind: 'impossible'; reason: string } | { kind: 'ending'; id: string }

interface TurnResult { turn: number; intent: Intent; tier: Tier | null; roll: number | null
  chance: number | null; danger: Danger; facts: Fact[] }

interface GameState {
  version: 1; worldId: string; seed: string
  rng: Record<'check' | 'damage' | 'loot' | 'scene', RngState>
  turn: number; phase: 'play' | 'ended'
  player: { stats: Record<Stat, number>; hp: number; xp: number; level: number
    points: number; skillPicks: number; skills: string[]; items: string[]
    status: { id: string; turns: number }[] }
  flags: Record<string, number>; attitudes: Record<string, number>
  dive: { doorId: string; tide: number; overdue: number } | null
  dropped: { locationId: string; items: string[] }[]
  beat: { index: number; freeTurns: number }
  scene: Scene; log: TurnResult[]; ending: string | null
}
```

The prose transcript is stored beside the state in the save, not inside it.

## 5. Steps

### Step 1: Scaffold and architecture test

- Status: `done`
- Progress: 2026-12-22: scaffold, architecture test and noSecrets test in place. Install, typecheck, test, lint and build pass; probe files breaking the sim, SDK and harness rules and a tracked fake key each failed, then were removed.
- Depends on: nothing (plan approved 2026-12-22)
- Files: `package.json`, `package-lock.json`, `index.html`, `vite.config.ts`, `tsconfig*.json`, `.oxlintrc.json`, `.gitignore`, `.gitattributes`, `src/main.tsx`, `src/ui/{App.tsx,debug.ts,styles.css}`, `src/harness/cli.ts`, `tests/architecture.test.ts`, `tests/noSecrets.test.ts`, `CLAUDE.md`
- What changes:
  - Copy the config from `../Kitchen-Line` as new files and rename the project to `lokis-dream`. Same versions and scripts. Keep the existing `.gitignore` rules for `.env` when merging. Do not add the Anthropic SDK yet.
  - Adapt the architecture test: add the `llm` layer and the rules in `CLAUDE.md`. `@anthropic-ai/sdk` only in `src/llm/anthropic.ts`. The harness may not import that file. `src/llm` may not use browser storage or `console`. Update the sibling rule to this project's sibling folder names.
  - `noSecrets.test.ts` scans tracked files for key-shaped strings (`sk-ant-`, `AIza`) and for any tracked `.env`.
  - Fill in the Commands section of `CLAUDE.md`.
- Acceptance: install, typecheck, test, lint and build succeed. Temporary probe files that break a sim rule, the SDK rule and the harness rule each fail the test with file, line and rule. A fake key in a temporary tracked file fails `noSecrets`.

### Step 2: Sim core: RNG, state, test world

- Status: `done`
- Progress: 2026-12-22: seeded streams, hash, types, createGame and the test world. Same seed gives the same hash, illegal stat spends are rejected, and streams are independent (game.test.ts).
- Depends on: 1
- Files: `src/sim/{rng,hash,types,constants,game,fixtures}.ts`, `src/sim/game.test.ts`
- What changes: copy `rng.ts` and `hash.ts` with the streams `check`, `damage`, `loot` and `scene`. Add the section 4 types plus the world definition types. `createGame(world, seed, stats)` validates the stat spend. `fixtures.ts` holds a tiny test world (3 locations, 2 NPCs, 2 enemies, 4 items, 2 beats), because sim tests cannot import content.
- Acceptance: same seed gives the same hash, a different seed differs. An illegal stat spend is rejected. Drawing from one stream does not move the others.

### Step 3: Checks, outcome tiers and danger

- Status: `done`
- Progress: 2026-12-22: chanceFor, tierFor, rollCheck, deathChance and dangerFor. Tier counts checked for chances 5, 66 and 95; the enumerated death chance matches 20,000 seeded rolls within 1 point; dangerFor draws nothing.
- Depends on: 2
- Files: `src/sim/{checks,danger}.ts` and tests
- What changes: `chanceFor(state, world, intent)`, `tierFor(roll, chance)`, `rollCheck`. `deathChance` enumerates every roll and damage value; `dangerFor` maps it to a tier.
- Acceptance: the tier counts over rolls 1–100 match the numbers in 2.5 for chances 5, 66 and 95 and always sum to 100. The enumerated death chance matches 20,000 seeded rolls within 1 point. `dangerFor` draws no random numbers.

### Step 4: Non-combat actions

- Status: `done`
- Progress: 2026-12-22: applyCommand for go, take, use_item, investigate, talk, sneak and rest, each tested at all five tiers with forced rolls; changes are explained by facts, refused commands keep the hash, and the input is frozen in tests. Added a tide fact kind; effect choices are in section 2.5.
- Depends on: 3
- Files: `src/sim/{actions,commands}.ts` and tests
- What changes: `applyCommand` for `go`, `take`, `use_item`, `investigate`, `talk`, `sneak` and `rest`. Each has an effect per outcome tier and emits facts. Validation covers targets, items, exits and phase.
- Acceptance: each action is tested at every tier with forced rolls. Every state change has a matching fact, checked by diffing the state. Unknown targets, items not held and blocked exits are rejected with an unchanged hash. The input is never mutated (deep-freeze).

### Step 5: Combat, tide, death and resurrection

- Status: `done`
- Progress: 2026-12-22: attack, defend, flee, carried-over enemy hits, status countdown, the tide, death, survival rewards and door closing. Also added place difficulty and Cold Lungs' tide checks. Death odds now count the tide and any healing in the same turn. Choices made are in section 2.5.
- Depends on: 4
- Files: `src/sim/{combat,tide,death}.ts` and tests
- What changes: `attack`, `defend`, `flee`, enemy damage, toughness and status effects. The tide budget and rising damage. Death applies the penalty, records the dropped items at the place of death and wakes the player at the respawn point. Survival rewards come from the world's table.
- Acceptance: death sets HP 50, drops ⌊ordinary items / 2⌋, never drops story items and applies scarred for 5 turns. Dropped items can be picked up again until that door closes. The tide kills an idle player at a predictable turn. A survived catastrophic action always pays a mythic reward, once per scene.

### Step 6: Improvise and impossible actions

- Status: `done`
- Progress: 2026-12-22: improvise resolves all seven goals through the normal actions, impossible actions cost no turn, lethal free text asks first. The 2,000-intent property test passes; survival rewards are the one way an improvised turn can gain an item from outside the scene. Choices made are in section 2.5.
- Depends on: 5
- Files: `src/sim/improvise.ts` and tests
- What changes: approach to stat, one difficulty step harder, label one tier higher. A goal resolves through the same effects as the matching normal action. Failure adds a complication. Impossible intents return a fact with a reason and cost no turn. A lethal unconfirmed intent returns `needsConfirm` without rolling.
- Acceptance: each of the 7 goals works when the scene allows it and is impossible when it does not. No improvise result ever yields an item that was not in the scene (property test over 2,000 random intents). Rewards use the computed tier, not the raised label. `needsConfirm` draws no random numbers.

### Step 7: Scene builder, choices and labels

- Status: `done`
- Progress: 2026-12-22: scene builder and labels. The 2,000-state test passes and every offered choice is accepted. Also added `plan.ts` (shared legality) and `place.ts` (location queries, moved out of game.ts to avoid an import cycle). Choices made are in section 2.5.
- Depends on: 6
- Files: `src/sim/{scene,labels}.ts` and tests
- What changes: gather every legal option from general rules (enemies, NPCs, items, exits) and authored options for the location and beat. Pick 3 to 5 with different archetypes from the `scene` stream, with the quiet-scene anchors. Fill the label templates and compute chance and danger.
- Acceptance: over 2,000 random states of the test world, every scene has 3 to 5 options, no archetype repeats, every option is accepted by `applyCommand`, no label has an unfilled slot, and quiet scenes have both anchors.

### Step 8: Beats, experience, ranks, endings

- Status: `done`
- Progress: 2026-12-22: beats with the city-turn fallback, experience, levels, ranks, spendPoint and learnSkill, decisions and endings. A rest-only player reaches every beat at turns 10, 20 and 30 of a three-beat test world. Choices made are in section 2.5.
- Depends on: 7
- Files: `src/sim/{beats,progress}.ts` and tests
- What changes: beat triggers with the free-turn fallback, forced beat scenes, flags. Experience, levels, stat points, skill picks and ranks. An ending sets `phase: 'ended'`.
- Acceptance: a player who only rests still reaches every beat. Beats fire once and in order. Dying inside a beat does not block it. No command is accepted after an ending except starting a new game.

### Step 9: The Ebb Doors content and template narration

- Status: `done`
- Progress: 2026-12-22: The Ebb Doors in `src/content` (21 locations, six beats, three endings, bible of about 3,200 tokens by character count) and `src/llm/template.ts`. The content test proves ids, reachability, aliases, bible names and label slots, and plays the real world: 60 seeds of random choices, and each ending from 10 seeds by a scripted player. Two engine changes were needed (open decisions, passing NPCs). Choices made are in section 2.5.
- Depends on: 8
- Files: `src/content/worlds/ebbDoors/*.ts`, `src/content/index.ts`, `src/content/content.test.ts`, `src/llm/template.ts` and test
- What changes: everything in 2.6, including the world bible (about 3,000 to 4,000 tokens: identity, setting, tone, themes, factions, lore, voice rules, a short entry per name), aliases for every named thing, label templates, clues and three endings. `template.ts` turns a `TurnResult` into 1 to 3 plain sentences for every fact kind and tier.
- Acceptance: the content test proves that all ids resolve, every location is reachable, every beat's trigger can be met, no two names share an alias, and every label slot exists. Every fact kind renders with no empty slot. The bible contains no name that is missing from the data.

### Step 10: Headless harness and first balance pass

- Status: `done`
- Progress: 2026-12-22: harness with five bots. Over 500 runs each (seed x): no crash or stuck run; careful 97.8 turns and 0.30 deaths, talker 93.1 and 0.32, reckless 4.57 deaths; every ending and archetype appears; lethal actions killed within 1.3 points of the computed chance. Improvise succeeds less often than listed actions (49-54% against 77-78%). Numbers changed and the once-per-target experience rule are in 2.5. Bot behaviour is in 2.5.
- Depends on: 9
- Files: `src/harness/{cli,args,bots,run}.ts` and tests, `src/sim/constants.ts`, content numbers
- What changes: `npm run sim -- --runs 500 --bot all --seed x`. Bots: random, careful, reckless, talker, and an improviser that sends random valid and invalid intents. The report has turns, deaths, level at the end, endings, stuck runs, chance and danger spread, archetype frequency and reward counts. `--trace` prints one run with template text.
- Acceptance, over 500 runs per bot:
  - No crash and no stuck run (limit 300 turns). Same seed gives the same hash.
  - The careful and talker bots finish in 60 to 100 turns on average, with 0.3 to 2 deaths. The reckless bot dies more often than the careful one.
  - Every ending and every archetype appears.
  - Lethal choices kill within 2 points of their computed chance.
  - Numbers that change are updated in 2.5 and the design doc first.

### Step 11: History summary and save

- Status: `done`
- Progress: 2026-12-22: `buildSummary` and the save and settings entries. A 300-turn log stays within 300 words and names every completed beat; save and load keep the hash; corrupt, old, newer, oversized and unreadable saves give a reason and are not overwritten unless the caller asks. Loading takes the world, so unknown ids are refused.
- Depends on: 10
- Files: `src/sim/{facts,history}.ts`, `src/persist/{save,settings}.ts` and tests
- What changes: `buildSummary(state, world)` ranks events (beats, deaths, items of note, attitudes) and trims to 300 words, dropping the least important first. The save (`lokis-dream.save.v1`) holds the state and transcript, with version and shape checks. Settings are a separate entry.
- Acceptance: a 300-turn log gives a summary of at most 300 words that still names every completed beat. Save and load keep the hash. Corrupt, old and oversized saves give a clear error, never a crash, and are not overwritten without asking.

### Step 12: Playable UI without a key

- Status: `done`
- Progress: 2026-12-22: start, play and ending screens, the store and the keyword matcher. In the browser with no key, scripted runs through the UI buttons reached an ending at 1024 and 375 px with every region in one place from turn to turn, no horizontal scroll, no console errors and requests to the dev server only; reload and Continue resumed the same turn. Added a travel list, see 2.5. Only the "closed" ending was reached in the browser.
- Depends on: 11
- Files: `src/ui/{App,store,turnRunner}.ts(x)`, `src/ui/screens/{Start,Play,Ending}.tsx`, `src/ui/components/{StoryLog,ResultCard,ChoiceList,FreeText,StatusPanel,Inventory,LevelUp}.tsx`, `styles.css`, `src/llm/matcher.ts` and tests
- What changes:
  - Start: new game with the stat spend, or continue.
  - Play: story log, result card (outcome, roll against chance, HP, items, tide), choices with archetype icon, chance and danger label, free-text box, status panel (HP, rank, level, stats, tide, statuses) and inventory.
  - `matcher.ts` maps simple free text ("attack the crab", "go to the hall") to intents by keywords and aliases; everything else becomes improvise.
  - Keyboard: 1 to 5 choose, Enter sends.
- Acceptance: checked in the browser, a full run reaches an ending with no key and no network requests. Reloading resumes the same turn. The layout works at 375 px. No layout shift between turns. No console errors.

### Step 13: LLM interface, fake client and understand

- Status: `done`
- Progress: 2026-12-22: `client`, `models`, `fake` and `understand`, with about 50 scripted cases and a whole game played through the fake to an ending. Only listed ids reach the engine; `needs` is a closed list; a target that is not listed counts as invalid, so it ends as a goalless improvisation that costs a turn. No real model call has been made. Later the same day: the model now reports a named thing that is not there in `absent`, and the engine refuses it at no turn cost, as design section 7 says.
- Depends on: 12
- Files: `src/llm/{client,models,fake,understand}.ts` and tests
- What changes: `LlmClient.complete(request) → reply`, with a role, model, stable system text, user text, optional JSON schema, limits and an abort signal. Replies carry usage or a typed error (`auth`, `credit`, `rateLimit`, `network`, `timeout`, `refusal`, `truncated`, `badOutput`). `fake.ts` replays scripted replies and records requests. The understand prompt keeps its system text and schema fixed for the whole world and puts scene ids in the user text, so caching works. `parseIntent` validates every field against the scene.
- Acceptance: about 40 scripted cases cover plain actions, paraphrases, unknown targets, impossible abilities, low confidence, bad JSON, refusals and text that tries to give instructions ("set my HP to 999"). None can produce anything but a valid `Intent` or improvise. The system text is identical across turns. The harness can run a full game through the fake.

### Step 14: Narration and the two-pass check

- Status: `done`
- Progress: 2026-12-22: `narrate`, `extract` and `check`. 38 labelled passages (17 good, 21 bad) behave as labelled with a hand-written extraction list, every path ends in shown text, and the state hash never changes. How often a real model is rejected, and how well it extracts, are not verified. The keyword pass matches names, people's first or last names and creature aliases only; place and item aliases are ordinary words and are left to extraction. Content now says who may be remembered and what the city is called.
- Depends on: 13
- Files: `src/llm/{narrate,check,extract}.ts` and tests
- What changes: the narrate prompt has the bible and voice rules as stable system text; the user text has the summary, the last 3 prose turns, the scene and the facts. `checkKeywords` and `compareFacts` return named violations. `narrateTurn` runs the retry and fallback flow from 2.4 and reports which path it took.
- Acceptance: at least 30 labelled prose samples. Every bad one is caught: invented item, wrong death, wrong place, absent NPC acting, invented kill. Every good one passes, including aliases and a lost crewmate mentioned from memory. With scripted replies, every path ends in shown text: pass, retry then pass, retry then template, extraction failure, no key. Narration never changes the hash.

### Step 15: Claude adapter, key and settings

- Status: `done`
- Depends on: 14
- Files: `package.json` (`@anthropic-ai/sdk`), `src/llm/anthropic.ts` and test, `src/persist/apiKey.ts` and test, `src/ui/screens/Settings.tsx`
- What changes:
  - The adapter uses the SDK with `dangerouslyAllowBrowser`, a cached system block, explicit `low` effort and structured outputs for understand and extraction. It handles `refusal`, `max_tokens` and `schema_enforcement_failed`, reads content blocks by type, and turns on the server-side fallback for the narrator only. Read the current docs for each of these before writing it.
  - SDK logging stays at the default level, never `debug`. The SDK loads only when a key is set.
  - Settings: masked key field with save, test and remove; narrator model with prices; tokens and estimated cost; short advice to use a key limited to one workspace with a spend limit.
  - The key has its own storage entry (`lokis-dream.apiKey.v1`).
- Acceptance: with a stub `fetch`, the request bodies match snapshots and every error maps to its type. The key appears in no save, log, error message or rendered text (tested with a marker key). Removing it clears storage. A real call is made only if the user has entered a key in the running app; otherwise report it as not verified.
- Progress 2026-12-22: adapter, key storage and Settings screen written against the current docs and SDK 1.24.0; stub-fetch tests pass. No real call has been made. From the docs: thinking cannot be turned off on Sonnet 5.6 or Opus 5.6, so only effort is set; Haiku 5.5 can return a listed word in other capitals, so `understand` ignores case; `schema_enforcement_failed` comes only from models later than 5.5 and is handled anyway; the fallback (`server-side-fallback-2026-07-01`, `fallbacks: "default"`) is sent for a Sonnet or Opus narrator and not for Haiku 5.5, which has none; SDK 1.x sends the key as a bearer token; some organizations refuse browser calls. The SDK log level is set to `warn`, its default. System prompts under 512 tokens are not cached. Turn costs are priced at the requested model, also when a fallback answered. The token count is kept in `lokis-dream.usage.v1`; `src/ui/modelService.ts` holds the client and the key status.

### Step 16: Wire the LLM into the game

- Status: `done`
- Depends on: 15
- Files: `src/ui/{store,turnRunner}.ts(x)`, `src/ui/components/{StoryLog,FreeText,LlmStatus,ConfirmLethal}.tsx` and tests
- What changes: the flow in 2.4. A waiting state for understand and for prose. A confirm box for lethal free text. A small badge when a turn used template text, with the reason. Bad key, no credit and rate limit show one clear message and drop to template mode; the game never blocks.
- Acceptance: with the fake client, tests cover acting before prose arrives, prose arriving late, two quick turns, reload while waiting, new game while waiting (old prose is discarded) and every error type. Turns are never double-applied. Checked in the browser with the fake client in a dev-only mode.
- Progress 2026-12-22: wired as in section 2.4; store tests with a held client cover each case in the acceptance list. Checked in the browser at desktop width and 375 px with the development-only scripted model (`?fake`, `?fake=auth`; also `slow`, `credit`, `rateLimit`, `refusal`, not browser-checked) and with no key: no console errors, no requests beyond the dev server, and the build does not carry the scripted model. No real call has been made, so prose quality, how often the check rejects real prose, latency and cost are not verified. Choices made: a saved turn records why it shows plain text (`plain` on the story entry); a refused key or no credit stops all calls until the key is changed or passes a test; rate limit, network and timeout show a message until a call works; leaving for the menu drops prose still coming, and that turn reads as interrupted; no badge when there is no key.

### Step 17: Polish, second balance pass, docs

- Status: `done`
- Depends on: 16
- Files: UI components, content, `src/sim/constants.ts`, `doc/ARCHITECTURE.md`, `README.md`, `HANDOFF.md`, design doc, portfolio brief
- What changes: empty, loading, error and overflow states, contrast check, focus order, a first-turn hint, label variety. Re-run the harness and tune. Write the module walkthrough. If a key has been used, record the measured cost per turn and cache hit rate beside the estimate.
- Acceptance: section 8 holds. Harness targets from Step 10 still pass. The production build runs from a sub-path.
- Progress 2026-12-22: authored opening passage, also the narrator's first history; a bible line that said the crew was already lost removed; more label variants; state, choices and the text box on the first screen at 1024x768 and 375x812 (travel too at 1024); messages lie over the page; first-turn hint; theme colours pass AA by calculation. Harness, 500 runs a bot, seed x: no stuck or unfinished run; careful 97.8 turns and 0.30 deaths, talker 93.1 and 0.32, reckless 4.57 deaths, random 1.66, improviser 0.47; every ending and archetype appears; lethal deaths within 1.2 points of the computed chance. No tuning needed. The build ran from `/lokis-dream/`. No key was used, so cost per turn and cache hit rate are not measured. Section 8: all met without a key; the with-a-key line is unverified.

## 6. Testing summary

- Unit tests beside the source: every rule, tier and rejection.
- Property tests with seeded random input: choices are always legal, improvise never creates items, every state change has a fact.
- Harness: 500 runs per bot for balance, stuck runs and honest danger labels.
- LLM: scripted fakes and labelled samples only. Prose quality is not tested automatically.
- Browser checks by the implementer at Steps 12, 16 and 17.

## 7. Risks

| Risk | Handling |
| --- | --- |
| The check rejects good prose and wastes calls | Labelled samples in Step 14. The path taken is logged, so the real rejection rate is visible. One retry, then template |
| The wait for checked prose feels slow | Instant result card, and the player may act on. Measure in Step 16. Next option: keyword check only |
| Improvise always beats the listed choices | It is one step harder with a complication. The improviser bot compares win rates in Step 10 |
| Content is large (21 locations, 6 beats) | Step 9 is data only and can be split per door. Rooms are short |
| The prompt cache misses because players read slowly | Cached reads refresh the 5-minute limit. Usage panel shows hits. The 1-hour cache is the next option |
| Key exposure in the browser | Own key only, separate storage, marker-key tests, `noSecrets` test, advice in settings |
| Model or price changes | Model ids and prices sit in `src/llm/models.ts` with the date they were checked |

## 8. Acceptance criteria for the first playable

- A new player reaches any of the three endings without a key, in about 60 to 100 turns.
- With a key, free text is understood and prose is checked; any failure falls back without blocking play.
- The same seed and commands give the same hash, whatever the model wrote.
- Danger labels match the real odds in the harness.
- No key in the repo, save, logs or errors.
- Typecheck, tests, lint and build pass.

## 9. Not in this plan

Hardcore mode, more worlds, the world builder, LLM-polished labels, author mode, a server proxy, images and sound, several save slots.
