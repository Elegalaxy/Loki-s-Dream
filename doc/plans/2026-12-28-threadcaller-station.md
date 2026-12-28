# Plan: Threadcaller Station

Date: 2026-12-28. Base: `origin/main` d9a4db9. Template: part B of `2026-12-28-rule-fixes-and-embered-spire.md` ("the Spire plan"). Its section 1 rules apply to every step here.

**Goal.** Add a third preset world, Threadcaller Station, from the first version's setting. It stays in `drafts` until C6.

**Approach.** Content only, on the engine as it is. The gate budgets and enemy ladder match the Spire's. The map differs: the start is also the place you return to, the Ring is a loop, and one gate has a one-way chute. Rejected: renaming state fields, zero-gravity rules, a seventh beat.

## 0. Questions for the user (defaults let work continue)

| # | Question | Default |
| --- | --- | --- |
| Q1 | The twist: you are not the first of you. Something at the far end of the line keeps sending you back, and the one answering the calls is an earlier you. Copies of a person are a common science-fiction idea (Moon, Mickey7 and Solaris use it). Nothing here borrows their setting, cause, characters or names. Acceptable? | Yes |
| Q2 | The clock is **Charge**, the suit cell that keeps you warm and breathing. "Air" would be too close to the Spire's Breath | Charge |
| Q3 | All six beats wait, so standing still never moves this story. Each beat line and shut-way reason says where to go instead | Yes, as asked |

## 1. What is kept and dropped from the first version

- **Kept:** the title, the forty-year shutdown, the answered calls, the Long Sleep Pod, "GOOD. YOU CAME BACK.", the antenna turning the wrong way, the archive of unopened calls, the quiet outer hull, the Listening Office, the Free Habitats.
- **Dropped:**
  - "post-Diaspora" dating, which echoes the calendar of a known space series
  - "Helios Logistics", a likely real company name, now Marrin Haulage
  - the "no true AGI" line and "faster-than-light" jargon
  - "Antenna Spire", which would be confused with the second world, now the Antenna Mast
- The Threadcaller entry names no existing work. The taglines in `power_system_templates.dart` do, so use nothing from that file.

## 2. Leftover assumptions checked

| Area | Finding | Action |
| --- | --- | --- |
| Clock, home, return, background words, lock reasons, save slots, harness `--world` | Already per world | None |
| `check.ts` `DIES` | Lacks "freeze to death" and "asphyxiate" | C1 |
| Keyword check | Matches a name inside a longer one, and matches enemy aliases as plain words | Naming rules in 3.0, with a test |
| `IMPOSSIBLE_ABILITIES` has `flight` | "I float across" would be refused | By design: the station spins, so there is weight everywhere. The bible says so |
| `remembered` | Naming Ansel early would spoil beat 5 | `remembered: []`. Later facts allow the name by themselves |
| `DIES` matches "you die" and "your death" | Talk of earlier lives would be rejected | Authored text and the bible say "woken before", never "each time you die" |
| Start and respawn in the same place | Ran without trouble in the stand-in | None |
| Picker | Three cards with saves push Continue below a 375x667 screen (estimated) | C5 |

## 3. Content

### 3.0 Naming rules
- No name contains another thing's name, ignoring "the". Example: a "Lattice Gallery" beside "the Lattice" would cause false rejections.
- Enemy aliases must not be ordinary words such as "tick" or "loader".
- Use ’ in prose strings and ' in data names, as in the Spire.

### 3.1 Premise
Threadcaller Station is a relay at the seam of mapped space, shut forty years ago. Its logs say nobody has crewed it for twenty, yet someone answers its calls. You came on a supply run to find out who. You did come, twenty years ago. The far end of the line keeps a thread of everyone it hears. It does not know that a life is meant to finish, so it sends you back through the pod each time.

One earlier you took another name, Ansel Vey, to stay. The far end missed you and sent you again. Ansel has been answering ever since, so that it would stop asking.

About a dozen people live on the Ring. They know your face and are polite about it.

**Tone:** quiet, uneasy and kind. **Themes:** isolation, identity, what is listening.

### 3.2 The Ring (`zone: 'city'`)

| id | Name (aliases) | Exits | NPC | Items |
| --- | --- | --- | --- | --- |
| sleepPod (start and respawn) | the Long Sleep Pod (sleep pod, pod) | galley, junction, armLock | tuck; ansel once `ansel:relieved` | safetyTether |
| galley | the Ring Galley (galley, long table) | sleepPod, storesCage | dov | heatGel |
| storesCage | the Stores Cage (stores, cage) | galley, junction; frostDoor after `roll:doubled` | maud | ringChit |
| junction | the Spoke Junction (junction, spokes) | sleepPod, storesCage, salvageCamp; listeningPost after `name:struck` | none | none |
| salvageCamp | the Salvage Camp (camp) | junction; outerHull after `side:habitats` | kit | inspectionLamp |
| listeningPost | the Listening Post (post) | junction, sortingFloor; officeStair after `side:office`; turningGate after `ansel:relieved`; turningGate after `ansel:answering` (two entries) | sabel | officePass |

### 3.3 Gates (`DoorDef`; `tide` is charge) and rooms

| Gate (alias) | Charge | Rooms: id, name, difficulty, enemy, items |
| --- | ---: | --- |
| supplyArm, the Supply Arm (arm) | 16 | armLock the Arm Lock, gripSoles · cargoSpine the Cargo Spine, hullMite, hatchBar · emptyBerth the Empty Berth |
| musterDeck, the Muster Deck (deck) | 14 | frostDoor the Frost Door, hullMite · bunkRows the Bunk Rows, staticMoth, chargeCell · musterBoard the Muster Board, hard, heatGel |
| archiveBay, the Archive Bay (archive) | 14 | sortingFloor the Sorting Floor, hard, cargoWalker · sealedStacks the Sealed Stacks, hard, spliceWorm, blankSpool · replyDesk the Reply Desk, hard, unsentReply |
| antennaMast, the Antenna Mast (mast) | 12 | officeStair the Office Stair, hard, hollowSuit, heatGel · outerHull the Outer Hull, hard, spliceWorm, heatGel · mastGallery the Mast Gallery, extreme, mastSentinel · answeringRoom the Answering Room, hard, npc ansel until either `ansel:` flag |
| farLattice, the Far Lattice (lattice) | 14 | turningGate the Turning Gate, extreme, mastSentinel, chargeCell · quietSpan the Quiet Span, extreme, overhum · openLine the Open Line, hard |

- Rooms link in a line, and first rooms lead back to the Ring place that opens them.
- **Chute:** `replyDesk` also exits to `sortingFloor`, one way.
- `mastGallery` exits: answeringRoom (open), officeStair after `side:office`, outerHull after `side:habitats`.
- `officeStair` leads back to listeningPost, and `outerHull` to salvageCamp.
- Room aliases: the bare name, plus a short form where it is unique ("berth", "bunks", "board", "stacks", "desk", "stair", "hull", "gallery", "span", "line").

### 3.4 Beats (every one has `waits: true`)

| id, name | Trigger | Sets | Closes |
| --- | --- | --- | --- |
| theBerth, The empty berth | emptyBerth | ship:gone | |
| theRoll, Counted twice | sleepPod + ship:gone | roll:doubled | supplyArm |
| theReplies, Your own hand | replyDesk + roll:doubled | replies:seen | |
| theSides, Two askers | listeningPost + replies:seen | sides:open | |
| theAnswerer, The answerer | answeringRoom + sides:open | ansel:found | |
| theLine, The line | openLine + ansel:found | line:reached | |

**No gap is left for waiting:**
- Beat 2 sits on the Supply Arm's only way out and on the respawn point, so it comes right after beat 1.
- Beat 4 sits on the Archive's only way out. After a death there, the beat 3 line sends you to it.
- The side opens the only ways up the Mast, and the Ansel decision opens the only way to the last gate.

### 3.5 Options (decisions within a pair exclude each other)

| id | Place | Archetype, action | Label | Result |
| --- | --- | --- | --- | --- |
| strikeName | musterBoard | strategic, go bunkRows | Strike your old name off the board | `name:struck`, beat theRoll |
| sideOffice | listeningPost | diplomatic, persuade sabel | Give Sabel Quist your word | `side:office`, beat theSides |
| sideHabitats | salvageCamp | diplomatic, persuade kit | Give the Free Habitats your word through Kit Osei | `side:habitats`, beat theSides |
| relieve | answeringRoom | gambit, improvise finesse | Slip the headset off Ansel and take them down | `ansel:relieved`, beat theAnswerer |
| letAnswer | answeringRoom | diplomatic, persuade ansel | Tell Ansel to go on answering | `ansel:answering`, beat theAnswerer |
| hangUp | openLine | cautious, rest | Sit with the line until it goes quiet | ending `silent`, Let the line go quiet |
| leaveOpen | openLine | exploratory, go quietSpan | Walk back and leave the line open | ending `open`, Left the line open |
| goAcross | openLine | gambit, improvise cunning | Step into the line and answer in person | ending `across`, Went to answer |

Damage gambits (60-90):
- `mothGambit`, bunkRows: "Walk into the static moths swinging". The target is `staticMoth`.
- `walkerGambit`, sortingFloor: "Climb the cargo walker while it moves"
- `suitGambit`, officeStair: "Tackle the hollow suit down the stair"
- `humGambit`, quietSpan: "Run straight through the Overhum"

### 3.6 People, enemies, items, skills, ranks

**People** (attitude, clue; aliases are both names plus the role):

| id | Who | Attitude | Clue |
| --- | --- | ---: | --- |
| sabel | Sabel Quist, listener for the Listening Office | 0 | officeOrders |
| maud | Maud Brannock, keeper of the stores | 0 | rationLine |
| kit | Kit Osei, salvager who speaks for the Free Habitats | 0 | campPlan |
| tuck | Tuck, the pod's old caretaker unit, which folds blankets | 1 | podCount |
| dov | Dov Renn, a stranded hauler | -1 | noDepartures |
| ansel | Ansel Vey, who answers | 2 | anselStory |

**Enemies** (threat/toughness; aliases):
- hull mite 1/1 (mite)
- static moth 2/1 (moth)
- cargo walker 2/1 (walker)
- splice worm 3/1 (worm)
- hollow suit 3/1 (walking suit)
- mast sentinel 4/1 (sentinel)
- Overhum 5/2 (the overhum)

**Items**
- Start: hullKnife "hull knife" (attack), dutyTag "duty tag" (story).
- Gear: hatchBar (take), chargeCell (+2 charge), inspectionLamp (investigate), heatGel (+30 HP), safetyTether (flee), gripSoles (sneak), officePass (talk), ringChit (talk).
- Story: blankSpool, unsentReply.
- Mythic: farglass "Farglass" (investigate, flee, sneak), answeringFork "Answering Fork" (attack, talk, defend).
- Modest rewards: heatGel, chargeCell, inspectionLamp.

**Skills:** Wrench Arm (attack), Dead Quiet (sneak), Open Channel (talk), Signal Eye (investigate), Steady Hands (take, use item), Cold Reserve (flee, `duringTide`).
**Ranks** at 1/3/5/7/9: Static, Murmur, Signal, Relay, Caller.

### 3.7 Clues (each reads on from "you learn that")

Chain:
1. Your ship left years ago, on your own order.
2. The station already counts you.
3. The replies are in your hand.
4. You have been woken many times.
5. The answerer is an earlier you.
6. The far end does not know what an ending is.

| Place | Clues |
| --- | --- |
| sleepPod | podCount: the counter on the pod has been scratched out, more than once and by the same hand · warmBlanket: the blanket here was cut to your size before you came |
| galley | setPlace: a place is laid for you at the long table every night · noDepartures: no ship has taken anyone off this station in twenty years |
| storesCage | rationLine: the stores have issued one ration too many every day for twenty years · shutParts: Marrin Haulage still sends parts to a station it says is shut |
| junction | oneName: the inner doors keep a list of names and will not open twice for the same one · wrongSpin: the antenna turns against the spin of the station, and no motor is driving it |
| salvageCamp | campPlan: the Free Habitats mean to play the whole archive out loud, to everyone · hullPrints: every boot print the salvagers find on the hull is the same size as yours |
| listeningPost | officeOrders: the Listening Office has orders to let nobody else answer the line · agelessTapes: the Office has twenty years of tapes of the replies, and the voice on them never ages |
| armLock | undockOrder: the order that sent your ship away was given aboard, in your name |
| cargoSpine | sameCrates: the crates you came with are stacked here under years of dust |
| emptyBerth | dockScars: this berth has not held a ship for twenty years |
| frostDoor | scrapedFrost: the frost on this door was scraped away from the inside |
| bunkRows | oneBunk: only one bunk on this deck has been slept in, and the hair on its pillow is yours |
| musterBoard | manyEntries: your name is on the board again and again, in your own writing, over twenty years |
| sortingFloor | oneAddress: the calls of the last twenty years are all addressed to you |
| sealedStacks | sameQuestion: every call asks, one way or another, whether you are still there |
| replyDesk | yourHand: the replies are written aboard, in your own handwriting · freshInk: the ink on the last reply is still wet |
| officeStair | officeNotes: the Office has watched you wake time after time and written down how long each of you lasted |
| outerHull | mendedLine: a cable runs from the pod up to the mast, and it has been mended by hand for years |
| mastGallery | twoCups: someone up here keeps two cups, and one has never been used |
| answeringRoom | anselStory: Ansel was you until taking another name, and the far end, missing you, sent you again |
| turningGate | keptThreads: the far end keeps a thread of everyone it has heard, and pulls on yours |
| quietSpan | noEndings: the far end does not know that a life is meant to finish, so it sends you back |
| openLine | lastQuestion: whatever waits on the line will take any answer you give it as the truth |

### 3.8 Words
- `tagline`: "Find out who still answers the calls on a station shut for forty years."
- `clock`: "Charge" · `clockLost`: "the cold draws {turns} of charge from your suit" · `clockWon`: "you win back {turns} of charge" · `outOfClock`: "out of charge"
- `pulledBack`: "your thread draws you back to {place}" · `home`: "the Ring" · `background`: "recorded voices, station noises"

**Opening (use as written):** "Threadcaller Station hangs at the seam of mapped space. It was shut forty years ago, and its own logs say nobody has crewed it for twenty, yet someone still answers the calls that reach it. You signed onto a supply run to find out who. You wake in the Long Sleep Pod with the taste of stored air in your mouth and a message on the console that you did not write: GOOD. YOU CAME BACK. Your ship should be at the end of the Supply Arm."

**Beat lines**
- theBerth: "the berth is empty, and by the dust your ship has been gone for years"
- theRoll: "the station already counts you aboard, and its inner doors will not open twice for one name, so yours must come off the board on the Muster Deck, past the Stores Cage"
- theReplies: "the replies are being written aboard, in your own hand, and the Listening Post will want to hear of it"
- theSides: "Sabel Quist wants the line kept secret, Kit Osei at the Salvage Camp wants it heard by everyone, and each asks for your word"
- theAnswerer: "the one who answers is Ansel Vey, who was you before you were"
- theLine: "the far end is listening, and what it hears next is yours to settle"

**Decision lines**
- name:struck: "your old name is off the board, and the inner doors open to you"
- side:office: "you have given your word to Sabel Quist"
- side:habitats: "you have given your word to the Free Habitats"
- ansel:relieved: "you bring Ansel down from the desk"
- ansel:answering: "you leave Ansel to go on answering"

**Locks**

| To | Name | Known when | Reason |
| --- | --- | --- | --- |
| armLock | the Supply Arm | closed:supplyArm | shut off to save heat for the Ring |
| listeningPost | the inner doors | roll:doubled | strike your old name off the Muster Board first |
| officeStair | the Office’s way up | sides:open | side:habitats: your word is with the Free Habitats. Otherwise: the Office wants your word first |
| outerHull | the way over the hull | sides:open | side:office: your word is with the Office. Otherwise: the Free Habitats want your word first |
| turningGate | the way to the line | ansel:found | first decide what to do about Ansel |

**Endings** (opening, then one side part and one Ansel part)

| Ending | silent | open | across |
| --- | --- | --- | --- |
| Opening | You sit with the line until it goes quiet. Nothing will send you back now, and something very far away has lost the only voice it knew. | You walk back and leave the line open. Anyone may speak on it now, and the far end will keep whoever it hears. | You answer in person. The far end learns at last what an ending is, and in the Long Sleep Pod someone with your face wakes for the last time. |
| side:office | Sabel Quist writes one last entry, closes the book and asks if you would like some tea. | Sabel Quist sends report after report, and nobody at the Office writes back. | Sabel Quist is waiting by the pod with a blanket, and this time she explains everything. |
| side:habitats | Kit Osei plays the old calls to the camp one by one, now that there will be no more. | Kit Osei puts the line on every speaker the Free Habitats own, and people queue to say their names. | Kit Osei is waiting by the pod with something hot to drink, and this time nobody pretends. |
| side, otherwise | On the Ring people still look up at the hour when the calls used to come. | By morning there is a queue at every speaker on the Ring. | Tuck lays a folded blanket by the pod and waits. |
| ansel:relieved | Ansel Vey sleeps a whole night through and wakes with nothing to answer. | Ansel Vey teaches the first callers what not to promise. | Ansel Vey sits down beside the newcomer and gives them the old name back. |
| ansel:answering | Ansel Vey keeps the headset on a while longer, listening to nothing. | Ansel Vey keeps the desk and no longer has to keep it alone. | Ansel Vey hears you arrive at the far end, and answers. |
| Ansel, otherwise | You never learn who had been speaking for you. | One voice among the many sounds like yours, and you never find out whose it is. | The newcomer asks who used to sit at the desk, and nobody can say. |

### 3.9 Bible
12,000-16,000 characters, with the Spire bible's headings renamed ("The cold sections", "Manners of the Ring", "The sections and their rooms") and one entry per named thing. It must say:
- The station spins, so there is weight everywhere, on the hull too with grip soles. Past the Ring there is no heat, and a suit's charge is what keeps a person warm and breathing. At zero charge the cold hurts more at every step.
- People on the Ring may greet the player as someone they have met, and they change the subject when asked. They never explain.
- Lore: a player who falls wakes in the Long Sleep Pod, shaken and holding less. **Never state** why, who answers the calls, what the far end is, or that anyone was the player before, unless this turn's facts say so.
- Ansel's entry gives only looks: thin, ink on the fingers, a headset worn smooth, careful with every word. Use "they".
- Copy the Voice rules and change only the world's words. Add: "Speak of earlier wakings as waking, never as dying."
- Do not quote the console message. The proper-name test would reject its capitals.

Other fields:
- `factions`: Listening Office, Free Habitats, Marrin Haulage, Ring, Threadcaller Station
- `remembered`: `[]`
- `cityNames`: the Ring, the station, Threadcaller Station

## 4. Steps

One worktree, one commit per step, in order. Hash-neutral means `playRun(bot, 'test-1', undefined, world).hash` still gives:

| World | careful | talker | reckless | random | improviser | sneaker |
| --- | --- | --- | --- | --- | --- | --- |
| ebbDoors | 9717e1a7b7916f0d | af21412f920a6993 | 627c1d74a48b3dca | 19b3e02bc25f150f | a55e066945c4aeed | 4a6faf4eb9bec4de |
| emberedSpire | 57d7b9294c83c31d | 88f4a6f19c360e19 | 28c660edf708ed72 | c20ae847d5456e66 | 481fd146848dbe3c | 01d3b7608918103e |

All steps must keep these. Do not touch `src/sim`, `tests/fixtures`, or either existing world's folder.

### C1. Design doc, name check and death phrases
Status: `done`

Progress 2026-12-28: web-searched the twelve bare names (US search results only). No existing work, game, company or character turned up under any of them, so none was renamed. Nearest: two small US trucking firms called Marin Hauling / Marin Haulers (not Marrin Haulage). Design 12.3 and the section 11 note added; two death phrases and three samples added.

**Files:** this plan, `doc/GAME_DESIGN.md`, `src/llm/check.ts`, `src/llm/check.test.ts`

1. Web-check these for an existing work, game, company or character: Threadcaller Station, Marrin Haulage, Listening Office, Free Habitats, Ansel Vey, Sabel Quist, Maud Brannock, Kit Osei, Dov Renn, Overhum, Farglass, Answering Fork. Search the bare name only, never the project. Rename a clash here first and record the result.
2. Add design section 12.3 in the style of 12.2, `[PROVISIONAL]`, marked as a draft world. In section 11, note that every beat of this world waits, at the user's request.
3. Add `freeze to death\b` and `asphyxiate\b` to `DIES`, with two samples. Add one allowed sample: "You freeze as the lamp swings round."

**Done when:** checks pass and all twelve hashes hold.

### C2. World data, not exported
Status: `done`. Depends on C1.

Progress 2026-12-28: seven data files and the test added under `src/content/worlds/threadcallerStation`; checks pass.

**Files:** new `src/content/worlds/threadcallerStation/{locations,npcs,items,enemies,options,beats,templates}.ts` and `threadcallerStation.test.ts`

1. Follow the Spire files' helpers and shapes, with the data from 3.2-3.7.
2. `templates.ts`: copy the Spire's labels and replace these:
   - defend: "Hold your guard", "Brace against the bulkhead", "Stand your ground, knife low"
   - rest: "Rest a while", "Sit and let the suit warm you", "Get your strength back"
   - sneak: "Slip away to {target}", "Creep toward {target}", "Go soft-footed to {target}"
3. Tests: copy the Spire test file, and add:
   - No name contains another thing's bare name.
   - Every beat has `waits: true`.

**Done when:** ids resolve, every place is reachable in story order, and every place has an exit that no flag guards.

### C3. Words and bible, listed in drafts
Status: `done`. Depends on C2.

Progress 2026-12-28: story, bible and index added and the world listed in `drafts`. The check test is in `src/llm/check.test.ts`, because `src/content` may not import `src/llm`.

**Files:** `threadcallerStation/{story,bible,index}.ts` and its test; `src/content/index.ts`; `src/content/content.test.ts`; `src/ui/locks.test.ts`

1. Export `threadcallerStation` with `id: 'threadcallerStation'` and `name: 'Threadcaller Station'`, and put it in `drafts`.
2. Add to `EXPECTED`:
   ```ts
   threadcallerStation: {
     rooms: { supplyArm: 3, musterDeck: 3, archiveBay: 3, antennaMast: 4, farLattice: 3 },
     endings: ['hangUp', 'leaveOpen', 'goAcross'],
     side: { from: 4, options: [
       { id: 'sideOffice', flag: 'side:office', place: 'listeningPost' },
       { id: 'sideHabitats', flag: 'side:habitats', place: 'salvageCamp' },
     ] },
     last: { from: 5, options: [
       { id: 'relieve', flag: 'ansel:relieved', place: 'answeringRoom' },
       { id: 'letAnswer', flag: 'ansel:answering', place: 'answeringRoom' },
     ] },
     job: 'name:struck',
   },
   ```
3. Waiting test, in the Station's test file. For each beat index 0-5, set the flags of the earlier beats, call `buildScene` at `galley`, rest 60 turns, and expect the index unchanged.
4. Lock tests: the inner doors and both side ways give the reasons in 3.8, and nothing shows before it is known.
5. Check test: prose naming Ansel at turn 1 gives `absentName`. After `theAnswerer` fires in the Answering Room, it does not.

**Done when:** the shared suite passes for three worlds, `llm.test.ts` reaches an ending in the Station, and all twelve hashes hold.

### C4. Balance pass
Status: `done`. Depends on C3.

Run `npm run sim -- --runs 500 --bot all --seed x --world threadcallerStation`. The stand-in columns are estimates from 60-80 runs on seed x.

| Bot | Stand-in turns | Stand-in deaths | Target |
| --- | ---: | ---: | --- |
| careful | 100.2 | 0.40 | 60-120 turns, 0.3-2 deaths |
| talker | 109.6 | 0.36 | same |
| sneaker | 71.6 | 0.97 | at least 0.3 deaths |
| random | 147.4 | 2.57 | none unfinished at 300; a few long walks that end by turn 330 are acceptable if recorded |
| reckless | 80.3 | 2.91 | more deaths than careful |
| improviser | 112.0 | 0.63 | none stuck |

- Also required: no stuck run, every ending and archetype appears, every finished run enters all five gates, and lethal deaths stay within 2 points of the computed chance.
- Tune Station data only, in this order: toughness of `mastSentinel` (1 to 2 if careful or talker falls below 0.3 deaths), gate charge, room difficulty. If those do not do it, stop and report. Never change `src/sim`.
- Record the results and the Station's six `test-1` hashes here.

Progress 2026-12-28: 500 runs a bot, seed x. No number was changed. Stuck runs 0, impossible or refused choices none that a scene offered, every ending and archetype appears, and every run enters all five gates.

| Station bot | Turns mean (min-max) | Deaths | Stuck / unfinished | Lethal: died / computed |
| --- | --- | ---: | --- | --- |
| careful | 97.9 (75-160) | 0.43 | 0 / 0 | 30.21% / 28.83% |
| talker | 110.8 (87-198) | 0.38 | 0 / 0 | 28.71% / 27.67% |
| sneaker | 66.7 (48-121) | 0.74 | 0 / 0 | 37.96% / 35.53% |
| random | 143.1 (67-300) | 2.46 | 0 / 1 | 40.57% / 40.49% |
| reckless | 80.7 (54-169) | 2.94 | 0 / 0 | 40.73% / 39.90% |
| improviser | 109.4 (77-177) | 0.55 | 0 / 0 | 33.05% / 31.57% |

Two targets need a note:
- Random run `x-394` was unfinished at 300 turns. It ends at turn 306 (ending `silent`), so it is a long walk, not a soft-lock.
- The sneaker's lethal deaths on seed x are 2.4 points from the computed chance, over the 2-point limit. It is 951 actions, where one standard error is about 1.6 points. On seeds y, z and w the same bot gives 36.09 / 36.51, 36.28 / 34.67 and 36.98 / 36.28, all within 2 points, so it was taken as sampling noise and nothing was tuned.

Station `test-1` hashes:

| careful | talker | reckless | random | improviser | sneaker |
| --- | --- | --- | --- | --- | --- |
| cf33f07f279ea889 | 20bbafc55855ea1f | 5e461e3bf24e452b | 652ef52e71f6fc88 | 6543b764ce193163 | 9e969c52234e9efd |

### C5. Picker with three worlds
Status: `done`. Depends on C3. May run beside C4 in its own worktree, because it touches only `src/ui`.

Progress 2026-12-28: built and checked in the browser with a temporary stand-in third world, since C3 had not landed. At 375x667 with three saves, Continue is fully visible.

**Files:** `src/ui/screens/Start.tsx`, `src/ui/styles.css`

1. With more than one world, the card already shows Turn, Level and Place. Add HP to the card (`SaveStatus`) and leave out the repeated list in the Saved game panel, keeping its heading and Continue. With one world, nothing changes.
2. Give a card with a readable save the class `played`. At `max-width: 30rem`, a `played` card that is not selected hides its tagline and place. Cards with no save always show their tagline.
3. Check in the browser with `?drafts` at 375x667, 375x812 and 1024 px, with no saves, three saves, and one damaged save. Also check dark mode and arrow keys with a visible focus ring.

**Done when:** at 375x667 with three saves, Continue is fully visible without scrolling. There must also be no sideways overflow and no console errors.

### C6. Release
Status: `done`. Depends on C4 and C5.

Progress 2026-12-28: released. Before the move, on the development server with `?drafts`, three runs went through the screens by a script (the careful bot pressing the buttons), one per ending: `silent` at 375x812 with a reload and Continue at turn 38, `open` and `across` at 1024x768. A fourth run by the reckless bot covered dying. Typed words for the shut Supply Arm gave its reason. Ebb Doors and Spire saves kept their bytes through the Station games and then continued. At 375x667 with three real saves, Continue was in view, with no sideways overflow and no console errors. Generated Station prompts and template text held no name from the other worlds. No label, ending or lock reason was changed. No real model was called.

**Files:** `src/content/index.ts`, `src/persist/save.test.ts`, `README.md`, `HANDOFF.md`, `doc/ARCHITECTURE.md`, `doc/GAME_DESIGN.md`, `CLAUDE.md` if its save line needs it, `..\docs\ideas\lokis-dream.md` and its `README.md`

1. With `?drafts`, play three full runs through the screens by script, one per ending, one of them at 375 px, with a reload and Continue in one. Confirm an Ebb Doors save and a Spire save still continue.
2. Test that the Station's save key is `lokis-dream.save.v1.threadcallerStation`, and that a new game there leaves the other two saves' bytes unchanged.
3. Move the Station from `drafts` to `worlds`, last in the list. This is the only step that makes it selectable.
4. Change "two worlds" to three in the docs, and mark design section 12.3 as selectable. `..\docs` is outside this repository, so check separately whether it needs its own commit.

**Done when:** all twelve hashes hold, `tests/oldSaves.test.ts` passes, and the deployed site offers three worlds.

## 5. Risks

- **Waiting stalls the story by design.** A lost player depends on the beat lines and shut-way reasons. The bots know the way, so they cannot show this.
- **Spoilers.** The bible has an entry for Ansel, so the narrator could hint early. The keyword check blocks the name but not a paraphrase.
- **Death wording.** Earlier wakings invite "each time you die", which the check rejects. Expect more rejections than in the other worlds until real calls are measured.
- **Balance.** The stand-in used Spire labels, options and item bonuses on this map. C4 decides.
- Real-model prose, rejection rate and cost are unmeasured for all worlds.

## 6. Optional follow-ups (not in the steps)

- With several games in progress, preselect the one played last. Today the first in the list wins, because saves carry no time.
- Load each world's bible only when it is picked, if the bundle grows noticeably.
- The Hush at Wellpoint as a fourth world.

