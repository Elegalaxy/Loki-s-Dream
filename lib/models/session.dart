/// Domain models for the Firestore session save-slot documents at
/// `sessions/{uid}/saves/{saveId}` (Stage 6 / PRD §9). Image fields are kept
/// but unused in the text-only MVP. Pre-Stage 6 `sessions/{uid}` docs are
/// migrated forward by `SessionMigrationService`.
library;

import 'choice.dart';
import 'game_options.dart';
import 'player_grant.dart';
import 'power_manifest_entry.dart';
import 'status_effect.dart';

/// How a save resolves its world version on every turn.
///
/// `pinned` freezes the save on the version that was current at game-start.
/// `latest` re-reads `world.currentVersionId` per turn so the player picks up
/// fresh content the author publishes mid-run.
enum VersionMode { pinned, latest }

VersionMode versionModeFromString(String? raw) {
  for (final m in VersionMode.values) {
    if (m.name == raw) return m;
  }
  return VersionMode.latest;
}

enum SessionStatus { idle, processingAction, rejected, gameOver }

SessionStatus _statusFromString(String? raw) {
  switch (raw) {
    case 'processing_action':
      return SessionStatus.processingAction;
    case 'rejected':
      return SessionStatus.rejected;
    case 'game_over':
      return SessionStatus.gameOver;
    case 'idle':
    default:
      return SessionStatus.idle;
  }
}

String statusToString(SessionStatus s) {
  switch (s) {
    case SessionStatus.processingAction:
      return 'processing_action';
    case SessionStatus.rejected:
      return 'rejected';
    case SessionStatus.gameOver:
      return 'game_over';
    case SessionStatus.idle:
      return 'idle';
  }
}

class PlayerState {
  final int health;
  final List<String> inventory;
  final String location;
  final List<StatusEffect> statusEffects;

  /// Canon character powers/traits granted at world start. Read-only from
  /// the Story Engine's perspective — the model SEES them every turn but
  /// MUST NOT mutate them (the response schema has no slot for traits).
  /// Carried verbatim across turns via [copyWith].
  final List<PlayerGrant> traits;

  const PlayerState({
    required this.health,
    required this.inventory,
    required this.location,
    this.statusEffects = const <StatusEffect>[],
    this.traits = const <PlayerGrant>[],
  });

  factory PlayerState.initial() => const PlayerState(
        health: 100,
        inventory: <String>[],
        location: 'Unknown',
        statusEffects: <StatusEffect>[],
        traits: <PlayerGrant>[],
      );

  factory PlayerState.fromMap(Map<String, dynamic> map) {
    return PlayerState(
      health: (map['health'] as num?)?.toInt() ?? 100,
      inventory: (map['inventory'] as List?)?.cast<String>() ?? const <String>[],
      location: (map['location'] as String?) ?? 'Unknown',
      statusEffects: ((map['status_effects'] as List?) ?? const [])
          .cast<Map>()
          .map((m) => StatusEffect.fromMap(m.cast<String, dynamic>()))
          .toList(),
      traits: ((map['traits'] as List?) ?? const [])
          .cast<Map>()
          .map((m) => PlayerGrant.fromMap(m.cast<String, dynamic>()))
          .toList(),
    );
  }

  Map<String, dynamic> toMap() => {
        'health': health,
        'inventory': inventory,
        'location': location,
        'status_effects': statusEffects.map((e) => e.toMap()).toList(),
        'traits': traits.map((t) => t.toMap()).toList(),
      };

  PlayerState copyWith({
    int? health,
    List<String>? inventory,
    String? location,
    List<StatusEffect>? statusEffects,
    List<PlayerGrant>? traits,
  }) {
    return PlayerState(
      health: health ?? this.health,
      inventory: inventory ?? this.inventory,
      location: location ?? this.location,
      statusEffects: statusEffects ?? this.statusEffects,
      traits: traits ?? this.traits,
    );
  }
}

enum WildcardTone { positive, neutral, negative }

WildcardTone _toneFromString(String? raw) {
  if (raw == null) return WildcardTone.neutral;
  for (final t in WildcardTone.values) {
    if (t.name == raw) return t;
  }
  return WildcardTone.neutral;
}

/// Wildcard / creative event metadata (PRD §14). Null when no wildcard fired.
class WildcardEvent {
  final String label;
  final String summary;
  final WildcardTone tone;

  const WildcardEvent({
    required this.label,
    required this.summary,
    this.tone = WildcardTone.neutral,
  });

  factory WildcardEvent.fromMap(Map<String, dynamic> map) {
    return WildcardEvent(
      label: (map['label'] as String?) ?? '',
      summary: (map['summary'] as String?) ?? '',
      tone: _toneFromString(map['tone'] as String?),
    );
  }

  Map<String, dynamic> toMap() => {
        'label': label,
        'summary': summary,
        'tone': tone.name,
      };
}

class Scene {
  final String narrativeText;
  final String? imageUrl;
  final List<Choice> choices;
  final String? rejectionReason;
  final int lastDamageDelta;
  final WildcardEvent? lastWildcard;

  /// Per-trait blurbs emitted by the Story Engine for the just-resolved turn.
  /// Empty when nothing concrete to surface. Persisted on the scene so it
  /// survives Resume.
  final List<PowerManifestEntry> powerManifest;

  const Scene({
    required this.narrativeText,
    required this.imageUrl,
    required this.choices,
    required this.rejectionReason,
    this.lastDamageDelta = 0,
    this.lastWildcard,
    this.powerManifest = const <PowerManifestEntry>[],
  });

  factory Scene.opening() => const Scene(
        narrativeText:
            'You awaken in a dimly-lit stone chamber. Dust hangs in the air and the faint smell of old magic clings to your skin. Three iron-bound doors stand before you, each carved with a different symbol: a sword, a flame, and an eye. You cannot remember how you arrived here.',
        imageUrl: null,
        choices: <Choice>[
          Choice(
            text: 'Open the door marked with a sword',
            archetype: ChoiceArchetype.aggressive,
            dangerLevel: DangerLevel.risky,
          ),
          Choice(
            text: 'Search the chamber for clues first',
            archetype: ChoiceArchetype.cautious,
            dangerLevel: DangerLevel.normal,
          ),
          Choice(
            text: 'Open the door marked with an eye',
            archetype: ChoiceArchetype.strategic,
            dangerLevel: DangerLevel.normal,
          ),
          Choice(
            text: 'Open the door marked with a flame',
            archetype: ChoiceArchetype.gambit,
            dangerLevel: DangerLevel.lethal,
          ),
        ],
        rejectionReason: null,
      );

  factory Scene.fromMap(Map<String, dynamic> map) {
    final rawChoices = (map['choices'] as List?) ?? const [];
    final rawWildcard = map['last_wildcard'];
    final rawPower = (map['power_manifest'] as List?) ?? const [];
    return Scene(
      narrativeText: (map['narrative_text'] as String?) ?? '',
      imageUrl: map['image_url'] as String?,
      choices: rawChoices.map(Choice.fromAny).toList(growable: false),
      rejectionReason: map['rejection_reason'] as String?,
      lastDamageDelta: (map['last_damage_delta'] as num?)?.toInt() ?? 0,
      lastWildcard: rawWildcard is Map
          ? WildcardEvent.fromMap(rawWildcard.cast<String, dynamic>())
          : null,
      powerManifest: rawPower
          .whereType<Map>()
          .map((m) => PowerManifestEntry.fromMap(m.cast<String, dynamic>()))
          .where((e) => e.traitName.isNotEmpty && e.lines.isNotEmpty)
          .toList(growable: false),
    );
  }

  Map<String, dynamic> toMap() => {
        'narrative_text': narrativeText,
        'image_url': imageUrl,
        'choices': choices.map((c) => c.toMap()).toList(),
        'rejection_reason': rejectionReason,
        'last_damage_delta': lastDamageDelta,
        'last_wildcard': lastWildcard?.toMap(),
        'power_manifest': powerManifest.map((e) => e.toMap()).toList(),
      };
}

/// Pre-action snapshot of player state used to support rewind death model.
class PlayerStateSnapshot {
  final int health;
  final List<String> inventory;
  final String location;
  final List<StatusEffect> statusEffects;

  const PlayerStateSnapshot({
    required this.health,
    required this.inventory,
    required this.location,
    required this.statusEffects,
  });

  factory PlayerStateSnapshot.from(PlayerState s) => PlayerStateSnapshot(
        health: s.health,
        inventory: List<String>.from(s.inventory),
        location: s.location,
        statusEffects: List<StatusEffect>.from(s.statusEffects),
      );

  factory PlayerStateSnapshot.fromMap(Map<String, dynamic> map) {
    return PlayerStateSnapshot(
      health: (map['health'] as num?)?.toInt() ?? 100,
      inventory: (map['inventory'] as List?)?.cast<String>() ?? const <String>[],
      location: (map['location'] as String?) ?? 'Unknown',
      statusEffects: ((map['status_effects'] as List?) ?? const [])
          .cast<Map>()
          .map((m) => StatusEffect.fromMap(m.cast<String, dynamic>()))
          .toList(),
    );
  }

  Map<String, dynamic> toMap() => {
        'health': health,
        'inventory': inventory,
        'location': location,
        'status_effects': statusEffects.map((e) => e.toMap()).toList(),
      };
}

class HistoryEntry {
  final int turn;
  final String action;
  final ChoiceArchetype? archetype;
  final String result;
  final PlayerStateSnapshot? snapshot;

  const HistoryEntry({
    required this.turn,
    required this.action,
    required this.result,
    this.archetype,
    this.snapshot,
  });

  factory HistoryEntry.fromMap(Map<String, dynamic> map) {
    final rawSnap = map['snapshot'];
    return HistoryEntry(
      turn: (map['turn'] as num?)?.toInt() ?? 0,
      action: (map['action'] as String?) ?? '',
      archetype: ChoiceArchetype.fromString(map['archetype'] as String?),
      result: (map['result'] as String?) ?? '',
      snapshot: rawSnap is Map
          ? PlayerStateSnapshot.fromMap(rawSnap.cast<String, dynamic>())
          : null,
    );
  }

  Map<String, dynamic> toMap() => {
        'turn': turn,
        'action': action,
        if (archetype != null) 'archetype': archetype!.name,
        'result': result,
        if (snapshot != null) 'snapshot': snapshot!.toMap(),
      };
}

/// Denormalized reference to the world version the save was started against.
/// Stored on the session doc so prompt-time we don't need an extra Firestore
/// read. Stage 6 will move this into the proper save-slot subcollection.
class WorldRef {
  final String worldId;
  final String versionId;
  final String title;
  final String tone; // matches WorldTone.name
  final List<String> themes;
  final String settingDigest;

  const WorldRef({
    required this.worldId,
    required this.versionId,
    required this.title,
    required this.tone,
    required this.themes,
    required this.settingDigest,
  });

  factory WorldRef.fromMap(Map<String, dynamic> map) {
    return WorldRef(
      worldId: (map['worldId'] as String?) ?? '',
      versionId: (map['versionId'] as String?) ?? '',
      title: (map['title'] as String?) ?? '',
      tone: (map['tone'] as String?) ?? '',
      themes: (map['themes'] as List?)?.cast<String>() ?? const <String>[],
      settingDigest: (map['settingDigest'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toMap() => {
        'worldId': worldId,
        'versionId': versionId,
        'title': title,
        'tone': tone,
        'themes': themes,
        'settingDigest': settingDigest,
      };
}

class Session {
  /// Stable id of this save slot (Firestore doc id under
  /// `sessions/{uid}/saves/{saveId}`). Empty for legacy in-memory defaults
  /// that have not been persisted yet.
  final String saveId;

  /// Human-readable, user-editable label shown in the Continue list. Defaults
  /// to `"<world.title> · <YYYY-MM-DD HH:mm>"` at creation time.
  final String label;

  /// Denormalized world id for the Continue list and provider lookups.
  /// Empty when the save was created without a world (legacy fallback).
  final String worldId;

  /// `pinned` vs `latest` (see [VersionMode]). Default `latest`.
  final VersionMode versionMode;

  /// Frozen version id when [versionMode] == `pinned`; null when `latest`.
  final String? pinnedVersionId;

  final SessionStatus status;
  final int currentTurn;
  final PlayerState playerState;
  final Scene currentScene;
  final List<HistoryEntry> history;
  final GameOptions gameOptions;

  /// Denormalized reference to the world version the save is currently using.
  /// In `latest` mode this is rewritten when the world's `currentVersionId`
  /// changes; in `pinned` mode this stays on [pinnedVersionId].
  final WorldRef? worldRef;

  /// Firestore-managed timestamps. Null on freshly-built in-memory objects.
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final DateTime? lastPlayedAt;

  const Session({
    required this.saveId,
    required this.label,
    required this.worldId,
    required this.versionMode,
    required this.pinnedVersionId,
    required this.status,
    required this.currentTurn,
    required this.playerState,
    required this.currentScene,
    required this.history,
    required this.gameOptions,
    this.worldRef,
    this.createdAt,
    this.updatedAt,
    this.lastPlayedAt,
  });

  /// In-memory default used by the legacy "no world" fallback. The persisted
  /// shape lives at `sessions/{uid}/saves/{saveId}` and is created via the
  /// `SessionService.createSave*` family.
  factory Session.initial({GameOptions? gameOptions}) => Session(
        saveId: '',
        label: 'Untitled run',
        worldId: '',
        versionMode: VersionMode.latest,
        pinnedVersionId: null,
        status: SessionStatus.idle,
        currentTurn: 0,
        playerState: PlayerState.initial(),
        currentScene: Scene.opening(),
        history: const <HistoryEntry>[],
        gameOptions: gameOptions ?? GameOptions.defaults(),
      );

  factory Session.fromMap(Map<String, dynamic> map) {
    final rawWorldRef = map['worldRef'];
    final rawCreatedAt = map['createdAt'];
    final rawUpdatedAt = map['updatedAt'];
    final rawLastPlayed = map['lastPlayedAt'];
    return Session(
      saveId: (map['saveId'] as String?) ?? '',
      label: (map['label'] as String?) ?? '',
      worldId: (map['worldId'] as String?) ?? '',
      versionMode: versionModeFromString(map['versionMode'] as String?),
      pinnedVersionId: map['pinnedVersionId'] as String?,
      status: _statusFromString(map['status'] as String?),
      currentTurn: (map['current_turn'] as num?)?.toInt() ?? 0,
      playerState: PlayerState.fromMap(
        (map['player_state'] as Map?)?.cast<String, dynamic>() ?? const {},
      ),
      currentScene: Scene.fromMap(
        (map['current_scene'] as Map?)?.cast<String, dynamic>() ?? const {},
      ),
      history: ((map['history'] as List?) ?? const [])
          .cast<Map>()
          .map((m) => HistoryEntry.fromMap(m.cast<String, dynamic>()))
          .toList(),
      gameOptions: GameOptions.fromMap(
        (map['gameOptions'] as Map?)?.cast<String, dynamic>() ?? const {},
      ),
      worldRef: rawWorldRef is Map
          ? WorldRef.fromMap(rawWorldRef.cast<String, dynamic>())
          : null,
      createdAt: _readDateLike(rawCreatedAt),
      updatedAt: _readDateLike(rawUpdatedAt),
      lastPlayedAt: _readDateLike(rawLastPlayed),
    );
  }

  /// Firestore -> DateTime helper. Accepts `Timestamp`, `DateTime`, or null.
  /// Kept loose so we don't crash on hand-edited docs.
  static DateTime? _readDateLike(Object? raw) {
    if (raw == null) return null;
    if (raw is DateTime) return raw;
    try {
      // `Timestamp` from cloud_firestore has .toDate(); we duck-type to avoid
      // importing the package into the model layer.
      final dyn = raw as dynamic;
      final dt = dyn.toDate();
      if (dt is DateTime) return dt;
    } catch (_) {
      // fall through
    }
    return null;
  }

  Map<String, dynamic> toMap() => {
        'saveId': saveId,
        'label': label,
        'worldId': worldId,
        'versionMode': versionMode.name,
        if (pinnedVersionId != null) 'pinnedVersionId': pinnedVersionId,
        'status': statusToString(status),
        'current_turn': currentTurn,
        'player_state': playerState.toMap(),
        'current_scene': currentScene.toMap(),
        'history': history.map((h) => h.toMap()).toList(),
        'gameOptions': gameOptions.toMap(),
        if (worldRef != null) 'worldRef': worldRef!.toMap(),
      };
}

/// Lightweight projection for the Continue list. Avoids parsing the full
/// scene/history payload when rendering save cards.
class SaveSummary {
  final String saveId;
  final String label;
  final String worldId;
  final String worldTitle;
  final VersionMode versionMode;
  final String? pinnedVersionId;
  final SessionStatus status;
  final int currentTurn;
  final int healthForDisplay;
  final DateTime? lastPlayedAt;
  final DateTime? createdAt;

  const SaveSummary({
    required this.saveId,
    required this.label,
    required this.worldId,
    required this.worldTitle,
    required this.versionMode,
    required this.pinnedVersionId,
    required this.status,
    required this.currentTurn,
    required this.healthForDisplay,
    required this.lastPlayedAt,
    required this.createdAt,
  });

  factory SaveSummary.fromMap(String saveId, Map<String, dynamic> map) {
    final rawWorldRef = (map['worldRef'] as Map?)?.cast<String, dynamic>();
    final rawPlayer = (map['player_state'] as Map?)?.cast<String, dynamic>();
    return SaveSummary(
      saveId: saveId,
      label: (map['label'] as String?)?.trim().isNotEmpty == true
          ? (map['label'] as String).trim()
          : 'Untitled run',
      worldId: (map['worldId'] as String?) ?? '',
      worldTitle: (rawWorldRef?['title'] as String?) ?? '',
      versionMode: versionModeFromString(map['versionMode'] as String?),
      pinnedVersionId: map['pinnedVersionId'] as String?,
      status: _statusFromString(map['status'] as String?),
      currentTurn: (map['current_turn'] as num?)?.toInt() ?? 0,
      healthForDisplay: (rawPlayer?['health'] as num?)?.toInt() ?? 100,
      lastPlayedAt: Session._readDateLike(map['lastPlayedAt']),
      createdAt: Session._readDateLike(map['createdAt']),
    );
  }
}
