# Architecture

A walkthrough of the code. The layer and import rules are in `CLAUDE.md` and enforced by `tests/architecture.test.ts`; the rules of play are in [GAME_DESIGN.md](GAME_DESIGN.md).

## One turn

```text
choice clicked ───────────────┐
free text → understand → Intent ─→ applyCommand → TurnResult (facts) + next scene
            (no key: matcher)      │                  │
                                   │                  └→ result card and choices show at once
                                   └→ narrate → keyword check → extract → compare → prose shows
                                        violation: retry once → template text
```

The engine finishes the turn before any prose is written. Prose is stored beside the state, never in it, so the same seed and commands give the same `stateHash` whatever a model wrote.

## `src/sim`: the rules

| Module | Role |
| --- | --- |
| `types`, `constants` | Shapes of the state and of a world; every rule number |
| `game`, `commands` | `createGame`, and `applyCommand`, the only way to change a state. Bad input returns a reason |
| `plan` | Whether an intent is legal and which rule carries it out, shared with the scene builder |
| `actions`, `combat`, `improvise`, `effects` | What each action does at each outcome tier |
| `checks`, `danger`, `assess` | The roll, and the exact chance of dying behind each danger label |
| `tide`, `death` | The dive clock, resurrection and survival rewards |
| `beats`, `progress` | The story spine, experience, levels and ranks |
| `scene`, `labels`, `place` | The 3 to 5 choices, their authored labels, and what is at a place |
| `facts`, `history` | The word-limited summary of what has happened |
| `rng`, `hash` | Named seeded streams (`check`, `damage`, `loot`, `scene`) and the state hash |

Each command clones the state, changes the clone and lists what changed as `Fact`s. Nothing else may be claimed by the narrator.

## `src/content`: the world

`index.ts` exports `WorldContent`: the engine's `WorldDef`, the authored words (`story`, including the opening passage), the world bible (the narrator's cached system text) and the names the narration check needs. Everything specific to one world is under `worlds/<worldId>/` (`ebbDoors`, `emberedSpire`, `threadcallerStation`, `hushAtWellpoint`), including the words for what every world has, such as the name of the clock (`story.words`). `index.ts` lists the worlds the player can pick (`worlds`) and unfinished ones (`drafts`, offered only by `?drafts` on the development server). The engine's own names (`dive`, `tide`, the `city` zone) are the same in every world, so saves hold. `content.test.ts` checks for every world that ids resolve, places are reachable, names are unambiguous and each ending can be played.

## `src/llm`: words only

| Module | Role |
| --- | --- |
| `client`, `models`, `fake` | The `LlmClient` interface, models and prices, and the scripted stand-in |
| `anthropic` | The only file that imports the SDK or reaches the network |
| `understand` | Free text to an `Intent`, every field checked against the scene; otherwise improvise |
| `matcher` | The same without a model, by keywords and aliases |
| `narrate`, `extract`, `check` | Prose, the list of facts it states, and the comparison with the engine |
| `template` | Plain sentences from the facts, used with no key and as the fallback |

The player's words are never sent to the narrator. The opening passage is the first entry of the narrator's history, so the names in it pass the keyword check for the first turns. The extraction pass still checks items, actors and places.

## `src/persist`, `src/ui`, `src/harness`

- `persist`: one versioned save per world (`lokis-dream.save.v1` for The Ebb Doors, `lokis-dream.save.v1.<worldId>` for the others), settings and token count, and the API key in an entry of its own. All loads treat stored text as untrusted.
- `ui/store.ts` joins engine, text, model and save. `turnRunner` applies one command; `modelService` holds the client and the key status. Narrations are queued in turn order and dropped when the game is left.
- `ui` layout: on a wide screen actions sit left and state right; on a narrow one both columns dissolve into one ordered column (`display: contents`). Regions have fixed heights so nothing moves between turns, and messages lie over the page.
- `?fake` (development server only) plays with a scripted model; `?fake=slow|auth|credit|rateLimit|refusal` fails that way. The build leaves it out.
- `harness`: six bots play seeded games headless (`npm run sim`), with `--world` to pick the world and `--trace` to read one run.
