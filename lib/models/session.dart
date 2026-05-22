/// Domain models for the Firestore `sessions/{uid}` document.
/// Schema mirrors the PRD exactly. Image fields are kept but unused in text-only stage.
library;

import 'choice.dart';
import 'game_options.dart';
import 'gemini_model_option.dart';
import 'player_grant.dart';
import 'status_effect.dart';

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

  const Scene({
    required this.narrativeText,
    required this.imageUrl,
    required this.choices,
    required this.rejectionReason,
    this.lastDamageDelta = 0,
    this.lastWildcard,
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
    return Scene(
      narrativeText: (map['narrative_text'] as String?) ?? '',
      imageUrl: map['image_url'] as String?,
      choices: rawChoices.map(Choice.fromAny).toList(growable: false),
      rejectionReason: map['rejection_reason'] as String?,
      lastDamageDelta: (map['last_damage_delta'] as num?)?.toInt() ?? 0,
      lastWildcard: rawWildcard is Map
          ? WildcardEvent.fromMap(rawWildcard.cast<String, dynamic>())
          : null,
    );
  }

  Map<String, dynamic> toMap() => {
        'narrative_text': narrativeText,
        'image_url': imageUrl,
        'choices': choices.map((c) => c.toMap()).toList(),
        'rejection_reason': rejectionReason,
        'last_damage_delta': lastDamageDelta,
        'last_wildcard': lastWildcard?.toMap(),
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

class SessionSettings {
  final String modelId;

  const SessionSettings({required this.modelId});

  factory SessionSettings.initial() =>
      const SessionSettings(modelId: GeminiModelCatalog.defaultModelId);

  factory SessionSettings.fromMap(Map<String, dynamic> map) {
    return SessionSettings(
      modelId: (map['model_id'] as String?) ?? GeminiModelCatalog.defaultModelId,
    );
  }

  Map<String, dynamic> toMap() => {'model_id': modelId};

  SessionSettings copyWith({String? modelId}) =>
      SessionSettings(modelId: modelId ?? this.modelId);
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
  final SessionStatus status;
  final int currentTurn;
  final PlayerState playerState;
  final Scene currentScene;
  final List<HistoryEntry> history;
  final SessionSettings settings;
  final GameOptions gameOptions;

  /// Optional reference to the world this save was started against. Null for
  /// legacy / generic-opening sessions.
  final WorldRef? worldRef;

  const Session({
    required this.status,
    required this.currentTurn,
    required this.playerState,
    required this.currentScene,
    required this.history,
    required this.settings,
    required this.gameOptions,
    this.worldRef,
  });

  factory Session.initial({GameOptions? gameOptions}) => Session(
        status: SessionStatus.idle,
        currentTurn: 0,
        playerState: PlayerState.initial(),
        currentScene: Scene.opening(),
        history: const <HistoryEntry>[],
        settings: SessionSettings.initial(),
        gameOptions: gameOptions ?? GameOptions.defaults(),
      );

  factory Session.fromMap(Map<String, dynamic> map) {
    final rawWorldRef = map['worldRef'];
    return Session(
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
      settings: SessionSettings.fromMap(
        (map['settings'] as Map?)?.cast<String, dynamic>() ?? const {},
      ),
      gameOptions: GameOptions.fromMap(
        (map['gameOptions'] as Map?)?.cast<String, dynamic>() ?? const {},
      ),
      worldRef: rawWorldRef is Map
          ? WorldRef.fromMap(rawWorldRef.cast<String, dynamic>())
          : null,
    );
  }

  Map<String, dynamic> toMap() => {
        'status': statusToString(status),
        'current_turn': currentTurn,
        'player_state': playerState.toMap(),
        'current_scene': currentScene.toMap(),
        'history': history.map((h) => h.toMap()).toList(),
        'settings': settings.toMap(),
        'gameOptions': gameOptions.toMap(),
        if (worldRef != null) 'worldRef': worldRef!.toMap(),
      };
}
