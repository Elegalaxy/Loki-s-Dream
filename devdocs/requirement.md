
# Product Requirements Document (PRD): AI-Driven Sandbox Adventure

## 1. Executive Summary

A dynamic, text-based RPG where the narrative and environment visuals are generated in real-time by AI based on player decisions. The game provides a guided but open-ended experience by offering 3-5 contextual choices per turn, plus an open text input for custom actions. All custom actions are validated by an AI "Judge" to ensure lore and physical consistency before advancing the state.

## 2. Tech Stack Architecture

* **Frontend Client:** Flutter (Targeting Web/PWA natively, structurally ready for iOS/Android).
* **Backend Runtime:** None for MVP. The Flutter client talks directly to Firestore and the AI providers. (Future-state: thin backend may be introduced for AI key protection and counter integrity; see implementation_stages.md Stage 13.)
* **Database & Real-time State:** Firebase Firestore.
* **Asset Storage:** Firebase Cloud Storage (for hosting generated images, used from Stage 9 onward).
* **AI Providers (Google AI Studio):**
  * Text/Logic/JSON: **Gemini 2.5 Flash** by default (configurable per save via Settings).
  * Visuals: **Imagen 3 Fast** (`imagen-3.0-fast-generate-001`), used from Stage 9.

## 3. Core System Loops

### The Standard Turn Loop (Pre-set Choice)

1. Player taps a pre-set choice in the Flutter UI.
2. Flutter sets the active save's `status` to `processing_action` in Firestore (this locks the UI via the realtime listener).
3. Flutter (in-process) formats the choice + player state + recent history and calls the Gemini Story Engine directly.
4. Gemini returns the new narrative, updated state, new choices, and (from Stage 9) a visual prompt as strict JSON.
5. (Stage 9+) Flutter asynchronously calls the Imagen API with the visual prompt and uploads the image to Firebase Storage to obtain a URL.
6. Flutter writes the new scene + player_state + history append + incremented turn back into Firestore, and resets `status` to `idle`.
7. UI updates seamlessly via the Firestore realtime listener.

### The Custom Action Loop (The "Judge" Check) — Stage 10

1. Player types a custom action.
2. Flutter calls Gemini with the **Judge Prompt** (checking physical/lore validity against the active save's pinned/latest world version).
3. **If Invalid:** Flutter writes `{ "rejection_reason": "narrator dialog..." }` into the save's `current_scene` and resets `status` to `idle`. UI renders the rejection.
4. **If Valid:** Flutter forwards the action into the Standard Turn Loop (Step 3 above).

## 4. Database Schema (Firestore)

### Collections Overview

| Collection | Purpose |
|---|---|
| `users/{uid}` | User profile (handle, displayName, timestamps). |
| `usernames/{handleLower}` | Uniqueness claim: maps a normalized handle to its owning `uid`. |
| `worlds/{worldId}` | World template metadata, current draft, visibility, counters. |
| `worlds/{worldId}/versions/{versionId}` | Immutable published snapshots. |
| `worlds/{worldId}/reports/{reportId}` | Abuse reports. |
| `favorites/{uid}/items/{worldId}` | Per-user favorite worlds. |
| `tagsCatalog/{categoryId}` | Curated category list (read-only). |
| `sessions/{uid}/saves/{saveId}` | Per-user multi-session save slots. |

### `users/{uid}`

```json
{
  "uid": "abc123",
  "handle": "loki_player",        // unique, lowercase, [a-z0-9_], 3-20 chars
  "displayName": "Loki",          // free-form, 1-30 chars
  "createdAt": "<timestamp>",
  "updatedAt": "<timestamp>"
}
```

### `usernames/{handleLower}`

```json
{ "uid": "abc123" }
```

> Created in the same client transaction as the `users/{uid}` doc to atomically claim the handle. Security rules forbid creating a `usernames/{h}` doc whose `uid` differs from the requester.

### `worlds/{worldId}`

```json
{
  "authorUid": "abc123",
  "authorHandle": "loki_player",
  "authorDisplayName": "Loki",
  "visibility": "public",          // ENUM: private | unlisted | public
  "currentVersionId": "v3",        // id of the latest immutable version
  "draft": {                       // editable working copy (Identity/Setting/Player only)
    "identity": {
      "title": "Shattered Realms",
      "tagline": "A broken world after the gods fell silent.",
      "synopsis": "Long-form paragraph...",
      "coverPrompt": "A ruined cathedral at dusk, cinematic lighting.",
      "categories": ["Fantasy", "Post-apocalyptic"],   // from tagsCatalog
      "detailTags": ["divine-fall", "low-magic", "exploration"]
    },
    "setting": {
      "era": "Post-cataclysm medieval",
      "techLevel": "Medieval",
      "magicSystem": "Rare and dangerous",
      "tone": ["Grim", "Heroic"],
      "themes": ["Survival", "Mystery"],
      "factions": ["The Ashen Order", "Free Cities", "Wild Reavers"],
      "cosmology": "Optional free-text...",
      "languagesCultures": "Optional free-text...",
      "loreCanon": "The actual lore_context fed to the model."
    },
    "player": {
      "playerName": "the traveler",
      "archetype": "Drifter",
      "backstory": "Free-text...",
      "startingLocation": "An abandoned waystation at the edge of the wastes.",
      "startingInventory": ["worn cloak", "iron dagger"],
      "startingHealth": 100,
      "abilities": "Optional free-text...",
      "goals": "Optional free-text..."
    }
  },
  "stats": {
    "plays": 0,
    "favorites": 0,
    "reports": 0
  },
  "createdAt": "<timestamp>",
  "updatedAt": "<timestamp>"
}
```

### `worlds/{worldId}/versions/{versionId}`

```json
{
  "versionId": "v3",
  "publishedAt": "<timestamp>",
  "identity":  { /* immutable snapshot */ },
  "setting":   { /* immutable snapshot */ },
  "player":    { /* immutable snapshot */ }
}
```

> Versions are append-only. The newest version id is mirrored to `worlds/{worldId}.currentVersionId`. The `draft` continues to be edited; saving "Publish" creates a new version document.

### `worlds/{worldId}/reports/{reportId}`

```json
{
  "reporterUid": "abc123",
  "reason": "ENUM: spam | offensive | broken | other",
  "details": "Free-text up to 500 chars.",
  "createdAt": "<timestamp>"
}
```

### `favorites/{uid}/items/{worldId}`

```json
{ "favoritedAt": "<timestamp>" }
```

### `tagsCatalog/{categoryId}`

```json
{ "label": "Fantasy", "order": 1 }
```

### `sessions/{uid}/saves/{saveId}`

```json
{
  "saveId": "save_001",
  "label": "Run 1 - cautious approach",                       // user-editable
  "worldId": "shattered_realms_id",
  "versionMode": "pinned",                                     // ENUM: pinned | latest
  "pinnedVersionId": "v3",                                     // present when versionMode == pinned
  "status": "idle",                                            // ENUM: idle | processing_action | rejected | game_over (see §12)
  "current_turn": 12,
  "player_state": {
    "health": 100,
    "inventory": ["rusty sword", "gold coin"],
    "location": "Dark Forest",
    "lore_context": "Snapshot of world.setting.loreCanon at game-start",
    "status_effects": [                                         // see §13
      { "type": "bleeding", "severity": "mild", "turns_remaining": 3 }
    ]
  },
  "current_scene": {
    "narrative_text": "The goblin snarls at you...",
    "image_url": "gs://bucket-name/images/scene_12.jpg",
    "choices": [
      { "text": "Attack", "archetype": "aggressive", "danger_level": "risky" },
      { "text": "Run",    "archetype": "cautious",   "danger_level": "normal" },
      { "text": "Charge the dragon alone", "archetype": "gambit", "danger_level": "lethal", "is_catastrophic": true }
    ],
    "rejection_reason": null,
    "last_damage_delta": -15,                                  // see §11.4; UI shows toast
    "last_wildcard": null                                      // mirrors any wildcard fired this turn (see §14)
  },
  "history": [
    {
      "turn": 11,
      "action": "Walked into the forest",
      "archetype": "cautious",
      "result": "Found a goblin",
      "snapshot": {                                            // pre-action snapshot for rewind (see §12.2)
        "health": 100,
        "inventory": ["rusty sword", "gold coin"],
        "location": "The forest edge",
        "status_effects": []
      }
    }
  ],
  "settings": {
    "model_id": "gemini-2.5-flash"
  },
  "gameOptions": {                                              // see §11
    "difficulty": "standard",                                   // changeable mid-game
    "deathModel": "permadeath",                                 // locked at game-start
    "lethalWarning": "subtle"                                   // locked at game-start
  },
  "createdAt": "<timestamp>",
  "updatedAt": "<timestamp>"
}
```

## 5. API Integrations & Prompt Engineering

The Flutter client must enforce strict JSON outputs from the Gemini endpoint and validate every response before writing to Firestore.

### API 1: The Judge (Validation)

* **Input:** Player state, previous scene context, user's custom text input.
* **System Prompt:** *"You are the Game Master enforcing physics and lore. The player attempts: [Input]. Given their state: [State] and context [Lore], is this possible? If no, provide an in-character narrator reason."*
* **Output Schema (JSON):**
```json
{
  "is_valid": boolean,
  "rejection_reason": "string (null if valid)"
}

```



### API 2: The Story Engine (Generation)

* **Input:** Validated player action, sliding window of the last 5 turns, current player state (including active status effects), world tone/themes (for archetype biasing — see §5.1), and the save's current `difficulty` setting (see §11).
* **System Prompt:** Advance the story based on the player's action. Apply realistic consequences (damage, healing, status effects, item gain/loss) calibrated to the difficulty. Provide 3 to 5 contextual choices, each from a distinct strategic archetype (see §5.1) and tagged with a `danger_level`. Occasionally fire a creative wildcard event biased by the player's chosen archetype (see §14).
* **Output Schema (JSON):**
```json
{
  "narrative_text": "string",
  "updated_state": {
    "health": number,                  // absolute new value, 0-100
    "inventory": ["string"],
    "location": "string",
    "status_effects": [                // see §13
      { "type": "string", "severity": "mild | moderate | severe", "turns_remaining": number }
    ]
  },
  "damage_delta": number,              // signed; positive = damage taken, negative = healed, 0 = no change
  "next_choices": [
    {
      "text": "string",
      "archetype": "aggressive | cautious | strategic | creative | greedy | gambit | stealthy | diplomatic",
      "danger_level": "normal | risky | lethal",
      "is_catastrophic": boolean    // optional; only meaningful when danger_level == "lethal" (see §11.3)
    }
  ],
  "wildcard_event": {                   // optional; only present when one fires (see §14)
    "label": "string",
    "summary": "string"
  } | null,
  "image_generation_prompt": "string (Stage 9 onward; null otherwise)"
}

```

### 5.1 Choice Archetype System

Each pre-set choice is tagged with a **strategic archetype** so the player is presented with meaningfully divergent paths rather than surface-level variations of the same action.

**Archetype catalog (8):**

| Archetype | Player intent |
|---|---|
| `aggressive` | Direct force, combat, confrontation |
| `cautious` | Defend, retreat, observe, minimize risk |
| `strategic` | Plan, prepare, gather information first |
| `creative` | Unconventional, lateral, surprising solution |
| `greedy` | Loot, exploit, self-interest |
| `gambit` | High-risk, high-reward bold move |
| `stealthy` | Sneak, bypass, deceive, ambush |
| `diplomatic` | Talk, negotiate, persuade |

**Selection rules:**
* **Anchors (always present):** `aggressive` and `cautious` are included on every turn by default — they represent the universal "fight" vs "back off" axis.
* **Contextual fill (1-3 more):** Gemini picks the remaining archetypes from the catalog based on what fits the current scene. No archetype is used twice in the same turn.
* **World-tone override:** the active world's `tone` and `themes` (Section 8) are passed into the prompt and may replace an anchor when the genre demands it. Example: a slice-of-life world may swap `aggressive` for `diplomatic` as a default anchor; a horror world may swap `aggressive` for `stealthy`.

**Visibility:** archetype labels are **not** shown in the UI. The choice text alone communicates intent. The archetype field is stored in Firestore (and the history) for future use (analytics, alignment tracking, prompt context).

**Validation:** the client must reject any choice whose `archetype` is not one of the 9 catalog values. Total choices must be 3-5. No archetype may repeat within a single `next_choices` array.



## 6. Frontend Requirements (Flutter)

* **Authentication:** Google sign-in is required at app start (see Section 7). No anonymous play. First-time sign-ins are routed to a profile setup screen for picking a unique handle and display name.
* **App Shell Navigation:**
  * **Library Screen (home):** Browse community public worlds + author's own worlds + saved games.
  * **World Detail Screen:** Read world description; start new game (choose pin-to-version vs always-latest); favorite/report.
  * **World Builder Screen:** Form-based authoring (Identity / Setting / Player tabs); save draft; publish creates a new immutable version.
  * **Game Screen:** Active save play surface.
  * **Settings Screen:** Account, model selection, app preferences.
* **Game UI Components:**
  * **Scene Image:** Top half of screen. Fade-in animation and skeleton loader while `status == processing_action` (post-Stage 9).
  * **Narrative Scroll:** Middle section. Auto-scrolls to latest text.
  * **Interaction Zone:** Bottom section. Dynamic buttons from `current_scene.choices`. Custom text input unlocks after the Judge stage (Stage 10).
* **State Management:** UI binds directly to the Firestore save-doc stream. If `status` changes to `processing_action`, disable all inputs immediately to prevent race conditions. If `rejection_reason` is populated, render it in a distinct color (e.g., red/italic) above the input box.

---

## 7. Authentication & User Profile

* **Providers:** Google Sign-In **and** Email/Password (Firebase Auth). Both are supported from MVP.
* **Required at first launch.** Anonymous auth is intentionally not supported (publishing, attribution, and report accountability require persistent identity).
* **Account linking:** Firebase Auth account-linking is supported — a user who signed up with Google may add an email/password credential to the same `uid`, and vice versa.
* **Email verification policy:**
  * Verification is **not** required to play or to create private worlds / saves.
  * Verification **is** required for write actions that affect other users: publishing a world (visibility = unlisted or public), submitting a report, or favoriting another author's world.
  * Google sign-ins are treated as verified automatically (Firebase reports `email_verified = true`).
  * Email/password sign-ins must complete the standard Firebase email-verification flow before those gated actions are unlocked. Security rules enforce this via `request.auth.token.email_verified == true` on the relevant writes.
* **Profile fields:**
  * `handle` — unique, normalized lowercase, regex `^[a-z0-9_]{3,20}$`.
  * `displayName` — free-form Unicode, 1-30 chars.
* **Handle uniqueness mechanism (Flutter-only):**
  1. Client begins a Firestore transaction.
  2. Reads `usernames/{handleLower}`. If it exists, abort with "handle taken".
  3. Writes both `users/{uid}` and `usernames/{handleLower}` in the same transaction. Security rules enforce that `usernames/{h}.uid == request.auth.uid` on create.
* **Display name** is freely editable any time; the handle is editable but must always pass the same uniqueness transaction (and the old `usernames/{old}` doc must be deleted in the same transaction).
* **Handle-squatting mitigation:** released `usernames/{h}` documents carry a `releasedAt` timestamp field (always written, even when unused) so that future rules can introduce a reservation window without a schema migration. No reservation window is enforced in MVP.

---

## 8. World System

A **World** is a reusable narrative template defining the lore canon, setting, and starting conditions for the Story Engine. Worlds power the multi-session save-slot model (Section 9) and the community library (Section 10).

### 8.1 World Fields (MVP scope)

Grouped into three editable sections. The editable working copy lives at `worlds/{worldId}.draft`. Publishing snapshots it into an immutable `versions/{versionId}` document.

**A. Identity & Discovery**
* `title`
* `tagline` (one-line pitch)
* `synopsis` (paragraph)
* `coverPrompt` (descriptive prompt for future cover image generation)
* `categories` (array, drawn from `tagsCatalog`; min 1)
* `detailTags` (array, free-form user-defined; max 10)

**B. Setting & Lore**
* `era` (free-text label, e.g. "Late medieval", "Cyberpunk 2090")
* `techLevel` (enum: Stone-age / Medieval / Renaissance / Industrial / Modern / Futuristic / Mixed)
* `magicSystem` (enum or free-text: None / Rare / Common / Wild / custom)
* `tone` (multi-select: Dark / Whimsical / Grim / Heroic / Tragic / Comedic / Romantic / Mysterious)
* `themes` (multi-select: Survival / Exploration / Mystery / War / Romance / Political / Horror / Discovery)
* `factions` (array of strings)
* `cosmology` (free-text, optional)
* `languagesCultures` (free-text, optional)
* `loreCanon` (free-text; this is the canonical lore string fed into the Story Engine as `player_state.lore_context` at game-start)

**C. Player Setup**
* `playerName` (default "the traveler")
* `archetype` (enum: Warrior / Scholar / Rogue / Drifter / Chosen / Custom)
* `backstory` (free-text)
* `startingLocation` (free-text)
* `startingInventory` (array of strings)
* `startingHealth` (int 1-100, default 100)
* `abilities` (free-text, optional)
* `goals` (free-text, optional)

> **Narrative Rules** and **Authorship Metadata** sections are deferred past MVP. Authorship metadata fields (authorUid, counters, timestamps) are still maintained automatically by the system.

### 8.2 Versioning Model

* Each world has a mutable `draft` (the author's working copy) plus an immutable subcollection `versions/`.
* "Publish" copies the current `draft` into a new `versions/{versionId}` doc, sets `currentVersionId`, and stamps `publishedAt`.
* Once created, version docs are **read-only forever**. To "edit a published world", the author edits the draft and publishes again, creating a new version.
* The top-level `worlds/{worldId}` doc itself can change (`draft`, `visibility`, `stats`, etc.), but the version snapshots are frozen.

### 8.3 Visibility Tiers

| Tier | Read access | Listed in discovery? |
|---|---|---|
| `private` | Author only | No |
| `unlisted` | Anyone with the world ID | No |
| `public` | Anyone signed in | Yes |

Authors may downgrade or upgrade visibility at any time. Downgrading from `public` to `private` does not break existing in-progress saves (saves continue reading their referenced version directly).

### 8.4 Tags

* **Categories:** curated, predefined, sourced from `tagsCatalog`. Examples: Fantasy, Sci-Fi, Horror, Mystery, Romance, Comedy, Cyberpunk, Post-apocalyptic, Historical, Slice-of-life. Authors pick at least one; multi-select allowed.
* **Detail tags:** free-form, user-defined. Up to 10 per world. Normalized to lowercase + hyphenated on save. Used for fine-grained filtering.

### 8.5 Tone & Theme Bias on Choice Archetypes

The `setting.tone` and `setting.themes` arrays are passed into the Story Engine prompt on every turn (see §5.1). They allow Gemini to swap an anchor archetype when the genre demands it.

| Example world tone | Anchor swap suggestion |
|---|---|
| `Slice-of-life`, `Whimsical` | Replace `aggressive` anchor with `diplomatic` |
| `Horror` | Replace `aggressive` anchor with `stealthy` |
| `Mystery` | Replace one anchor with `strategic` or `curious` (when added) |
| Default | Anchors remain `aggressive` + `cautious` |

The replacement is a prompt-level guideline, not a hard rule — Gemini may still surface the original anchors if a specific scene calls for them.

---

## 9. Save Slot System

* The previous single-document-per-user model (`sessions/{uid}`) is replaced by `sessions/{uid}/saves/{saveId}`.
* Each user can create unlimited save slots. Each save is bound to one world.
* When a player taps "New Game" from a world detail screen they choose:
  * **Pin-to-version** — `versionMode = "pinned"`, `pinnedVersionId = world.currentVersionId` at the moment of game-start. Narrative stays stable even if the author publishes new versions later.
  * **Always-latest** — `versionMode = "latest"`. Each turn reads the latest published version, so the world's lore may evolve mid-playthrough.
* Save list UI shows: label, world title, current turn, last played timestamp, version mode badge.
* Save deletion is hard-delete with confirmation.

---

## 10. Community Library

### 10.1 Discovery

* **Library screen** lists `worlds` where `visibility == "public"`.
* **Sort options:** Recently published / Most played / Most favorited.
* **Filter:** by `categories` (single-select from curated) AND/OR by free-text matching against `detailTags`.

### 10.2 Counters

Maintained on `worlds/{worldId}.stats` with Firestore atomic increments:
* `plays` — incremented when a save referencing this world is first created.
* `favorites` — incremented/decremented as users toggle favorites.
* `reports` — incremented per submitted report.

### 10.3 Favorites

* Per-user toggle stored under `favorites/{uid}/items/{worldId}`.
* Author cannot self-favorite (UI rule).

### 10.4 Reports & Takedown

* Any signed-in user (not the author) can submit a report on a public/unlisted world.
* Submission writes a `worlds/{worldId}/reports/{reportId}` doc and increments `stats.reports`.
* No admin moderation queue in MVP. Authors are responsible for taking down their own content.
* Authors can downgrade visibility to `private` or hard-delete a world (which cascades-deletes their own versions and reports; does **not** affect other users' saves, which simply mark the world as "no longer available" on read).

---

## 11. Game Options (per-save)

Each save carries a `gameOptions` block. Some fields are chosen at game-start and locked; others can be changed mid-game.

### 11.1 Fields

| Field | Values | Mutability | Default |
|---|---|---|---|
| `difficulty` | `easy` / `standard` / `harsh` / `brutal` | Changeable mid-game | `standard` |
| `deathModel` | `permadeath` / `rewind` / `resurrection` | Locked at game-start | `permadeath` |
| `lethalWarning` | `none` / `subtle` / `explicit` | Locked at game-start | `subtle` |

### 11.2 Difficulty

`difficulty` is passed into the Story Engine prompt each turn. It calibrates damage scaling, frequency of hostile encounters, and how forgiving outcomes are.

| Level | Damage scaling guidance |
|---|---|
| `easy` | Small mistakes lose 1-5 HP; lethal outcomes are rare and clearly telegraphed. |
| `standard` | Small mistakes lose 5-15 HP; big mistakes can be lethal. (Default.) |
| `harsh` | Mid mistakes lose 20-40 HP; lethal traps are common. |
| `brutal` | One wrong move can kill outright; survival feels earned. |

The difficulty selector lives in the Settings screen (and the Start New Game dialog). Changing it writes `gameOptions.difficulty` to Firestore and takes effect from the next turn.

### 11.3 Lethal Warning

Drives the optional visual hint on choice buttons whose `danger_level == "lethal"`.

| Setting | UI behavior |
|---|---|
| `none` | No indication. Blind risk. |
| `subtle` | Small warning icon (e.g., red `!`) appended to lethal choices. (Default.) |
| `explicit` | Lethal choices show the icon AND open a confirmation dialog when tapped. |

#### 11.3.1 Catastrophic Sub-tier

Within `danger_level == "lethal"`, the Story Engine may flag a choice with `is_catastrophic: true` to mark it as objectively suicidal (near-certain death). This is a **prompt-driven sub-tier**: the field is set by the Story Engine when a choice belongs in a genuinely desperate scene (cornered, last stand, no good options remain). Multiple lethal choices — including a catastrophic one — may appear in the same turn when the scene earns it.

| Setting | Behavior for `is_catastrophic == true` |
|---|---|
| `none` / `subtle` | Identical to a tier-1 lethal — the player cannot distinguish them. The risk lives entirely in the gamble. |
| `explicit` | The confirmation dialog uses graver wording ("This is suicide", "Embrace oblivion") and a stronger icon. |

**Survival rewards (prompt-side).** When the player takes a lethal/catastrophic choice and survives, the Story Engine grants a payoff whose magnitude tracks the tier and whose frequency runs **inverse** to difficulty (so brutal survival earns the biggest payoffs):

| Difficulty | Tier-1 lethal reward odds | Catastrophic reward odds |
|---|---|---|
| `easy` | rarely | almost never |
| `standard` | sometimes | rarely |
| `harsh` | often | sometimes |
| `brutal` | almost always | often, and legendary in flavor |

Rewards manifest through `narrative_text`, `updated_state.inventory`, `damage_delta` (negative for heals), and `status_effects`. A no-reward survival is still valid — sometimes you simply live.

### 11.4 Damage Feedback

Independent of `lethalWarning`. Whenever a turn returns a non-zero `damage_delta`, the UI:
* shows a brief toast/snackbar (e.g., "-25 HP" in red, "+10 HP" in green).
* pulses the HP chip color.
* writes `current_scene.last_damage_delta` so the toast can survive a re-render.

---

## 12. Death Models

Triggered when `player_state.health <= 0` after a turn is applied. The behavior depends on `gameOptions.deathModel`, which is locked at game-start.

### 12.1 Permadeath (default)

* Save's `status` is set to `game_over`.
* UI shows a Game Over overlay; the only action available is "Start New Game" (which opens the New Game dialog to choose options for the next run).
* The dead save remains in Firestore for historical reference unless explicitly deleted by the user.

### 12.2 Rewind

* On death, the save's player_state is restored from the most recent history entry's `snapshot` block (the pre-action snapshot of the last successful turn).
* `current_turn` is decremented by one. The dead history entry is removed.
* `status` returns to `idle` and the player resumes from the last decision point.
* No Gemini call is required.
* Requires every history entry to carry the `snapshot` field (see §4 schema).
* **Transition beat:** the UI plays a brief fullscreen overlay ("REWINDING") with a randomly-chosen in-world flavor line (e.g., "The world folds back. You sense the moment unmake itself.") before returning the player to the prior scene. The line is selected from a small client-side phrase pool — no Gemini call.

### 12.3 Resurrection

* On death, the save's `status` becomes `processing_action` and a special Gemini call is issued with the Resurrection Prompt, which narrates how the player is brought back.
* Penalty applied automatically:
  * `health` reset to 50.
  * Inventory: half the items removed at random (rounded down).
  * `status_effects` cleared and replaced with `{"type": "scarred", "severity": "moderate", "turns_remaining": 5}`.
* The resurrection narrative is appended as a turn in `history` with action `(resurrection)` and the new player_state.
* `status` returns to `idle`.

---

## 13. Status Effects

Modeled on `player_state.status_effects` as an array of objects.

### 13.1 Schema

```json
{ "type": "string", "severity": "mild | moderate | severe", "turns_remaining": number }
```

### 13.2 Catalog (suggested; non-exhaustive)

| Type | Effect description |
|---|---|
| `bleeding` | Loses small HP each turn. |
| `poisoned` | Loses moderate HP each turn; resists healing. |
| `exhausted` | Aggressive/gambit choices have worse outcomes. |
| `scarred` | Applied after resurrection; small negative bias on all rolls. |
| `inspired` | Creative/strategic choices have better outcomes. |
| `blessed` | Small HP regen per turn. |

### 13.3 Lifecycle

* Effects are introduced or removed by Gemini in the turn's `updated_state.status_effects` array.
* Each effect's `turns_remaining` is decremented by Gemini at turn-end; effects with `turns_remaining <= 0` are dropped.
* Effects are fed back into the next turn's prompt so Gemini can apply ongoing consequences.

### 13.4 UI

Active effects are surfaced as small chips beneath the HP/turn/location row in the SceneView. Hovering/tapping a chip can show a description (optional; not required for MVP).

---

## 14. Wildcard / Creative Events

To keep the narrative surprising, Gemini may occasionally fire a **wildcard event** — an unexpected creative beat that breaks routine (e.g., a meteor falls, a long-dead character appears, the room itself shifts).

### 14.1 Trigger Probability (archetype-driven)

The base probability is roughly 1 in 10 turns, but it scales with the player's chosen archetype:

| Player chose archetype | Trigger weight |
|---|---|
| `creative` | x3 (≈ 30%) |
| `gambit` | x2 (≈ 20%) |
| Any other | x1 (≈ 10%) |

These weights are guidance to the model in the system prompt, not enforced server-side.

### 14.2 Sentiment

Wildcards may be:
* **Positive** — unexpected boon (ally appears, hidden cache, blessing).
* **Neutral** — strange omen, weather shift, dreamlike vision.
* **Negative / Catastrophic** — betrayal, sudden ambush, earthquake, plague, divine punishment. May also drive `damage_delta` and/or new `status_effects` alongside the narrative.

The model is explicitly instructed not to favor positive outcomes — catastrophes are valid.

### 14.3 Schema

When a wildcard fires, the turn output includes:

```json
"wildcard_event": {
  "label": "short tag (e.g., 'meteor strike', 'ghostly visitor')",
  "summary": "1-2 sentence description of the unexpected beat",
  "tone": "positive | neutral | negative"
}
```

When no wildcard fires, the field is `null` (or omitted).

### 14.4 UI

When `last_wildcard` is non-null, the SceneView shows a small accent banner above the narrative for one turn. The banner color and prefix label depend on `tone`:

| Tone | Banner color | Prefix |
|---|---|---|
| `positive` | Green | "Boon: ..." |
| `neutral` | Amber | "Wildcard: ..." |
| `negative` | Red | "Catastrophe: ..." |