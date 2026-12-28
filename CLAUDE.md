@HANDOFF.md

# CLAUDE.md

Guidance for Claude Code in this repository. Machine-wide rules (agent routing, the UI/UX guide, worktrees) live in `~/.claude/CLAUDE.md` and are not repeated here.

## Workflow

- **Worktrees:** follow the machine-wide worktree rule. Never edit the shared main checkout for implementation work.
- **Commit and push each finished stage:** when a stage, plan part or main function is finished (typecheck, tests and lint pass), run `git fetch origin`, rebase onto `origin/main`, commit, and push to `origin/main` before starting the next one. One commit per finished piece. Never force-push. Tell implementers this rule in every brief.
- **Handoff (shared with Cursor):** read `HANDOFF.md` before starting work; Cursor may have changed things. Overwrite it only after a milestone or when the user says "handoff": under 50 lines, with Last Updated By, Current Goal, Recent Changes and files touched, Active Decisions / Constraints, and Exact Next Step. Replace, do not append.

## Docs are the source of truth

- `doc/GAME_DESIGN.md`: rules and numbers. Rules carry `[CONFIRMED]` / `[PROVISIONAL]` / `[LATER]` / `[OPEN]` tags. Don't change a `[CONFIRMED]` rule without a user decision. If evidence needs different numbers, change the design doc first, then the code.
- `doc/plans/YYYY-MM-DD-<topic>.md`: step-by-step plans. Each step has a Status (`todo`, `done`, `verified`, `failed`, `blocked`). When finishing a step, set its Status and add a dated Progress line.
- `doc/ARCHITECTURE.md` (optional): module walkthroughs and milestone notes that are too long for this file.
- Portfolio brief: `../docs/ideas/lokis-dream.md`. Keep it and `../docs/ideas/README.md` aligned when the concept, scope or status changes.

## Commands

The same set as the sibling games. Run `npm ci` once in a fresh checkout or worktree.

```bash
npm run dev                 # Vite dev server
npm run build               # tsc -b && vite build
npm run typecheck           # tsc -b
npm run lint                # oxlint
npm test                    # vitest run (all tests)
npx vitest run <path>       # one test file
npx vitest run -t "<name>"  # one test by name
npm run sim -- <args>       # headless harness CLI (tsx src/harness/cli.ts)
```

## Architecture

A text RPG in preset worlds, built with TypeScript + React + Vite, no backend. The deterministic engine (`src/sim`) owns all state and rules; the LLM only maps free text to engine actions (understand) and turns engine results into prose (narrate).

Layers under `src/`, with import rules **enforced by `tests/architecture.test.ts`**:

- `src/sim`: pure, deterministic game rules. May import only `src/sim` (tests may also import `vitest`). Banned outside tests: `Math.random`, `Date`, `performance.now`, `console`, browser storage, `process`, DOM globals and `fetch`, React, `node:*`. All randomness goes through the seeded named streams in `rng.ts`.
- `src/content`: data definitions (worlds, arcs, items, NPCs). May import sim types. No UI, persist, harness, llm or I/O.
- `src/llm`: prompt builders, the `LlmClient` interface, the provider adapter (`anthropic.ts`, the only file that imports `@anthropic-ai/sdk` or reaches the network), JSON parsing and validation, template narration, and the narration check. May import sim and content types. No React, persist, harness or storage. It receives the API key as an argument and never reads or stores it.
- `src/harness`: Node CLI and batch runner for balance testing. Must not import `ui` or `persist`. May use `src/llm` template narration and the `LlmClient` interface with a scripted fake, never the real network adapter.
- `src/persist`: versioned saves, one per world (`lokis-dream.save.v1` for the Ebb Doors, `lokis-dream.save.v1.<worldId>` for the others), and the local API-key storage. May import only sim types.
- `src/ui`: React components and the store. Must not import `harness`. The only layer that wires `llm`, `sim` and `persist` together.
- `src/main.tsx` is the entry point, not a layer. Nothing may import from sibling game projects.

## Conventions

- Same seed + same commands give the same run (`stateHash`). Changing RNG draw order, tick order or content numbers changes hashes and fixtures; treat that as a deliberate change.
- Every number that changes behaviour lives in `src/content` (or `src/sim/constants.ts`), never inline in sim logic.
- Unit tests sit next to the source as `*.test.ts`. Files open with a short header comment explaining the module's rules.
- Debug output uses `[DEBUG <area>]`-prefixed lines (see `src/ui/debug.ts`).

## Project-specific rules

- **Never commit an API key or `.env`.** The first version leaked a Gemini key this way. `.env` and `.env.*` are gitignored (only `.env.example` is allowed); check `git status` before every commit. No key in source, tests, fixtures, logs or debug output.
- **Bring your own key.** The player enters their key in settings. It is stored only in the browser (local storage) and sent only to the model provider. It is never part of the save file, never logged, and never sent anywhere else.
- **Narration never changes state.** Only `src/sim` mutates state. LLM output is text (and a parsed action choice); the engine validates every action the LLM proposes against the current scene. Narration that states an item, death, location or fact the engine did not produce is rejected and regenerated, then falls back to a plain template line.
- **Tests never call a real model.** Unit tests and the harness use a scripted fake `LlmClient`.
- **Original worlds only.** No existing work's world, characters or names.
- The archived Flutter version lives on branch `archive/flutter-v1` and tag `flutter-v1-final`. Read it with `git show flutter-v1-final:<path>`; never check it out in this folder.
