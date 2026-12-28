# Plan: rule fixes and The Embered Spire

Date: 2026-12-28. Base: `origin/main` bd4e700. The phone-layout commit has already landed, so `src/ui` is free.
Save as `D:\Coding\project\Loki-s-Dream\doc\plans\2026-12-28-rule-fixes-and-embered-spire.md` in the first commit.

**Goal.** Close the two dive skips and make sneaking dangerous. Then add The Embered Spire, unselectable until it is complete.

## 0. Questions for the user (defaults let work continue)

| # | Question | Default |
| --- | --- | --- |
| Q1 | **The 60-100 turn target cannot be kept once both fixes are in.** Raise the ceiling? | Raise to 60-120 for careful and talker. Deaths stay 0.3-2 |
| Q2 | One save slot (accepted default D5) means starting the Spire erases the Ebb Doors game | One slot per world. The current key stays the Ebb Doors slot |
| Q3 | Waiting 10 city turns still fires beat 5, so the Lantern Door and the Ness decision can also be skipped | Leave it. It was not asked for, and the endings have text for it |
| Q4 | Is the Spire story in B3 acceptable? | Yes, as written. It keeps the setting from your own first version |

**[CONFIRMED] rule touched:** design section 11 says the first beat is the only one that waits. A1 makes beat 3 wait too. The user asked for this skip to be closed. Record it with the date.

### Evidence for Q1
I patched the rules in memory and changed no files. There were 80-90 runs per row on seed x, not 500, so treat these as estimates.

| Variant | Careful turns / deaths | Talker turns / deaths | Always-sneaks turns / deaths |
| --- | --- | --- | --- |
| Today | 98.1 / 0.41 | 95.2 / 0.36 | 65.3 / 0.04 |
| Skips closed only | 99.5 / 0.26 | not run | not run |
| Both fixes, bots unchanged | 133.7 / 2.30 | 143.4 / 2.04 | 73.0 / 0.89 |
| Both, new retreat policy, same enemies | 114.4 / 0.64 | 125.6 / 0.71 | not run |
| **Chosen: also toughness 2/1/1** | **102.6 / 0.39** | **about 112 / 0.3** (nearest variant run) | about 0.5-0.9 deaths |

- Today's talker met the ceiling only by skipping: 0 of 80 runs entered the Wrongway Door.
- The turn ceiling is what breaks, not the 0.30 death floor.
- Settings that brought careful under 100 turns pushed its deaths below 0.3 (0.13-0.26). None got talker under 100.
- Shorter exits and more rest healing barely helped.

Decided 2026-12-28: the user asked for all of it, so work follows the defaults above. The user can change any of them.

## 1. Rules for every step

- Work in a fresh worktree from `origin/main`, with `npm ci`.
- Before each commit, run typecheck, tests, lint and build. Then rebase, commit and push. One commit per step. Every push deploys.
- Set each step's Status and add a dated Progress line.
- "Hash-neutral" means `playRun(bot, 'test-1').hash` still gives:

| careful | talker | reckless | random | improviser |
| --- | --- | --- | --- | --- |
| 9448397c53cf0bba | 5971c0f10e0ef0a2 | 3143b2b78d2195f7 | fbfae263cc278a70 | 20c318f3bd4ba2fa |

After A3 changes the rules, record new hashes in the plan. B1, B2 and B4 must keep those.

New hashes after Part A (2026-12-28), `playRun(bot, 'test-1').hash`:

| careful | talker | reckless | random | improviser | sneaker |
| --- | --- | --- | --- | --- | --- |
| 9717e1a7b7916f0d | b140e1ff70408bf5 | befe3b7f9e1635cc | 8191f29662da6362 | a55e066945c4aeed | 4a6faf4eb9bec4de |

## 2. Part A: rule fixes (no `src/ui` files)

### A0. Old-save fixtures and world-neutral bots
Status: `done`

Progress 2026-12-28: eight fixtures written by the unchanged rules, bots made world-neutral, hashes unchanged.

**Files:** `tests/oldSaves.test.ts`, `tests/fixtures/*.json`, `src/harness/bots.ts`, `src/harness/run.ts`

1. **Before any rule change**, generate Ebb Doors saves with `serializeSave`:
   - turn 0
   - beat index 2 on the Flats, with `wrongPorch` among the exits
   - beat index 2 inside `wrongKeys`
   - beat index 3 or more, with the Toll Door never entered
   - one hit left on each of `undertow`, `lamplessDiver` and `bellWraith`
   - an ended game
2. The test loads each with `parseSave`, plays 30 offered choices (retrying another if one is refused), then serializes and loads again.
3. In `bots.ts`, replace `memory.side` and `memory.ness` with `wants: string[]`:
   - Group options that have `setsFlag` by the set of `setsFlag` plus `excludes`, in `world.options` order.
   - Pick one flag per group. Draw only when a group has more than one. Draw `ending` last.
   - `storyGoal` returns the first owed `wants` entry, then the next beat's place, then the ending's.
4. Replace the hard-coded `'flats'` retreat with the nearest `zone: 'city'` place found by `routes`.
5. In `formatReport`, replace "of 5" with the world's door count.

**Done when:** hash-neutral, and every fixture loads.

### A1. Close the skips
Status: `done`. Depends on A0.

Progress 2026-12-28: the debt job is a required choice and beat 3 waits. In 40 runs per bot no run was stuck and every finished run entered both doors (one random run was unfinished at 300 turns). The old saves play on.

**Design:** the Toll Door job becomes a required authored choice that opens the Wrongway Door, and the Wrongway beat waits for its dive. Beat 2 already says you work off the debt, so this makes the story true with existing mechanisms and no engine change.

**Files:** `doc/GAME_DESIGN.md` (first), `src/content/worlds/ebbDoors/{beats,locations,options}.ts`, `src/content/content.test.ts`, `src/harness/bots.ts`

1. `locations.ts`: on the Flats, change the Wrongway exit to `after('debt:worked', 'wrongPorch')`. The Toll Arch exit stays on `debt:owed`.
2. `beats.ts`: add `waits: true` to `cityDoor`.
3. `options.ts`: put this first in the list:
   ```ts
   option('workDebt', 'tollStrong', 'strategic', { action: 'go', target: 'tollGallery' },
     'Haul the office’s chests out and work off the debt', { beat: 'theDebt', setsFlag: 'debt:worked' }),
   ```
   `go` always succeeds, so it cannot fail. It stays on offer until taken.
4. Story text in `beats.ts`:
   - `theDebt`: "the Licensing Office lays the loss on you, and the Toll Door is where you start working off the debt alone"
   - decision `debt:worked`: "the first of the debt is worked off in chests, and the office licenses you for the Wrongway Door". Do not say the debt is paid: two endings settle it later.
5. `bots.ts`: remove `job()`. `wants` now covers it.
6. `content.test.ts`:
   - Reachability also collects flags from options whose place is reachable and whose beat has fired.
   - `playTo` goes to an open single-option decision before the next beat.
   - New test: resting 60 turns in the city after the debt beat never fires `cityDoor` or opens `wrongPorch`.

**Done when:** every harness run that finishes has entered both doors, no bot is stuck, and the fixtures still play on.

### A2. Give sneaking real risk
Status: `done`. Depends on A1.

Progress 2026-12-28: a failed sneak past enemies is struck, toughness lowered, the old-save trap clamped, `sneaker` bot added. The old saves play on.

**Design:** a failed sneak past enemies is struck by the strongest one, at the full damage of a failed flee. A partial still slips by unhurt but raises the alarm. Sneak and flee stay different: a partial flee is hit, a partial sneak is not. Danger labels stay honest because the strike goes through the same odds code. No [CONFIRMED] rule changes.

**Files:** `doc/GAME_DESIGN.md` section 9 and the first-playable plan's section 2.5 (first), `src/sim/{constants,effects,combat,actions,assess,place}.ts` and tests, `ebbDoors/enemies.ts`, `src/harness/bots.ts`

1. `constants.ts`: `SNEAK_DAMAGE_PERCENT = 100` and `SNEAK_SPARED_TIERS: readonly Tier[] = ['partial']`.
2. `effects.ts`: `ActionRule.strike` may return `spares?: readonly Tier[]`. In `assess.ts`, a spared tier has zero strike damage.
3. `combat.ts`: export `strongest` and `strike`.
4. `actions.ts`, `sneak`:
   - `strike` returns null with no enemies, otherwise `{ enemy, percent, spares }`.
   - On failure or critical failure with an enemy present, deal the strike, then raise the alarm only if HP is above 0. With no enemies, behaviour is unchanged.
   - The existing critical-failure scrape stays.
5. `enemies.ts` toughness: `undertow` 3 to 2, `lamplessDiver` 2 to 1, `bellWraith` 2 to 1.
6. **Save trap.** A saved wound could leave an enemy standing with 0 hits, which the save check rejects as corrupt.
   - In `enemiesAt`, use `Math.max(1, toughness - hurt)`.
   - In `hit()`, cap `before` at `toughness - 1`.
   - The wounded fixtures from A0 prove it.
7. `bots.ts`, careful and talker in a fight:
   - Healing below 60 HP still comes first.
   - Attack if HP is 35 or more and the chance of dying is under `ACCEPTED_RISK = 0.15`.
   - Otherwise sneak onward if that is under 0.15.
   - Otherwise take the sneak or flee, over all exits, with the lowest `dying`. Never guard as a fallback: that loop is what killed the unchanged bot.
8. Add a `sneaker` bot: careful, but it always sneaks past enemies.
9. Tests:
   - `actions.test.ts`: sneak failure is damage then alarm; critical failure adds the scrape; partial and success deal none.
   - The enumerated death chance matches seeded rolls for sneak.
   - Improvise `pass` carries the same risk.

**Done when:** tests pass and the old saves play on.

### A3. Balance pass
Status: `done`. Depends on A2.

Progress 2026-12-28: 500 runs a bot, seed x. No stop condition was hit and no number was changed. One target was missed by one run: random run `x-164` was unfinished at 300 turns. It had fired every beat and ends at turn 330, so it is a long walk, not a soft-lock.

| Bot | Turns mean (min-max) | Deaths | Stuck / unfinished | Lethal: died / computed |
| --- | --- | ---: | --- | --- |
| careful | 99.6 (73-159) | 0.42 | 0 / 0 | 24.84% / 24.27% |
| talker | 110.7 (83-189) | 0.43 | 0 / 0 | 23.84% / 23.67% |
| sneaker | 68.2 (48-158) | 1.04 | 0 / 0 | 36.77% / 35.69% |
| random | 157.5 (72-300) | 2.48 | 0 / 1 | 39.69% / 39.76% |
| reckless | 82.6 (57-177) | 3.10 | 0 / 0 | 39.69% / 39.82% |
| improviser | 110.6 (79-200) | 0.51 | 0 / 0 | 29.87% / 29.84% |

Every ending and archetype appears, and every finished run entered all five doors. Reckless dies less than the estimate below (3.5-4.3) but still far more than careful.

Run `npm run sim -- --runs 500 --bot all --seed x` (about 15 minutes before the sixth bot).

| Bot | Expected move | Target |
| --- | --- | --- |
| careful | turns up; deaths near today's | 60-120 turns, 0.3-2 deaths |
| talker | turns up most (now dives the Wrongway Door) | same |
| sneaker | deaths 0.04 to about 0.5-0.9 | at least 0.3 deaths |
| random | about 143-160 turns, 1.8-2.6 deaths | none unfinished at 300 |
| reckless | about 3.5-4.3 deaths | more than careful |

- Also required: no stuck run, every ending and archetype appears, and lethal deaths stay within 2 points of the computed chance.
- If careful falls below 0.30 deaths, put `lamplessDiver` back to 2 first. If it goes above 120 turns, stop and report instead of inventing a new rule.
- Record results and new hashes. Update design sections 9 and 11, the README turn range and HANDOFF.

### Effect of Part A on a save in progress
No migration and no version change.

- A player at beat 3 or later is not blocked.
- A player at beat 2 must do the Toll Door job. If they already visited the Strongroom, they go back once.
- A saved screen may still list the Wrongway Porch. Choosing it is refused with a notice, costs no turn, and the next action rebuilds the list.
- One saved sneak choice may show its old, milder danger label until the next action.

## 3. Part B: The Embered Spire

**What exists:** design section 12 names it the first candidate. The setting is on tag `flutter-v1-final`, `lib/data/preset_worlds.dart` lines 67-126: an eight-tier city on Mount Vyrr, a sleeping god, ember marks, the Spire Council, the Cinder Guild, the Long Climb and the Cracked Lift. No existing work is named there.

**Approach:** keep the engine and state fields (`dive`, `tide`, `zone: 'city'`) so saves hold, and change only the words shown. The Spire's clock is **Breath**. Renaming the state fields was rejected because it would need a save migration for no gain.

### B1. Per-world words and world lists
Status: `done`. Depends on A3. Hash-neutral.

Progress 2026-12-28: words moved into each world's story, content types moved to `content/types.ts`, `worlds` and `drafts` exported. All six hashes unchanged, and the Ebb Doors lines for every tide, return, beat, decision, ending and clue fact are word for word the same.

**Files:** new `src/content/types.ts`; `src/content/index.ts`; `ebbDoors/{beats,story}.ts`; `src/llm/{template,check}.ts` and tests; `src/ui/components/{StatusPanel,ResultCard,LevelUp}.tsx`; `src/ui/screens/Play.tsx`

1. Move `EndingPart`, `StoryText` and `WorldContent` to `content/types.ts`. Delete `ebbDoors/story.ts`.
2. Add `words: WorldWords` to `StoryText`, so `renderTurn` callers do not change:
   ```ts
   interface WorldWords {
     tagline: string      // world picker
     clock: string        // 'Tide'
     clockLost: string    // 'the water gains on you by {turns}'
     clockWon: string     // 'you win back {turns} of tide'
     outOfClock: string   // 'out of tide'
     pulledBack: string   // 'your flame pulls you back to {place}'
     home: string         // 'the city'
   }
   ```
3. `template.ts` and the three components read these instead of literals. Ebb Doors output must be word for word the same.
4. `check.ts`: add "suffocate", "burn to death" and "choke to death" to `DIES`, with samples.
5. `index.ts` exports `worlds` (selectable: Ebb Doors only) and `drafts` (empty).

### B2. Save slot per world and the world picker
Status: `done`. Depends on B1.

Progress 2026-12-28: a save key per world (the Ebb Doors keeps `lokis-dream.save.v1`), a radio-card world picker shown only with two or more worlds, and `?drafts` in development. Browser-checked at 1024 and 375 px with a temporary second world.

**Files:** `src/persist/save.ts` and test; `src/ui/{store.ts,App.tsx,screens/Start.tsx,styles.css}` and store tests; the save line in `CLAUDE.md`

1. `saveKey(worldId)` returns `lokis-dream.save.v1` for `ebbDoors` and `lokis-dream.save.v1.<worldId>` for others. `loadSave` and `writeSave` use `world.id`. The format and version stay the same, so the current save is read as it is.
2. `createStore(worlds, storage, newSeed, model)`:
   - The snapshot has `content` (the active world) and `saved: Record<worldId, LoadResult | null>`.
   - `continueGame(worldId)` and `newGame(worldId, stats, replace)`.
   - Capture `content` in each narration job, so late prose uses its own world.
3. `Start.tsx`:
   - A radio-card group, one card per world: name, tagline, and saved status as values (turn, level, place or ending).
   - The saved-game and new-game panels act on the chosen world. The replace dialog names it.
   - Preselect the world with a game in progress, otherwise the first.
   - With one world, hide the group. The live screen then looks as it does today.
4. In development only, `?drafts` adds `drafts` to the list.

**Done when:**
- Store tests cover two worlds with independent saves, a new game in one leaving the other's bytes unchanged, and a damaged save in one not blocking the other. Use a second test content built from `ebbDoors` with another id.
- Browser-checked at 1024 and 375 px, by keyboard, with no console errors.

### B3. Spire data
Status: `done`. Depends on B1. Not exported yet.

Progress 2026-12-28: design 12.2 and the Spire data written, with 29 clues and every place reachable. A web search of the invented names found no clash, so none was renamed.

**Files:** design section 12.2 (first); `src/content/worlds/emberedSpire/{locations,npcs,items,enemies,options,beats,templates}.ts`; `emberedSpire.test.ts` (ids and reachability)

**Premise.** You carry an ember mark: what Vyrr has marked, the mountain does not let die. Your brother Ilven, a lift rigger, went up and never came back. He is not lost. He is cutting the fissures that will wake the god.

**City** (rest and beat fallback work as in the Ebb Doors)

| id | Name | Exits | NPC | Items |
| --- | --- | --- | --- | --- |
| liftAlcove (start) | the Lift Alcove | ashfields, emberShrine, brassworks, shaftLip | none | ropeLadder |
| ashfields | the Ashfields | liftAlcove | lasker | burnBalm |
| emberShrine (respawn) | the Ember Shrine | liftAlcove, brassworks | quill; ilven once `ilven:down` | none |
| brassworks | the Brassworks | liftAlcove, emberShrine, sootMarket; furnaceMouth after `mark:claimed`; hangingCathedral after `pass:earned` | dagny | guildToken |
| sootMarket | the Soot Market | brassworks; smugglersChimney after `side:climb` | fennick | firestriker |
| hangingCathedral | the Hanging Cathedral | brassworks, pipeLoft; councilSteps after `side:council`; rimGate after `ilven:down`; rimGate after `ilven:climbing` (two entries) | orsa | councilWrit |

**Gates** (`DoorDef`; `tide` is breath)

| Gate | Breath | Rooms: id, name, difficulty, enemy, items |
| --- | ---: | --- |
| crackedShaft, the Cracked Shaft | 16 | shaftLip the Broken Cage, feltShoes · shaftRun the Counterweight Run, cinderRat, hookBar · shaftFoot the Shaft Foot |
| deadFurnace, the Dead Furnace | 14 | furnaceMouth the Cold Hearth, cinderRat · bellowsHall the Bellows Hall, slagHound, airFlask · pilotChamber the Pilot Chamber, hard, burnBalm |
| choirVents, the Choir Vents | 14 | pipeLoft the Pipe Loft, hard, sootWight · reedRoom the Reed Room, hard, glassAdder, coldKey · freshCut the Fresh Cut, hard, cutCord |
| ashenStair, the Ashen Stair | 12 | councilSteps the Penitent Steps, hard, choirHusk, burnBalm · smugglersChimney the Smugglers' Chimney, hard, glassAdder, burnBalm · windingHall the Winding Hall, extreme, ashenWarden · engineLoft the Waking Engine, hard, npc ilven until either `ilven:` flag |
| theMouth, the Mouth | 14 | rimGate the Rim Gate, extreme, ashenWarden, airFlask · glassField the Glass Field, extreme, crownfire · sleepersEye the Sleeper's Eye, hard |

- Rooms link in a line, and first rooms lead back to the city place that opens them.
- Exception: `windingHall` exits are engineLoft (open), councilSteps after `side:council`, and smugglersChimney after `side:climb`. Your side picks your way up.

**Beats**

| id | Trigger | Sets | Notes |
| --- | --- | --- | --- |
| theFall | shaftFoot | fall:survived | waits |
| theClaim | brassworks + fall:survived | mark:claimed | closes crackedShaft |
| theHands | freshCut + mark:claimed | fissure:seen | waits |
| theTrial | hangingCathedral + fissure:seen | trial:open | |
| theBrother | engineLoft + trial:open | ilven:found | waits |
| theSleeper | sleepersEye + ilven:found | eye:reached | |

**Options** (decisions within a pair exclude each other)

| id | Place | Archetype, action | Result |
| --- | --- | --- | --- |
| relight | pilotChamber | strategic, go bellowsHall | `pass:earned`, beat theClaim |
| sideCouncil | hangingCathedral | diplomatic, persuade orsa | `side:council`, beat theTrial |
| sideClimb | sootMarket | diplomatic, persuade fennick | `side:climb`, beat theTrial |
| bringDown | engineLoft | gambit, improvise finesse | `ilven:down`, beat theBrother |
| letClimb | engineLoft | diplomatic, persuade ilven | `ilven:climbing`, beat theBrother |
| lull | sleepersEye | cautious, rest | ending `asleep`, Sung to sleep |
| wake | sleepersEye | exploratory, go glassField | ending `awake`, Let it wake |
| dream | sleepersEye | gambit, improvise cunning | ending `dreamer`, Taken up the dream |

Add four damage gambits (60-90), one each on slagHound, sootWight, choirHusk and crownfire.

**People** (attitude): Orsa Kell, High Cantor of the Council (0) · Dagny Orr, forewoman of the Cinder Guild (0) · Fennick Moll, smuggler who carries word for the Long Climb (0) · Quill, shrine keeper (1) · Hob Lasker, ash sower (-1) · Ilven Rask, your brother (2). Give each a clue.

**Enemies** (threat/toughness): cinder rat 1/1, slag hound 2/1, soot wight 2/1, glass adder 3/1, choir husk 3/1, ashen warden 4/1, Crownfire 5/2.

**Items**
- Start: climbersKnife (attack), ilvensHook (story).
- Gear: hookBar (take), airFlask (+2 breath), firestriker (investigate), burnBalm (+30 HP), ropeLadder (flee), feltShoes (sneak), councilWrit (talk), guildToken (talk).
- Story: coldKey, cutCord.
- Mythic: Vyrrglass (investigate, flee, sneak), Quiet Bell (attack, talk, defend).
- Modest rewards: burnBalm, airFlask, firestriker.

**Skills:** Forge Arm (attack), Ash Walk (sneak), Tier Tongue (talk), Cinder Sight (investigate), Sure Hands (take, use item), Slow Breath (flee, `duringTide`).
**Ranks** at 1/3/5/7/9: Ash, Spark, Coal, Brand, Beacon.

**Clues:** about 30, two per city place and one or two per room, each reading on from "you learn that". They must build this chain:
1. The lift cable was cut, not worn.
2. The Council has counted marked climbers for years and sends them to the vents.
3. The fissures are cut by hand, with a rigger's knots.
4. The knots are Ilven's.
5. The marked are what keeps the god asleep.
6. The god is dreaming the city, and either answer costs someone.

**Done when:** ids resolve, every place is reachable using beat and option flags, and every place has an unguarded exit.

### B4. Spire words and bible
Status: `done`. Depends on B3.

Progress 2026-12-28: story, bible and world written, listed in `drafts`. The shared content suite passes for both worlds, including 60 random seeds and each ending from 10 seeds. The bible's proper-name test now trims a possessive from the data's names too, for "the Sleeper's Eye" and "the Smugglers' Chimney".

**Files:** `emberedSpire/{story,bible,index}.ts`, `src/content/index.ts` (add to `drafts`), `src/content/content.test.ts`

1. **Opening (use as written):** "The Embered Spire climbs the flank of Mount Vyrr in eight tiers, and the mountain under it is asleep. You were born with an ember mark, and what the mountain marks it does not let die. Your brother Ilven went up to rig the lifts and stopped sending word. You are in the Lift Alcove on the third tier, with his hook in your belt. The only way he could have gone is the Cracked Shaft."
2. **Beat lines**
   - theFall: "the lift is down behind you, and its cable was cut"
   - theClaim: "the Council claims every marked climber, and the Dead Furnace must burn before the way up opens to you"
   - theHands: "you now know the fissures are being cut by hand"
   - theTrial: "the Council and the Long Climb both want your word on who is breaking the mountain"
   - theBrother: "Ilven is alive, and it is he who is waking the mountain"
   - theSleeper: "the god is under your hand, and what becomes of its sleep is yours to settle"
3. **Decision lines**
   - pass:earned: "the furnace burns again, and the Cinder Guild passes you up to the Hanging Cathedral"
   - side:council: "you have given your word to Orsa Kell"
   - side:climb: "you have given your word to the Long Climb"
   - ilven:down: "you bring Ilven down off his ropes"
   - ilven:climbing: "you leave Ilven to his climb"
4. **Words:** clock "Breath"; "the bad air costs you {turns} of breath"; "you win back {turns} of breath"; "out of breath"; "your mark drags you back to {place}"; home "the Spire".
5. **Endings:** an opening sentence plus two parts (side, Ilven), each with an `otherwise`. The costs:
   - asleep: the city is safe and the marked go on paying
   - awake: the mountain rises, the tiers empty, the paying stops
   - dreamer: you hold the dream, and the city is as kind as you are
6. **Bible:** 12,000-16,000 characters, same headings as the Ebb Doors bible, one entry per named thing. Tone grim but humane; themes faith, sacrifice, an indifferent god. Copy the Voice rules, changing only the world-specific words. State that who cuts the fissures is never said unless the turn's facts say it.
7. **Other fields:** factions Spire Council, Cinder Guild, Long Climb, Vyrr, Mount Vyrr, Embered Spire. `remembered: ['ilven']`. `cityNames: ['the Spire', 'the city', 'the tiers']`.
8. **`content.test.ts`:** run the shared tests over `[...worlds, ...drafts]`, with a small per-world table for room counts per gate, ending option ids and decision places.

**Done when:** the shared suite passes for both worlds, including 60 random seeds and each ending from 10 seeds.

### B5. Harness for any world, and Spire balance
Status: `done`. Depends on B4.

Progress 2026-12-28: `--world` added, the scripted-model game runs on both worlds, and 500 runs a bot on the Spire (seed x) needed no tuning. No stop condition was hit and no number was changed. One target was missed: three random runs (`x-126`, `x-227`, `x-295`) were unfinished at 300 turns. Each had fired all six beats and ends by turn 330, so they are long walks, not soft-locks. All six Ebb Doors hashes are unchanged.

| Spire bot | Turns mean (min-max) | Deaths | Stuck / unfinished | Lethal: died / computed |
| --- | --- | ---: | --- | --- |
| careful | 94.2 (66-175) | 0.50 | 0 / 0 | 28.01% / 26.77% |
| talker | 103.0 (71-183) | 0.49 | 0 / 0 | 28.61% / 27.42% |
| sneaker | 62.8 (43-138) | 0.84 | 0 / 0 | 33.69% / 34.91% |
| random | 141.1 (66-300) | 2.60 | 0 / 3 | 41.34% / 40.78% |
| reckless | 78.4 (51-166) | 3.03 | 0 / 0 | 41.69% / 41.16% |
| improviser | 106.3 (71-176) | 0.58 | 0 / 0 | 30.87% / 30.46% |

Every ending appears for every bot, and every run entered all five gates.

**Files:** `src/harness/{args,cli,run}.ts` and tests, `src/harness/llm.test.ts`, Spire numbers only

- Add `--world <id>`, default `ebbDoors`, looked up in `worlds` and `drafts`. Pass it through `runBatch`.
- Run the scripted-model game on both worlds.
- Run 500 per bot on the Spire against the A3 targets. Tune only Spire data. If an engine constant seems wrong, stop and report.
- Confirm Ebb Doors hashes are unchanged.

### B6. Release
Status: `done`. Depends on B2 and B5.

Progress 2026-12-28: with `?drafts`, three full Spire runs were played through the screens by a script (careful bot, choices and typed text), one for each ending, one of them at 375 px and two at 1024, with a reload and Continue in one; an old Ebb Doors save (`flatsBeforeWrongway`) continued. No console errors, sideways overflow or refused input. The Spire is now in `worlds`. Fixed on the way: the fact reader's prompt named gulls in every world (now a per-world word), and a damaged save's reason could say "tide". All six Ebb Doors hashes are unchanged.

**Files:** `src/content/index.ts`, `README.md`, `HANDOFF.md`, `doc/ARCHITECTURE.md`, `CLAUDE.md`, design doc, `..\docs\ideas\lokis-dream.md` and its `README.md`

1. Check with `?drafts` first: one full Spire run in the browser at 1024 and 375 px, all three endings by script, reload and Continue, and an old Ebb Doors save still continuing.
2. Move the Spire from `drafts` to `worlds`. This is the only step that makes it selectable.
3. Update the docs, including the "not deployed" lines in the portfolio brief.

## 4. Parallel work

| Order | Track 1 (the only one in `src/sim` or `src/content`) | Track 2 |
| --- | --- | --- |
| 1 | A0, A1, A2, A3, B1 in order | nothing worth a cold start |
| 2 | B3, B4, B5 | **B2** (persist and UI only) |
| 3 | B6, after both | |

B2 beside B3-B5 is the one good parallel slot. Each uses its own worktree and rebases before pushing.

## 5. Risks

- My A2 numbers come from a patched copy of the rules and bots. The 500-run pass in A3 decides.
- The Spire has one more room than the Ebb Doors, a longer walk between tiers and two locked climbs, so its turn count may start high. Tune breath, toughness and place difficulty first.
- Real-model prose, the check's rejection rate and cost are unmeasured for both worlds.
- `bringDown` and `letClimb` can fail and be retried while breath runs out. Watch deaths at the Waking Engine in B5.

## 6. Optional follow-ups (not in the steps)

Progress 2026-12-28: the user approved all three and they are done, which replaces the default for Q3. Beat 5 of The Ebb Doors waits (the Spire had no such skip). 500 runs a bot on seed x met the targets as before: careful 99.8 turns and 0.42 deaths, talker 110.7 and 0.41, one random run unfinished at 300. The Spire's table is unchanged.

New Ebb Doors hashes, `playRun(bot, 'test-1').hash`:

| careful | talker | reckless | random | improviser | sneaker |
| --- | --- | --- | --- | --- | --- |
| 9717e1a7b7916f0d | af21412f920a6993 | 627c1d74a48b3dca | 19b3e02bc25f150f | a55e066945c4aeed | 4a6faf4eb9bec4de |

- Make beat 5 wait for the Lantern Door (Q3).
- Recompute saved choice labels on load, so a rule change never shows an old danger label.
- Show why a way is locked, for example "The Wrongway Door: work off the debt first".
