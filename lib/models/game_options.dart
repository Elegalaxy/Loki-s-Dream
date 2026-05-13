/// Per-save options selected at New Game time (and partly mid-game).
/// See PRD Section 11.
library;

enum Difficulty { easy, standard, harsh, brutal }

enum DeathModel { permadeath, rewind, resurrection }

enum LethalWarning { none, subtle, explicit }

T _enumFromString<T extends Enum>(List<T> values, String? raw, T fallback) {
  if (raw == null) return fallback;
  for (final v in values) {
    if (v.name == raw) return v;
  }
  return fallback;
}

class GameOptions {
  final Difficulty difficulty;
  final DeathModel deathModel;
  final LethalWarning lethalWarning;

  const GameOptions({
    required this.difficulty,
    required this.deathModel,
    required this.lethalWarning,
  });

  factory GameOptions.defaults() => const GameOptions(
        difficulty: Difficulty.standard,
        deathModel: DeathModel.permadeath,
        lethalWarning: LethalWarning.subtle,
      );

  factory GameOptions.fromMap(Map<String, dynamic> map) {
    return GameOptions(
      difficulty: _enumFromString(
          Difficulty.values, map['difficulty'] as String?, Difficulty.standard),
      deathModel: _enumFromString(DeathModel.values,
          map['deathModel'] as String?, DeathModel.permadeath),
      lethalWarning: _enumFromString(LethalWarning.values,
          map['lethalWarning'] as String?, LethalWarning.subtle),
    );
  }

  Map<String, dynamic> toMap() => {
        'difficulty': difficulty.name,
        'deathModel': deathModel.name,
        'lethalWarning': lethalWarning.name,
      };

  GameOptions copyWith({
    Difficulty? difficulty,
    DeathModel? deathModel,
    LethalWarning? lethalWarning,
  }) {
    return GameOptions(
      difficulty: difficulty ?? this.difficulty,
      deathModel: deathModel ?? this.deathModel,
      lethalWarning: lethalWarning ?? this.lethalWarning,
    );
  }
}
