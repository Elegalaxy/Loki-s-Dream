# Plan: The Hush at Wellpoint

Date: 2026-12-29. Base: `origin/main` 9f25207. Template: `2026-12-28-threadcaller-station.md` ("the Station plan"), which follows part B of `2026-12-28-rule-fixes-and-embered-spire.md` ("the Spire plan"). The Spire plan's section 1 rules apply to every step here. **This file spoils the story.**

**Goal.** Add a fourth preset world, The Hush at Wellpoint, from the first version's setting. It stays in `drafts` until C6.

**Approach.** Content only, on the engine as it is. The gate budgets and enemy ladder match the Station's. The shape differs: the town is one long street from the sea to the cliff, the gates hang off it at both ends, one passage joins two gates underground, and the last gate opens back where the story started. The clock is **Hush**. Beats 1, 3 and 5 wait and beats 2, 4 and 6 keep the turn fallback, as in the first two worlds. Rejected: a fifth town hub like the Ebb Doors, renaming state fields, new rules for noise.

## 0. Questions for the user (defaults let work continue)

| # | Question | Default |
| --- | --- | --- |
| Q1 | The twist: the letter that brought you was written by the postmistress so that your name could go to the wells in place of her grandson's. A town that feeds strangers to what it fears is a common folk-horror idea. Nothing here borrows a named work's setting, cause, characters or names. Acceptable? | Yes |
| Q2 | The clock is **Hush**: the quiet that keeps the wells from fixing on you. At zero they have heard you, and it hurts more with every action | Hush |
| Q3 | Beat fallbacks follow the HANDOFF rule (1, 3 and 5 wait), not the Station's all-six rule | Yes, as asked |
| Q4 | "WellPoint" was the name of a US health insurer until 2014. The title was asked for by name | Keep the title |

## 1. What is kept and dropped from the first version

- **Kept:** the title, the grey-stone fishing town between cliff and sea, the late boat, the sealed letter of introduction, the boy with sea-grey eyes and "They've been waiting", the sweet wells that whisper a name, the third step at the Old Jetty, the Crooked Inn, the chapel, Greypool Well, the cliff road, the Council of Five, the Sober Brethren.
- **Dropped:**
  - "the Listening" as a capitalised name, which would be confused with the Station's Listening Office and Listening Post. The wells still listen, in ordinary words.
  - "Outsiders" as a faction, which is a common title
  - the single-telephone rarity notes and the notebook as gear
- The taglines in `power_system_templates.dart` name existing works, so nothing is used from that file.

## 2. Leftover assumptions checked

| Area | Finding | Action |
| --- | --- | --- |
| Clock, home, return, background words, lock reasons, save slots, harness `--world` | Already per world | None |
| `check.ts` `DIES` | Lacks "you are drowned" | C1 |
| Keyword check | Matches a name inside a longer one, and matches enemy aliases as plain words | Naming rules in 3.0, with a test |
| Moving from one gate straight into another | `spendTide` starts a fresh budget for the new gate, so the underground passage refills Hush | By design: it is at the far end of a gate, and only opens with the job |
| Fallback beats | A fallback beat can fire anywhere in town | Beat lines 2, 4 and 6 name no place as "here" |
| Wells as speakers | A voice from a well is not a person acting | `background` in the words |
| Picker | Four cards may push Continue below a 375x667 screen (estimated) | C5 |

## 3. Content

### 3.0 Naming rules
As in the Station plan 3.0: no name contains another thing's name, ignoring "the"; enemy aliases are not ordinary words; ’ in prose strings and ' in data names.

### 3.1 Premise
Wellpoint is a grey-stone fishing town wedged between cliff and sea. You came on the late boat with a sealed letter of introduction that promises a clerk's place at the Post Office. The wells run sweet, the fish come in obediently, and travellers are welcomed. Wellpoint has been feeding names to what listens in the wells for a very long time: a slip with a name on it, sent down in a basket. A name that has been given keeps its owner alive until the night it is heard, so the town pulls you back and puts you to bed every time you fall.

At midwinter the draw fell on a small boy, Wim. His grandmother Nan Ockley, the postmistress, wrote to a stranger so that another name could go down in his place. The stranger is you.

**Tone:** grim, polite and wrong. **Themes:** complicity, small-town secrets, what a kindness costs.

### 3.2 The town (`zone: 'city'`), one street from sea to cliff

| id | Name (aliases) | Exits | NPC | Items |
| --- | --- | --- | --- | --- |
| oldJetty (start) | the Old Jetty (jetty) | inn, ironGrate; thirdStep after `slip:hers`; thirdStep after `slip:yours` | wim | pocketWatch |
| inn (respawn) | the Crooked Inn (inn) | oldJetty, square | gedge | bitterTonic |
| square | Well Square (square) | inn, chapel, postOffice; ironRungs after `basket:carried`; pumpShaft after `side:council` | lusk | none |
| postOffice | the Post Office (post office) | square | crole; nan when `slip:yours` | blackArmband |
| chapel | Wellpoint Chapel (chapel) | square, cliffRoad; cryptStair after `side:brethren` | stott | blueRibbon |
| cliffRoad | the Cliff Road (cliffs) | chapel, guttingFloor after `share:owed` | none | hurricaneLamp |

### 3.3 Gates (`DoorDef`; `tide` is hush) and rooms

| Gate (alias) | Hush | Rooms: id, name, difficulty, enemy, items |
| --- | ---: | --- |
| shoreDrain, the Shore Drain (drain) | 16 | ironGrate the Iron Grate, sackWraps · weedRun the Weed Run, brineLouse, boatHook · blackCistern the Black Cistern |
| saltingHouse, the Salting House | 14 | guttingFloor the Gutting Floor, brineLouse · smokeLoft the Smoke Loft, hagfishKnot, waxPlugs · brineCellar the Brine Cellar, hard, bitterTonic |
| greypool, Greypool Well (greypool, well) | 14 | ironRungs the Long Rungs, hard, wrackCrawler · wetLedge the Wet Ledge, hard, netShroud, smallShoe · offeringFloor the Offering Floor, hard, nameSlip |
| vaults, the Vaults | 12 | pumpShaft the Pump Shaft, hard, paleWader, bitterTonic · cryptStair the Crypt Stair, hard, netShroud, bitterTonic · boneGallery the Bone Gallery, extreme, greyVerger · tallyRoom the Tally Room, hard, npc nan until either `slip:` flag |
| strand, the Under Strand (strand) | 14 | thirdStep the Third Step, extreme, greyVerger, waxPlugs · wrackField the Wrack Field, extreme, oldMutter · deepEar the Deep Ear, hard |

- Rooms link in a line, and first rooms lead back to the town place that opens them.
- **Passage:** `brineCellar` and `wetLedge` also join, both ways, after `basket:carried`.
- `boneGallery` exits: tallyRoom (open), pumpShaft after `side:council`, cryptStair after `side:brethren`.
- `pumpShaft` leads back to square, `cryptStair` to chapel.

### 3.4 Beats

| id, name | Waits | Trigger | Sets | Closes |
| --- | --- | --- | --- | --- |
| theName, Your name | yes | blackCistern | name:heard | |
| theWelcome, Made welcome | no | inn + name:heard | share:owed | shoreDrain |
| theSlips, What the wells are fed | yes | offeringFloor + share:owed | feed:seen | |
| theSides, Two askers | no | square + feed:seen | sides:open | |
| theHand, The hand that wrote | yes | tallyRoom + sides:open | nan:found | |
| theEar, The listener | no | deepEar + nan:found | ear:reached | |

### 3.5 Options (decisions within a pair exclude each other)

| id | Place | Archetype, action | Label | Result |
| --- | --- | --- | --- | --- |
| carryBasket | brineCellar | strategic, go smokeLoft | Shoulder the Council’s basket | `basket:carried`, beat theWelcome |
| sideCouncil | postOffice | diplomatic, persuade crole | Give Obed Crole your word | `side:council`, beat theSides |
| sideBrethren | chapel | diplomatic, persuade stott | Give the Sober Brethren your word through Amery Stott | `side:brethren`, beat theSides |
| hersSlip | tallyRoom | gambit, improvise cunning | Put a slip with Nan’s own name where yours lies | `slip:hers`, beat theHand |
| yoursSlip | tallyRoom | diplomatic, persuade nan | Tell Nan your name can stand | `slip:yours`, beat theHand |
| keepMute | deepEar | cautious, rest | Shut your mouth and give it nothing | ending `mute`, Gave it nothing |
| climbBack | deepEar | exploratory, go wrackField | Climb back up with it still listening | ending `kept`, Stayed in Wellpoint |
| tellAll | deepEar | gambit, improvise social | Say every name in the tally at once | ending `told`, Told it everything |

Damage gambits (60-90):
- `hagfishGambit`, smokeLoft: "Plunge your arm into the hagfish knot"
- `crawlerGambit`, ironRungs: "Drop off the rungs onto the wrack crawler"
- `waderGambit`, pumpShaft: "Grapple the pale wader over the drop"
- `mutterGambit`, wrackField: "Charge Old Mutter across the weed"

### 3.6 People, enemies, items, skills, ranks

| id | Who | Attitude | Clue |
| --- | --- | ---: | --- |
| crole | Obed Crole, who speaks for the Council of Five | 0 | sweetWells |
| stott | Amery Stott of the Sober Brethren | 0 | struckNames |
| lusk | Percy Lusk, a traveller off an earlier boat | -1 | dugRoad |
| gedge | Hester Gedge, keeper of the inn | 1 | guestBook |
| wim | Wim, the boy with sea-grey eyes | 0 | stepCount |
| nan | Nan Ockley, the postmistress | 2 | nanLetter |

**Enemies** (threat/toughness; aliases): brine louse 1/1 (louse), hagfish knot 2/1 (hagfish), wrack crawler 2/1 (crawler), net shroud 3/1 (shroud), pale wader 3/1 (wader), grey verger 4/1 (verger), Old Mutter 5/2 (the old mutter).

**Items**
- Start: claspKnife "clasp knife" (attack), sealedLetter "sealed letter" (story).
- Gear: boatHook (take), waxPlugs (+2 hush), hurricaneLamp (investigate), bitterTonic (+30 HP), pocketWatch (flee), sackWraps "sacking wraps" (sneak), blueRibbon (talk), blackArmband (talk).
- Story: nameSlip, smallShoe.
- Mythic: hagstone "Hagstone" (investigate, flee, sneak), sailorsCaul "Sailor's Caul" (attack, talk, defend).
- Modest rewards: bitterTonic, waxPlugs, hurricaneLamp.

**Skills:** Net Arm (attack), Barefoot Way (sneak), Plain Talk (talk), Long Look (investigate), Deft Hands (take, use item), Shut Mouth (flee, `duringTide`).
**Ranks** at 1/3/5/7/9: Stranger, Lodger, Neighbour, Kin, Elder.

### 3.7 Clues (each reads on from "you learn that")

Chain: the boat will not come back · the wells knew your name untold · names are fed to them on slips · your slip is in the hand of your letter · Nan wrote so your name could stand for her grandson's · what listens takes any name spoken to it.

| Place | Clues |
| --- | --- |
| oldJetty | noBoat: the boat that brought you is not due again, and nobody asked it to wait · stepCount: someone chalks the tide on the jetty steps every night and stops at the third |
| inn | warmBed: your bed was aired before you knew you were coming · guestBook: the guest book holds many arrivals and no departures |
| square | sweetWells: all seven wells give sweet water a few yards from the salt sea |
| postOffice | copiedLetters: there are carbons here of letters offering a clerk’s place, each to a different name · oneWire: the telephone wire out of town runs only as far as the cliff |
| chapel | tiedBell: the chapel bell has had its clapper tied for years · struckNames: names are struck out of the baptism book and never spoken again |
| cliffRoad | dugRoad: the road out has been dug away from this side · fullNets: the catch comes in full the morning after a stranger lands |
| ironGrate | grateMarks: small hands have scratched a count inside the grate |
| weedRun | smallPrints: small bare feet go down the drain and come back up |
| blackCistern | heardName: the water here knows your name, and you have told it to nobody in this town |
| guttingFloor | fiveBaskets: five baskets stand ready, one for each elder |
| smokeLoft | tradeNames: the gutters here call each other by their trades and never by name |
| brineCellar | lightBasket: the Council’s basket holds nothing heavier than folded paper |
| ironRungs | wornRungs: the rungs are worn bright by many careful trips |
| wetLedge | earlyEcho: the wall of the well answers a breath before you speak |
| offeringFloor | namedSlips: the floor is deep in slips, each with a name, and the newest is yours · sameHand: your slip is written in the same hand as your letter |
| pumpShaft | pumpLedger: the Council pays a fee for every name, noted beside the pump gauge |
| cryptStair | twiceTried: the Brethren have tried twice to stop it, and each time a child went missing |
| boneGallery | boundMouths: the old elders lie here with their mouths bound shut |
| tallyRoom | drawnBoy: at midwinter the boy’s name was drawn, then struck through · nanLetter: Nan Ockley wrote to you so that your name could go down in place of her grandson’s |
| thirdStep | longStair: below the third step the stair goes on a long way under the sea |
| wrackField | leftThings: the weed is hung with the belongings of people who came and did not leave |
| deepEar | anyName: whatever listens takes any name spoken to it, no matter who speaks |

### 3.8 Words
- `tagline`: "A fishing town makes you welcome, and at low water its wells whisper your name."
- `clock`: "Hush" · `clockLost`: "you lose {turns} of hush" · `clockWon`: "you win back {turns} of hush" · `outOfClock`: "out of hush"
- `pulledBack`: "the townsfolk carry you back to {place}" · `home`: "the town" · `background`: "whispering wells, gulls, swinging lamps"

**Opening (use as written):** "Wellpoint is a grey-stone fishing town wedged between the cliff and the sea. You came on the late boat with a sealed letter of introduction that promises you a clerk’s place at the Post Office, and the boat did not linger. A lamp swings on its hook at the Old Jetty. The tide is two steps under the third step. A small boy with sea-grey eyes watches you without blinking and says, very softly, “They’ve been waiting.” Then he walks into the Shore Drain, looking back to see that you follow."

**Beat lines**
- theName: "under the town, in the Black Cistern, the water whispers your own name, which you have told to nobody here"
- theWelcome: "the town counts you one of its own now, and every house owes the wells a share: yours is to carry the Council’s basket up from the Brine Cellar of the Salting House, at the far end of the Cliff Road"
- theSlips: "the wells are fed on names written on slips, and the newest is yours, in the same hand as your letter; in Well Square they will want to know what you saw"
- theSides: "Obed Crole wants the names to keep going down, Amery Stott wants them stopped, and each asks for your word, Crole at the Post Office and Stott at the chapel"
- theHand: "the hand on your slip is Nan Ockley’s, who wrote the letter that brought you, so that your name could go down in place of the boy’s"
- theEar: "what listens under the sea, down past the Third Step below the Old Jetty, has turned its ear to you, and what it hears next is yours to settle"

**Decision lines**
- basket:carried: "you shoulder the Council’s basket, and the chain comes off Greypool Well"
- side:council: "you have given your word to Obed Crole"
- side:brethren: "you have given your word to Amery Stott"
- slip:hers: "you lay a slip with Nan Ockley’s own name where yours was, and she watches you do it"
- slip:yours: "you leave your name where it lies, and the boy’s stays off the pile"

**Locks**

| To | Name | Known when | Reason |
| --- | --- | --- | --- |
| ironGrate | the Shore Drain | closed:shoreDrain | the tide has filled it to the roof, so your way now is up into the town |
| ironRungs | the way down Greypool Well | share:owed | chained until you carry the Council’s basket from the Brine Cellar, past the Cliff Road |
| pumpShaft | the pump-house way | sides:open | side:brethren: your word is with the Brethren, so go down by the crypt under the chapel. Otherwise: Obed Crole holds the key and wants your word at the Post Office first |
| cryptStair | the crypt way | sides:open | side:council: your word is with the Council, so go down by the pump house in Well Square. Otherwise: Amery Stott holds the key and wants your word at the chapel first |
| thirdStep | the stair under the sea | nan:found | first settle the matter of your slip with Nan Ockley in the Tally Room |

**Endings** (opening, then one side part and one slip part)

| Ending | mute | kept | told |
| --- | --- | --- | --- |
| Opening | You shut your mouth and give it nothing until the water draws back. It loses you, and for the first time in your life nothing at all is waiting to hear your name. | You climb back up with it still listening. Wellpoint has a place laid for you, and you take it, and in time you learn to smile without saying which. | You say every name in the tally at once, the elders’ and the children’s and your own, until it cannot hold another. The wells stop whispering, and Wellpoint has no more secrets from itself. |
| side:council | Obed Crole writes down that nothing was given, and begins to count the doors. | Obed Crole shakes your hand and gives you the key to the pump house. | Obed Crole hears his own name go down and does not speak again. |
| side:brethren | Amery Stott unties the chapel bell and rings it until the whole town comes out. | Amery Stott sees your face at the Council’s table and crosses the street. | Amery Stott rings the chapel bell and reads the struck names aloud, one by one. |
| side, otherwise | In the morning the wells taste faintly of salt. | By spring the wells are as sweet as ever. | In the morning the wells are salt, and nobody can draw from them. |
| slip:hers | Nan Ockley’s slip is still down there, and at night she sits up listening for it. | Nan Ockley is never asked after, and Wim comes to you for his supper. | Nan Ockley takes Wim’s hand and walks him to the cliff to see the road dug clear. |
| slip:yours | Nan Ockley does not thank you, but every week a loaf is left at your door. | Nan Ockley sorts the post beside you and helps you write the next letter. | Nan Ockley burns every copy of the letter she wrote, and Wim sleeps the night through. |
| slip, otherwise | You never learn who it was that sent for you. | The next letter of introduction is already in the post. | Somewhere, someone stops waiting for the next boat. |

### 3.9 Bible
12,000-16,000 characters, with the Station bible's headings renamed ("Under the town", "Manners of the town", "The wells and ways below") and one entry per named thing. It must say:
- It is the early twentieth century: oil lamps, one telephone at the Post Office, a few oil-engine boats. The wells listen; keeping a hush is what stops them fixing on a person. When it is gone they hurt more with every step.
- Townsfolk are polite, never say which travellers left, and change the subject. They never explain.
- Lore: a player who falls wakes in bed at the Crooked Inn, shaken and holding less. **Never state** why the town brings them back, who wrote the letter, what is in the wells or what the town gives to it, unless this turn's facts say so.
- Nan's and Wim's entries give only looks.
- The Voice rules, with the world's words changed. Do not use "Listening" as a name.

Other fields:
- `factions`: Council of Five, Sober Brethren, Wellpoint
- `remembered`: `[]`
- `cityNames`: Wellpoint, the town, the village

## 4. Steps

One worktree, one commit per step, in order. Hash-neutral means `playRun(bot, 'test-1', undefined, world).hash` still gives:

| World | careful | talker | reckless | random | improviser | sneaker |
| --- | --- | --- | --- | --- | --- | --- |
| ebbDoors | 9717e1a7b7916f0d | af21412f920a6993 | 627c1d74a48b3dca | 19b3e02bc25f150f | a55e066945c4aeed | 4a6faf4eb9bec4de |
| emberedSpire | 57d7b9294c83c31d | 88f4a6f19c360e19 | 28c660edf708ed72 | c20ae847d5456e66 | 481fd146848dbe3c | 01d3b7608918103e |
| threadcallerStation | cf33f07f279ea889 | 20bbafc55855ea1f | 5e461e3bf24e452b | 652ef52e71f6fc88 | 6543b764ce193163 | 9e969c52234e9efd |

All steps must keep these. Do not touch `src/sim`, `tests/fixtures`, or any existing world's folder.

### C1. Design doc, name check and death phrases
Status: `done`

Progress 2026-12-29: web-searched The Hush at Wellpoint, Wellpoint, Sober Brethren, the Crooked Inn, Greypool, the Salting House, Nan Ockley, Hester Gedge, Obed Crole, Amery Stott, Percy Lusk and Old Mutter (US results, bare names only). No existing game, book, film or character turned up under any of them, apart from the health insurer noted in Q4. Names were compared with the other three worlds’ names. Design 12.4 and the section 11 note added; one death phrase and two samples added.

**Files:** this plan, `doc/GAME_DESIGN.md`, `src/llm/check.ts`, `src/llm/check.test.ts`

1. Web-check the main invented names, bare and without the project. Rename a clash here first and record the result.
2. Design section 12.4, `[PROVISIONAL]`, marked as a draft world (added with this plan).
3. Add `are drowned\b` to `DIES`, with a sample and one allowed sample.

**Done when:** checks pass and all eighteen hashes hold.

### C2. World data, not exported
Status: `done`. Depends on C1.

Progress 2026-12-29: seven data files and the test added under `src/content/worlds/hushAtWellpoint`; checks pass.

**Files:** new `src/content/worlds/hushAtWellpoint/{locations,npcs,items,enemies,options,beats,templates}.ts` and `hushAtWellpoint.test.ts`

1. Follow the Station files' helpers and shapes, with the data from 3.2-3.7.
2. `templates.ts`: copy the Station's labels and replace these:
   - defend: "Hold your guard", "Put your back to the wet stone", "Stand your ground, knife low"
   - rest: "Rest a while", "Sit quiet and breathe", "Get your strength back"
3. Tests: copy the Station test file. Beats 1, 3 and 5 must wait; beats 2, 4 and 6 must not.

**Done when:** ids resolve, every place is reachable in story order, and every place has an exit that no flag guards.

### C3. Words and bible, listed in drafts
Status: `done`. Depends on C2.

Progress 2026-12-29: story, bible and index added and the world listed in `drafts`. The shared suite passes for four worlds and the other three worlds’ hashes are unchanged.

**Files:** `hushAtWellpoint/{story,bible,index}.ts` and its test; `src/content/index.ts`; `src/content/content.test.ts`; `src/ui/locks.test.ts`; `src/llm/check.test.ts`

1. Export `hushAtWellpoint` with `id: 'hushAtWellpoint'` and `name: 'The Hush at Wellpoint'`, and put it in `drafts`.
2. Add to `EXPECTED`:
   ```ts
   hushAtWellpoint: {
     rooms: { shoreDrain: 3, saltingHouse: 3, greypool: 3, vaults: 4, strand: 3 },
     endings: ['keepMute', 'climbBack', 'tellAll'],
     side: { from: 4, options: [
       { id: 'sideCouncil', flag: 'side:council', place: 'postOffice' },
       { id: 'sideBrethren', flag: 'side:brethren', place: 'chapel' },
     ] },
     last: { from: 5, options: [
       { id: 'hersSlip', flag: 'slip:hers', place: 'tallyRoom' },
       { id: 'yoursSlip', flag: 'slip:yours', place: 'tallyRoom' },
     ] },
     job: 'basket:carried',
   },
   ```
3. Waiting test: for beats 1, 3 and 5, set the earlier flags, call `buildScene` at `inn`, rest 60 turns and expect the index unchanged.
4. Lock tests: the Greypool, both Vault ways and the stair give the reasons in 3.8, and nothing shows before it is known.
5. Check test: prose naming Nan at turn 1 gives `absentName`. After `theHand` fires in the Tally Room it does not.

**Done when:** the shared suite passes for four worlds, the harness LLM test reaches an ending in Wellpoint, and all eighteen hashes hold.

### C4. Balance pass
Status: `done`. Depends on C3.

Run `npm run sim -- --runs 500 --bot all --seed x --world hushAtWellpoint`.

| Bot | Target |
| --- | --- |
| careful | 60-120 turns, 0.3-2 deaths |
| talker | same |
| sneaker | at least 0.3 deaths |
| random | none unfinished at 300; a few long walks that end by turn 330 are acceptable if recorded |
| reckless | more deaths than careful |
| improviser | none stuck |

- Also required: no stuck run, every ending and archetype appears, every finished run enters all five gates, and lethal deaths stay within 2 points of the computed chance.
- Tune Wellpoint data only, in this order: toughness of `greyVerger` (1 to 2 if careful or talker falls below 0.3 deaths), gate hush, room difficulty. If those do not do it, stop and report. Never change `src/sim`.
- Record the results and Wellpoint's six `test-1` hashes here.

Progress 2026-12-29: 500 runs a bot, seed x. Every target was met and no number was changed. No run was stuck or unfinished, no choice a scene offered was refused (the improviser’s refusals are its own typed tries), every ending and archetype appears, and every run enters all five gates.

| Wellpoint bot | Turns mean (min-max) | Deaths | Stuck / unfinished | Lethal: died / computed |
| --- | --- | ---: | --- | --- |
| careful | 103.4 (79-190) | 0.38 | 0 / 0 | 29.92% / 31.43% |
| talker | 114.9 (91-174) | 0.35 | 0 / 0 | 29.75% / 29.51% |
| sneaker | 71.2 (55-142) | 0.67 | 0 / 0 | 39.05% / 39.16% |
| random | 138.3 (67-262) | 2.47 | 0 / 0 | 40.72% / 40.69% |
| reckless | 78.4 (58-142) | 2.94 | 0 / 0 | 41.25% / 41.40% |
| improviser | 114.9 (87-189) | 0.51 | 0 / 0 | 32.49% / 34.38% |

Talker is 5 turns under the 120 ceiling and careful and talker deaths are close to the 0.3 floor, so a later change to the map or the ladder should re-run this.

Wellpoint `test-1` hashes:

| careful | talker | reckless | random | improviser | sneaker |
| --- | --- | --- | --- | --- | --- |
| 206cd8ecad76a250 | 4790b3d8b3c4e81a | a2e92a3476ae580d | 838228fc54d16415 | 1bdbf4a130206e57 | 685db9db68c0eebf |

### C5. Picker with four worlds
Status: `done`. Depends on C3.

Progress 2026-12-29: with four saves, Continue stayed in view at 375x667 only while the selected card was short, and was off a 320x568 screen (bottom at 728 px). On screens up to 30rem the Saved game panel now sticks to the foot of the screen. Checked at 320x568, 375x667, 375x812 and 1280x800, light and dark, with a damaged save and arrow keys: Continue in view, no sideways overflow, no console errors.

**Files:** `src/ui/screens/Start.tsx`, `src/ui/styles.css` (only if the check fails)

1. Check in the browser with `?drafts` at 320 px, 375x667, 375x812 and desktop, with no saves, four saves and one damaged save, in light and dark, with arrow keys and a visible focus ring.
2. If Continue is not visible at 375x667, shorten the unselected cards further.

**Done when:** at 375x667 with four saves, Continue is fully visible without scrolling, with no sideways overflow and no console errors.

### C6. Release
Status: `done`. Depends on C4 and C5.

Progress 2026-12-29: released. Before the move, on the development server with `?drafts`, three runs went through the screens by a temporary script (the careful bot pressing the buttons and typing the rest), one per ending: `mute` at 375x812 with a reload and Continue at turn 40 (110 turns), `kept` (106) and `told` (89) at 1024x768. A run by the reckless bot covered dying. Typed words for the chained Greypool gave its reason at no turn. Saves of the other three worlds kept their bytes through the Wellpoint games and then continued. No console errors and no sideways overflow. The line for the last beat was reworded, because it read oddly to a player already in the Deep Ear. No real model was called.

**Files:** `src/content/index.ts`, `src/persist/save.test.ts`, `README.md`, `HANDOFF.md`, `doc/ARCHITECTURE.md`, `doc/GAME_DESIGN.md`, `..\docs\ideas\lokis-dream.md` and its `README.md`

1. Play runs through the screens by script to every ending, one of them at 375 px, with a reload and Continue in one. Confirm saves of the other three worlds still continue.
2. Test that the save key is `lokis-dream.save.v1.hushAtWellpoint`, and that a new game there leaves the other saves' bytes unchanged.
3. Move Wellpoint from `drafts` to `worlds`, last in the list. This is the only step that makes it selectable.
4. Change "three worlds" to four in the docs, and mark design section 12.4 as selectable.

**Done when:** all eighteen hashes hold, `tests/oldSaves.test.ts` passes, and the deployed site offers four worlds.

## 5. Risks

- **Fallback beats can run ahead of a lost player.** Beats 2, 4 and 6 can fire in town, so their lines must read well anywhere.
- **Spoilers.** The bible has entries for Nan and Wim, so the narrator could hint early. The keyword check blocks names but not a paraphrase.
- **Ordinary words as names.** "Wim" is safe, but the model may describe "a verger" or "a louse" loosely and be rejected.
- **Balance.** New map, same ladder. C4 decides.
- Real-model prose, rejection rate and cost are unmeasured for all worlds.

## 6. Optional follow-ups (not in the steps)

- With several games in progress, preselect the one played last.
- Load each world's bible only when it is picked, if the bundle grows noticeably.
