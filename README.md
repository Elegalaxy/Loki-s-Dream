# Loki's Dream

A text RPG in preset worlds. A deterministic engine owns the state and rules (stats, items, location, NPCs, quests, danger, death). Claude, if you give the game a key, only turns free text into actions and narrates the results. Without a key the game is fully playable with built-in text.

There are four worlds, each with six story beats, three endings, about 60 to 120 turns and a saved game of its own:

- **The Ebb Doors**: a harbour city where doors stand on the seabed at low tide, and licensed divers clear them before the water returns.
- **The Embered Spire**: an eight-tier city on a mountain with a sleeping god under it, where you climb after your brother while your breath lasts.
- **Threadcaller Station**: a relay station shut for forty years, where you find out who still answers its calls while your suit’s charge lasts.
- **The Hush at Wellpoint**: a grim fishing town that makes you welcome, where at low water the wells whisper your name.

## Run it

Needs Node.js.

```bash
npm ci
npm run dev       # then open the address Vite prints
```

| Command | What it does |
| --- | --- |
| `npm run build` | Typecheck and build to `dist/`. Paths are relative, so it can be served from a sub-path. |
| `npm test` | All tests. None calls a real model. |
| `npm run typecheck` / `npm run lint` | TypeScript and oxlint. |
| `npm run sim -- --runs 500 --bot all --seed x` | Headless balance run (about 15 minutes). Add `--world emberedSpire`, `--world threadcallerStation` or `--world hushAtWellpoint` for another world. |

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: tests, build, then publish `dist/` to GitHub Pages. One-time setup in the GitHub repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

All project pages of one GitHub account share a web origin, so another page on that origin could read a saved key. Use a key with a low spend limit.

## Add your key (optional)

1. Create a Claude API key in the Anthropic Console. Use one limited to a single workspace, with a spend limit and an expiry.
2. In the game, open **Settings**, paste the key, press **Save**, then **Test** (one very small paid call).
3. Pick a narrator model.

The key is kept in your browser's local storage and sent only to Anthropic. It is not in the save file or any log. Anyone who can use that browser can read it. **Remove** erases it. Never put a key in this repository.

## Cost

These are estimates from list prices checked on 2026-12-22. **They are not measured: no real call has been made yet**, and the prompt-cache hit rate is not measured either. Settings shows the tokens actually used and their estimated cost.

| Narrator | Per turn | 100 turns |
| --- | ---: | ---: |
| Haiku 5.5 | about $0.001 | about $0.10 |
| Sonnet 5.6 (default) | about $0.012 | about $1.20 |
| Opus 5.6 | about $0.024 | about $2.40 |

## Docs

- [doc/GAME_DESIGN.md](doc/GAME_DESIGN.md): rules and numbers.
- [doc/ARCHITECTURE.md](doc/ARCHITECTURE.md): how the code is put together.
- [doc/plans/](doc/plans/): the build plan and its progress.

## Archived first version

The Flutter + Firebase version (where the model owned the game state) is kept on branch `archive/flutter-v1` and tag `flutter-v1-final`.
