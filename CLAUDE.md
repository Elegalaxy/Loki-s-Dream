@HANDOFF.md

# CLAUDE.md

Guidance for Claude Code in this repository. Machine-wide rules (agent routing, the UI/UX guide, worktrees) live in `~/.claude/CLAUDE.md` and are not repeated here.

<!--
TEMPLATE: copy this file to a new game's root as CLAUDE.md.
1. Replace every <placeholder>.
2. Delete sections that don't apply yet (for example Commands before the scaffold exists).
3. Keep it short: rules and pointers only. Milestone notes, module walkthroughs and tuning numbers go in doc/ARCHITECTURE.md or doc/GAME_DESIGN.md.
4. Delete this comment.
Also create HANDOFF.md (can be empty) so the @HANDOFF.md import resolves.
-->

## Workflow

- **Worktrees:** follow the machine-wide worktree rule. Never edit the shared main checkout for implementation work.
- **Commit and push each finished stage:** when a stage, plan part or main function is finished (typecheck, tests and lint pass), run `git fetch origin`, rebase onto `origin/main`, commit, and push to `origin/main` before starting the next one. One commit per finished piece. Never force-push. Tell implementers this rule in every brief.
- **Handoff (shared with Cursor):** read `HANDOFF.md` before starting work; Cursor may have changed things. Overwrite it only after a milestone or when the user says "handoff": under 50 lines, with Last Updated By, Current Goal, Recent Changes and files touched, Active Decisions / Constraints, and Exact Next Step. Replace, do not append.

## Docs are the source of truth

- `doc/GAME_DESIGN.md`: rules and numbers. Rules carry `[CONFIRMED]` / `[PROVISIONAL]` / `[LATER]` / `[OPEN]` tags. Don't change a `[CONFIRMED]` rule without a user decision. If evidence needs different numbers, change the design doc first, then the code.
- `doc/plans/YYYY-MM-DD-<topic>.md`: step-by-step plans. Each step has a Status (`todo`, `done`, `verified`, `failed`, `blocked`). When finishing a step, set its Status and add a dated Progress line.
- `doc/ARCHITECTURE.md` (optional): module walkthroughs and milestone notes that are too long for this file.
- Portfolio brief: `../docs/ideas/<idea>.md`. Keep it and `../docs/ideas/README.md` aligned when the concept, scope or status changes.

## Commands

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

<One or two sentences: what the game is and the stack (for example TypeScript + React + Vite, no backend).>

Layers under `src/`, with import rules **enforced by `tests/architecture.test.ts`**:

- `src/sim`: pure, deterministic game rules. May import only `src/sim` (tests may also import `vitest`). Banned outside tests: `Math.random`, `Date`, `performance.now`, `console`, browser storage, `process`, DOM globals and `fetch`, React, `node:*`. All randomness goes through the seeded named streams in `rng.ts`.
- `src/content`: data definitions. May import sim types. No UI, persist, harness or I/O.
- `src/harness`: Node CLI and batch runner for balance testing. Must not import `ui` or `persist`.
- `src/persist`: versioned save (key `<game>.save.v1`). May import only sim types.
- `src/ui`: React components and the store. Must not import `harness`.
- `src/main.tsx` is the entry point, not a layer. Nothing may import from sibling game projects.

## Conventions

- Same seed + same commands give the same run (`stateHash`). Changing RNG draw order, tick order or content numbers changes hashes and fixtures; treat that as a deliberate change.
- Every number that changes behaviour lives in `src/content` (or `src/sim/constants.ts`), never inline in sim logic.
- Unit tests sit next to the source as `*.test.ts`. Files open with a short header comment explaining the module's rules.
- Debug output uses `[DEBUG <area>]`-prefixed lines (see `src/ui/debug.ts`).

## Project-specific rules

<Rules only this game needs, for example a player-facing CHANGELOG.md, bit-exact math, or a Web Worker. Delete this section if there are none.>
