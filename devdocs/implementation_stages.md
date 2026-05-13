# Implementation Stages: AI-Driven Sandbox Adventure

> **Status legend:** [DONE] = built and verified, [NEXT] = currently being planned/started, [LATER] = future.

## Stage 0 - Project Foundation [DONE]

### Goal
Set up a runnable Flutter + Firebase baseline.

### Deliverables
- Flutter project builds for web locally.
- Firebase project connected (Auth, Firestore enabled).
- Environment variable setup (`.env`, gitignored) loaded via `flutter_dotenv`.

### Exit Criteria
- `flutter run -d chrome` works.
- App reads `GEMINI_API_KEY` from `.env`.

---

## Stage 1 - Core Session Model + Realtime Wiring [DONE]

### Goal
Create the Firestore session document and bind Flutter UI to its realtime stream.

### Deliverables
- Anonymous Firebase Auth (interim, will be replaced in Stage 3).
- `sessions/{uid}` document created on first sign-in with hardcoded opening scene.
- Flutter `SessionProvider` listens to the Firestore stream; UI is "dumb".

### Exit Criteria
- Creating a new user produces a valid session document.
- UI reflects Firestore changes in realtime.

---

## Stage 2 - Standard Turn Loop (Pre-set Choices, Text-Only) [DONE]

### Goal
End-to-end choice processing from button tap to updated narrative.

### Deliverables
- Choice tap sets `status=processing_action`, calls Gemini Story Engine, applies result.
- Strict JSON parsing/validation for Gemini output.
- Firestore updates: `current_scene.narrative_text`, `choices`, `player_state`, `history`, `current_turn`.
- Model selection (`settings.model_id`) configurable from a Settings screen.

### Exit Criteria
- One tap advances exactly one turn.
- Inputs lock while processing.
- Malformed model response handled gracefully.

---

## Stage 2.5 - Choice Diversity & Archetypes [DONE]

### Goal
Replace surface-level choice variation with strategically divergent options driven by an 8-archetype catalog.

### Deliverables
- New `Choice` model: `{ text: string, archetype: enum(aggressive, cautious, strategic, creative, greedy, gambit, stealthy, diplomatic) }`.
- Upgrade `current_scene.choices` to `List<Choice>` (Firestore reads remain backward-compatible with legacy `List<String>` data).
- Update Story Engine system prompt:
  - Enumerate the 8 archetypes with brief intents.
  - Require `aggressive` + `cautious` anchors on every turn by default.
  - Allow world `tone`/`themes` (passed in user prompt) to swap an anchor (per PRD §8.5).
  - Forbid duplicate archetypes within a single turn.
- Update `GeminiService` to parse the new object shape and reject responses missing/duplicating archetypes.
- Provider passes world tone/themes hint into the user prompt and persists the chosen archetype into `history` for future analytics.
- `InteractionZone` renders `Choice.text` only (archetype remains hidden in UI per PRD §5.1).
- Update hardcoded opening scene to use new schema.

### Exit Criteria
- Every turn returns 3-5 choices with distinct archetypes; `aggressive` and `cautious` appear by default unless tone overrides.
- Firestore docs containing legacy `List<String>` choices still load without crashing (treated as untagged).
- UI presentation is unchanged from Stage 2 (text-only buttons).

---

## Stage 2.6 - Consequences & Game Options [DONE]

### Goal
Make player choices carry real weight — damage, death, status effects, and occasional creative wildcard events — and expose per-save game options the user can configure.

### Deliverables

**Schema & Models**
- Add `GameOptions` ({ difficulty, deathModel, lethalWarning }) to session.
- Add `StatusEffect` ({ type, severity, turnsRemaining }); embed `status_effects` array into `player_state`.
- Add `DangerLevel` ({ normal, risky, lethal }) field on `Choice`.
- Extend `HistoryEntry` with a pre-action `snapshot` of player_state for rewind support.
- New `SessionStatus.gameOver`.
- Surface `last_damage_delta` and `last_wildcard` on `current_scene` so the UI can react.

**Story Engine prompt updates**
- Inject `difficulty` + currently active `status_effects` into the user prompt.
- Require Gemini to:
  - tag each choice with a `danger_level`.
  - return a signed `damage_delta` per turn.
  - manage `status_effects` lifecycle (introduce, persist, decrement turns_remaining, drop expired).
  - occasionally fire `wildcard_event`, biased by player's chosen archetype (per PRD §14).
- Add a separate Resurrection Prompt for `deathModel == "resurrection"`.

**Provider / Service**
- Death flow handler in SessionProvider:
  - `permadeath` -> set `status = game_over`.
  - `rewind` -> restore from last history snapshot, decrement turn, drop the dead entry.
  - `resurrection` -> call Resurrection Prompt, apply automatic penalty (HP=50, half inventory dropped, `scarred` status effect), append narrative as a turn.
- `applyTurnResult` writes `last_damage_delta` and `last_wildcard` into Firestore.
- `updateDifficulty(level)` writes `gameOptions.difficulty` mid-game.
- `startNewGame(GameOptions)` resets the session document with chosen options and fresh opening scene.

**UI**
- `NewGameDialog` (shown at first launch and on death-with-permadeath): pick difficulty, deathModel, lethalWarning. Death model + lethal warning are locked for the run; difficulty is hot-changeable later.
- `GameOverOverlay`: gates further play when `status == game_over`; offers "Start New Game".
- HP chip color reacts to current HP (green > 60, amber 30-60, red < 30) and pulses on damage.
- Damage toast: short snackbar showing the signed delta (-25 HP red, +10 HP green) when `last_damage_delta != 0`.
- Lethal hint icon on choice buttons (when `lethalWarning != "none"`); confirmation dialog before submitting lethal choice when `lethalWarning == "explicit"`.
- Status effect chips beneath HP/turn/location row.
- Wildcard banner above narrative for one turn when `last_wildcard != null`.
- Settings screen gains a "Difficulty" selector (mid-game changeable).

### Exit Criteria
- A risky/lethal choice can drop the player to 0 HP and trigger the configured death model.
- Permadeath, rewind, and resurrection each work end-to-end with appropriate UI feedback.
- Status effects appear, persist across turns, and are dropped automatically when `turns_remaining` hits 0.
- The wildcard banner fires occasionally and clears on the next turn.
- Difficulty selector in Settings immediately influences subsequent turns.
- Lethal warning setting controls only icon + confirmation behavior; gameplay outcomes are unchanged.

---

## Stage 3 - Auth Migration & User Profile [DONE]

### Goal
Replace anonymous auth with Google **and** Email/Password sign-in + unique handle and display name.

### Breaking Change Notice
This stage **wipes the current anonymous session model**. Existing anonymous `sessions/{anon_uid}` docs are orphaned (the anonymous uid is unreachable once anonymous auth is disabled). Manual cleanup is recommended: in the Firebase Console -> Firestore, delete the `sessions/` collection before testing Stage 3. From this stage forward, sign-in is required.

### Firebase Console prerequisites
1. Authentication -> Sign-in method:
   - **Disable** Anonymous.
   - **Enable** Google.
   - **Enable** Email/Password.
2. (Optional) Verify the Google OAuth web client is auto-created.

### Deliverables (implemented)
- `AuthService` rewrite: web Google sign-in via `signInWithPopup`, email/password sign-in/sign-up, password reset, verification send/reload, sign-out, `userChanges` stream. Mobile Google sign-in deferred until native packages are wired (web-first MVP).
- `UserProfile` model + handle/displayName validators (PRD §7).
- `UserService` with atomic `claimProfile` and `changeHandle` transactions (writes `users/{uid}` + `usernames/{handleLower}` together). `usernames` doc carries `releasedAt: null` placeholder for future squat mitigation.
- `SignInScreen`: Google button (web only) + Sign-in / Create-account tabs + forgot-password.
- `ProfileSetupScreen`: shown once when a user has no `users/{uid}` doc.
- `AuthGate` app-level router: Loading → SignIn → ProfileSetup → `SessionProvider.bootstrap` → **[HomeShell](lib/screens/home_shell.dart)** (hub with sidebar: My worlds / Library, Resume + New game). `SessionProvider.clear` runs on sign-out **after the frame** (no `notifyListeners` during `StreamBuilder.build`).
- `SessionProvider` refactored: `bootstrap(uid)` is called by the gate; `clear()` tears down on sign-out (cancels stream, resets in-memory state); idempotent when already clean.
- Settings screen: Account (display name; **handle locked** after profile setup), Advanced seed, Sign out.
- `firestore.rules` written for `users`, `usernames`, `sessions` (and `sessions/{uid}/saves/{saveId}` placeholder). Deploy with `firebase deploy --only firestore:rules`.

### Deferred to later stages
- Mobile-platform Google sign-in (needs `google_sign_in` package; not blocked by this stage).
- Account linking (Google ↔ Email/Password under same uid).
- Email-verification gate on publish to **public/unlisted** worlds (Stage 5 rules + client). Account linking still deferred.

### Exit Criteria
- Signing in twice on the same Google or email account does not create duplicate profiles.
- Two users cannot claim the same handle (UserService transaction + rules both block it).
- Sign-out clears in-memory state and unsubscribes Firestore streams.
- Unverified email/password users can play and create private content; publish/report gates land in Stages 5-8.

---

## Stage 4 - World Schema + Preset Library [DONE]

### Goal
Introduce the `worlds/{worldId}` collection plus 5 author-curated default worlds players can pick from.

### Deliverables (implemented)
- `World` + `WorldVersion` models matching PRD §8.1 (Identity/Discovery on the top doc; Setting/Lore + Player Setup in `versions/{versionId}` subdoc).
- 5 curated preset worlds (`lib/data/preset_worlds.dart`) with stable doc ids:
  - `preset_embered_spire` (fantasy / grim)
  - `preset_threadcaller_station` (sci-fi / philosophical)
  - `preset_hush_at_wellpoint` (horror / grim)
  - `preset_sunday_market` (slice-of-life / lighthearted)
  - `preset_saltbones_reach` (post-apocalyptic / balanced)
- `WorldService` with `watchPublicWorlds`, `watchWorld`, `watchCurrentVersion`, and an **idempotent** `seedPresets(UserProfile)` that denormalizes the seeder's real handle + displayName onto each preset.
- `LibraryScreen` listing public worlds (newest first, no filters yet — those land in Stage 7).
- `WorldDetailScreen` rendering all Identity/Setting/Player fields read-only, plus a wired-up "Try this world (resets your current save)" CTA.
- Wire-now play path: `SessionService.resetSessionFromWorld` + `SessionProvider.startNewGameFromWorld`. World tone + themes are denormalized onto the session doc via a new `WorldRef` field and threaded into every subsequent Gemini turn prompt.
- Synthetic opening scene built from `worldOverview + playerStartingDescription` (no extra Gemini call at start; first real turn uses world context).
- Settings → Advanced section adds a re-triggerable "Seed preset worlds (idempotent)" button. Library empty state is informational only.
- `firestore.rules` extended with `worlds/{worldId}` + `worlds/{worldId}/versions/{versionId}` rules covering public/unlisted/private read tiers and author-only writes. Version immutability is enforced as author-only-update for now (relaxed for preset reseeds; Stage 7 will harden).

### Preset Ownership Note
Without a backend, preset seeding is triggered from the app. The seeder's `(uid, handle, displayName)` is recorded as the author on every preset. In practice this means you (the first admin) appear as the author on all five presets. This is fine for MVP and can be revised later via direct Firestore writes if a true "system" attribution is needed.

### Deferred (later stages)
- Filtering, sorting, counter increments (Stage 7).
- Multi-save support — Stage 4 still uses the single-session doc; "Try this world" overwrites it. Stage 6 introduces `sessions/{uid}/saves/{saveId}`.
- World builder UI (Stage 5 — see below).

### App shell note (post–Stage 4)

- **Home** is `HomeShell`, not the game. **GameScreen** is pushed from Resume or after "Try this world".
- **New game** (dialog) lives on the home session bar, not the game AppBar. **GameOverOverlay** still offers Start New Game for permadeath.

### Exit Criteria
- Library screen lists all seeded preset worlds for any signed-in user.
- Tapping a world opens its detail screen with full content.
- "Try this world" overwrites the current save and lands you on the world's synthesized opening scene with tone + themes flowing into the next Gemini turn.

---

## Stage 5 - World Builder (Form Mode) [DONE]

### Goal
Let users create their own worlds via a structured form covering Identity, Setting, and Player sections (PRD §8.1).

### Deliverables (implemented)

- `WorldDraft` model + `TagCatalog` curated categories (`lib/models/world_draft.dart`, `lib/data/tag_catalog.dart`). Draft stored on `worlds/{worldId}` as a `draft` map; listing fields (`title`, `shortDescription`, `longDescription`, `tagCategories`, `detailTags`) stay in sync on save for **My worlds** cards.
- `WorldService.createWorld`, `getWorld` / `watchWorld`, `watchWorldsAuthoredBy`, `saveDraft`, `publishWorld` (new `versions/{versionId}` id per publish, updates `currentVersionId`). `publish` maps draft → existing `WorldVersion` shape for Story Engine / World Detail compatibility.
- `WorldBuilderScreen`: TabBar (**Identity** / **Setting** / **Player**), debounced autosave (~800ms), visibility selector (private default), **Publish** (blocks public/unlisted if email not verified).
- **My worlds:** FAB **New world** opens builder; owned non-preset cards include **Edit** (builder). Presets open read-only detail only (no builder entry from list).
- `World` gains optional `draft` parse from Firestore; `WorldListCard` optional edit affordance.
- Rules: worlds cannot be escalated **private → public/unlisted** without `request.auth.token.email_verified` (Google counts as verified).

### Deferred / follow-ups

- `tagsCatalog` Firestore collection + dynamic category picker (Stage 7).
- True version immutability (no author `update` on `versions/*`) once preset pipeline stops using in-place version refresh.
- Full PRD §8.1 field parity (e.g. `coverPrompt` image flow in Stage 9).

### Exit Criteria

- Author creates a private world, edits all three tabs, sees autosave, publishes, and sees **World detail** + **Try this world** work with the new version.
- Unverified email/password cannot set world to public or unlisted (client + rules).

---

## Stage 6 - Save Slot System [LATER]

### Goal
Migrate the single-session model to per-world multi-save slots.

### Deliverables
- New collection: `sessions/{uid}/saves/{saveId}` carrying all play state (status, current_turn, player_state, current_scene, history, settings).
- New game flow: World detail -> "New Game" -> choose `versionMode` (pinned/latest) -> spawn save -> open Game screen.
- Save list screen ("Continue") on home: list, label, last-played, resume.
- Save deletion with confirmation.
- Game screen reads/writes the active save doc instead of the old session doc.

### Exit Criteria
- A user can have multiple saves across the same and different worlds simultaneously.
- Pinned saves continue to use their snapshotted version even after the author publishes a newer version.
- Latest-mode saves immediately see new published versions.

---

## Stage 7 - Publishing & Discovery [LATER]

### Goal
Activate the public community library with filtering, counters, and favorites.

### Deliverables
- Visibility tier UI: private / unlisted (shareable link) / public.
- `tagsCatalog/{categoryId}` collection seeded with curated categories.
- Library screen filters: category dropdown + free-text detailTag search.
- Sort: Recent / Most played / Most favorited.
- `stats.plays` increment when a save is first created against a world (transactional).
- `favorites/{uid}/items/{worldId}` toggle + `stats.favorites` increment/decrement.
- Author cannot favorite their own world.
- Security rules:
  - `worlds/{worldId}` read: public always, unlisted always (read by ID), private only by author.
  - `worlds/{worldId}` write: author-only; field-level validation on `visibility`.
  - `versions/{versionId}` immutable after create.

### Exit Criteria
- Non-author users see only public worlds in discovery.
- Filters return correct subsets.
- Counters move atomically without double-counting on rapid taps.

---

## Stage 8 - Report & Takedown [LATER]

### Goal
Lightweight community moderation surface.

### Deliverables
- Report button on world detail screen (signed-in non-author users only).
- Report dialog: reason enum + free-text details.
- Writes `worlds/{worldId}/reports/{reportId}` + increments `stats.reports`.
- Author dashboard shows their worlds with `stats.reports` visible.
- Author actions: unpublish (set visibility=private), delete world.
- World deletion: cascade-delete versions + reports the author owns; other users' saves show a "World no longer available" placeholder on read.

### Exit Criteria
- A user can submit a report.
- Rate limiting prevents the same user from reporting the same world more than once per 24h (enforced by rules or client guard).
- Author can take down their own content.

---

## Stage 9 - Image Generation Pipeline [LATER]

### Goal
Attach Imagen generation + storage to each successful turn.

### Deliverables
- Imagen called asynchronously per turn using `image_generation_prompt` (added back into Story Engine output).
- Image uploaded to Firebase Storage; URL written to `current_scene.image_url`.
- Scene image widget with loading + fade-in transition.
- Graceful fallback if image generation fails.

### Exit Criteria
- New turn reliably produces and displays a new scene image.
- Narrative still updates if image generation fails.

---

## Stage 10 - Custom Action Judge Loop [LATER]

### Goal
Validate free-text custom actions through Judge prompt before story advancement.

### Deliverables
- Custom action input enabled in interaction zone.
- Judge API integration returning `is_valid` + `rejection_reason`.
- Invalid action path writes rejection without advancing turn.
- Valid action path forwards into Story Engine flow.

### Exit Criteria
- Invalid action shows in-character rejection message.
- Valid action advances story exactly as a normal turn.
- No state corruption under rapid repeated inputs.

---

## Stage 11 - UX Hardening + Race Condition Safety [LATER]

### Goal
Make interaction resilient under real usage.

### Deliverables
- Transaction/lock strategy to prevent double-turn processing.
- Debounce/guardrails for repeated taps and rapid custom submits.
- Narrative auto-scroll to newest content.
- Distinct rejection styling (red/italic) implemented.

### Exit Criteria
- Repeated rapid inputs cannot create duplicate turns.
- UI always reflects Firestore truth.

---

## Stage 12 - Observability, Validation, and Error Handling [LATER]

### Goal
Add operational visibility and robust validation.

### Deliverables
- Structured logging for each step (auth, save load, judge, story, image, firestore write).
- Request/response validation for Gemini/Imagen payloads.
- User-safe error messages for recoverable failures.
- Retry policy or fallback flow for transient provider/network failures.

### Exit Criteria
- Failures can be diagnosed from logs without local reproduction.
- Bad AI output never corrupts Firestore document shape.

---

## Stage 13 - Quality, Security, and Release Readiness [LATER]

### Goal
Prepare MVP for stable web release and future mobile extension.

### Deliverables
- Comprehensive Firestore security rules audited end-to-end across `users`, `usernames`, `worlds`, `versions`, `reports`, `favorites`, `sessions`.
- Storage rules for generated image access.
- Test coverage:
  - Unit tests for schema parsing/validation.
  - Function tests for judge/story branching.
  - Widget tests for processing/rejected/idle states.
- Release checklist (env setup, billing/quotas, monitoring alerts).

### Exit Criteria
- Core happy-path and rejection-path tests pass.
- Security rules verified against unauthorized cross-user reads/writes via the rules emulator.
- MVP deployed and manually validated on web.

---

## Stage 14 - Conversational World Builder [FUTURE]

### Goal
Offer an AI-guided alternative to the form-based builder.

### Deliverables
- New "Build with AI" entry point.
- Multi-turn chat loop where the model asks the user questions and refines a draft world spec.
- Backing Firestore draft is updated on each accepted suggestion.
- "Finalize" action commits the AI-built draft into the normal world builder, where the user can review/edit before publishing.

### Exit Criteria
- A user can produce a publishable world purely through conversation.
- The conversation respects content sensitivity settings and includes a safety check before publish.

---

## Suggested Build Order

1. ~~Stage 2.5 (Choice Diversity)~~ — [DONE]
2. ~~Stage 2.6 (Consequences & Game Options)~~ — [DONE]
3. ~~Stage 3 (Auth Migration)~~ — [DONE]
4. ~~Stage 4 (World Schema + Presets)~~ — [DONE]
5. ~~Stage 5 (World Builder Form)~~ — [DONE]
6. Stage 6 (Save Slots) — migration of existing play loop into the world-bound model.
7. Stage 7 (Publishing + Discovery) — turns it into a community product.
8. Stage 8 (Report + Takedown) — minimum viable moderation.
9. Stage 10 (Judge Loop) — gameplay correctness before adding visuals.
10. Stage 9 (Image Pipeline) — visual polish.
11. Stage 11 -> 13 (Hardening, Observability, Release).
12. Stage 14 (Conversational Builder) — opportunistic upgrade.

---

## Out-of-Scope for Initial MVP

- Multiplayer shared sessions.
- Apple/Email auth providers (Google only at MVP).
- Admin moderation queue or automated AI safety prescreen (only report-based moderation).
- Native mobile platform-specific optimizations.
- Advanced inventory/combat mechanics beyond prompt-driven logic.
- World forking / remixing.
- Comments or ratings on worlds.
