import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../data/power_system_templates.dart' as pst_defaults;
import '../data/tag_catalog.dart' as catalog_defaults;

/// App-wide editable config sourced from Firestore `config/{varName}` docs.
///
/// Each known list lives in its own doc, e.g. `config/categories`, with
/// shape `{ values: [...] }`. Loaded once at app start (best-effort) and
/// cached in memory for the rest of the session. If Firestore is
/// unreachable or a doc is missing, hardcoded fallbacks from the
/// `lib/data/*` files are used so the app never breaks on first run.
///
/// Edits to the Firestore docs are picked up the next time the user
/// restarts the app (no live refresh by design).
class ConfigService extends ChangeNotifier {
  ConfigService({FirebaseFirestore? firestore})
      : _db = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _db;

  bool _ready = false;
  bool get ready => _ready;

  // Fallback constants — used until [load] succeeds, and as a safety net if
  // a particular doc fails to load.
  static const List<String> _fallbackTones = <String>[
    'Dark',
    'Whimsical',
    'Grim',
    'Heroic',
    'Tragic',
    'Comedic',
    'Romantic',
    'Mysterious',
  ];

  static const List<String> _fallbackThemes = <String>[
    'Survival',
    'Exploration',
    'Mystery',
    'War',
    'Romance',
    'Political',
    'Horror',
    'Discovery',
  ];

  static const List<String> _fallbackArchetypes = <String>[
    'warrior',
    'scholar',
    'rogue',
    'drifter',
    'chosen',
    'custom',
  ];

  static const List<String> _fallbackEras = <String>[
    'Stone-age tribal',
    'Bronze-age city-states',
    'Late iron age',
    'Late medieval',
    'Renaissance',
    'Industrial revolution',
    'Modern day',
    'Near-future cyberpunk',
    'Far-future space age',
    'Post-apocalyptic',
    'Mixed timelines',
  ];

  late List<String> _categories = catalog_defaults.kTagCatalogCategories;
  late List<String> _tones = _fallbackTones;
  late List<String> _themes = _fallbackThemes;
  late List<String> _archetypes = _fallbackArchetypes;
  late List<String> _eras = _fallbackEras;
  late List<String> _powerSources = pst_defaults.kPowerSourceOptions;
  late List<String> _powerPrevalence = pst_defaults.kPowerPrevalenceOptions;

  List<String> get categories => List.unmodifiable(_categories);
  List<String> get tones => List.unmodifiable(_tones);
  List<String> get themes => List.unmodifiable(_themes);
  List<String> get archetypes => List.unmodifiable(_archetypes);
  List<String> get eras => List.unmodifiable(_eras);
  List<String> get powerSources => List.unmodifiable(_powerSources);
  List<String> get powerPrevalence => List.unmodifiable(_powerPrevalence);

  /// Have we already scheduled a post-sign-in retry? Prevents stacking
  /// multiple auth-state listeners if [load] is called more than once.
  bool _retryScheduled = false;

  /// Fetches each known config doc once. Per-doc failures are swallowed and
  /// fall back to the hardcoded constants — partial success is OK.
  ///
  /// On first run (fresh Firestore project), missing docs are seeded with
  /// the hardcoded fallback lists so the author doesn't have to type them
  /// in Firebase Console. Seeding requires an authenticated user (per
  /// rules), so when called pre-sign-in this method:
  ///   1. Returns immediately using hardcoded fallbacks.
  ///   2. Schedules a one-shot retry against `authStateChanges`, so as
  ///      soon as the user signs in the seed is attempted and any
  ///      Firestore-backed overrides replace the in-memory fallbacks.
  Future<void> load() async {
    debugPrint('[ConfigService] load start');
    await _loadOnce();
    if (FirebaseAuth.instance.currentUser == null && !_retryScheduled) {
      _retryScheduled = true;
      debugPrint(
        '[ConfigService] not signed in yet — will retry load after sign-in',
      );
      // Fire-and-forget: register a listener that fires on the first
      // signed-in event and reloads. We don't await it; main() must not
      // block on user sign-in.
      FirebaseAuth.instance
          .authStateChanges()
          .firstWhere((u) => u != null)
          .then((u) async {
        debugPrint('[ConfigService] auth ready (uid=${u?.uid}) → reloading');
        await _loadOnce();
      }).catchError((Object e) {
        debugPrint('[ConfigService] post-sign-in retry failed: $e');
      });
    }
  }

  Future<void> _loadOnce() async {
    final futures = <Future<void>>[
      _loadList('categories', _fallbackCategories(), (v) => _categories = v),
      _loadList('tones', _fallbackTones, (v) => _tones = v),
      _loadList('themes', _fallbackThemes, (v) => _themes = v),
      _loadList('archetypes', _fallbackArchetypes, (v) => _archetypes = v),
      _loadList('eras', _fallbackEras, (v) => _eras = v),
      _loadList(
        'powerSources',
        pst_defaults.kPowerSourceOptions,
        (v) => _powerSources = v,
      ),
      _loadList(
        'powerPrevalence',
        pst_defaults.kPowerPrevalenceOptions,
        (v) => _powerPrevalence = v,
      ),
    ];
    await Future.wait(futures);
    _ready = true;
    debugPrint(
      '[ConfigService] _loadOnce done. categories=${_categories.length} '
      'tones=${_tones.length} themes=${_themes.length} '
      'archetypes=${_archetypes.length} eras=${_eras.length} '
      'powerSources=${_powerSources.length} powerPrevalence=${_powerPrevalence.length}',
    );
    notifyListeners();
  }

  List<String> _fallbackCategories() =>
      List<String>.from(catalog_defaults.kTagCatalogCategories);

  Future<void> _loadList(
    String docId,
    List<String> fallback,
    void Function(List<String>) assign,
  ) async {
    try {
      final ref = _db.collection('config').doc(docId);
      final snap = await ref.get();
      if (!snap.exists) {
        debugPrint(
          '[ConfigService] config/$docId missing → seeding from fallback (${fallback.length})',
        );
        await _seedDoc(ref, docId, fallback);
        // Use the fallback for this session even if the seed write failed;
        // a later session will retry the seed.
        assign(List<String>.from(fallback));
        return;
      }
      final raw = snap.data()?['values'];
      if (raw is! List) {
        debugPrint(
          '[ConfigService] config/$docId.values is not a list → using fallback',
        );
        return;
      }
      final cleaned = raw
          .whereType<String>()
          .map((s) => s.trim())
          .where((s) => s.isNotEmpty)
          .toList(growable: false);
      if (cleaned.isEmpty) {
        debugPrint(
          '[ConfigService] config/$docId.values empty after clean → using fallback',
        );
        return;
      }
      assign(cleaned);
      debugPrint(
        '[ConfigService] loaded config/$docId count=${cleaned.length}',
      );
    } catch (e) {
      debugPrint('[ConfigService] config/$docId load failed: $e (using fallback)');
    }
  }

  /// Writes the fallback list into a missing config doc. Best-effort:
  /// permission-denied (no signed-in user yet) and offline failures are
  /// logged and ignored.
  Future<void> _seedDoc(
    DocumentReference<Map<String, dynamic>> ref,
    String docId,
    List<String> values,
  ) async {
    try {
      await ref.set(<String, dynamic>{
        'values': values,
        'seededAt': FieldValue.serverTimestamp(),
      });
      debugPrint(
        '[ConfigService] seeded config/$docId with ${values.length} default(s)',
      );
    } catch (e) {
      debugPrint(
        '[ConfigService] seed config/$docId failed: $e (will retry on next start)',
      );
    }
  }
}
