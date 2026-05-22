// Fixes firebase_ai pub regression: @internal without package:meta import
// (breaks web / dart2js). Safe to re-run after `flutter pub get`.
//
// Usage: dart run tool/ensure_firebase_ai_meta_import.dart

import 'dart:io';

void main() {
  final dirs = _firebaseAiLibDirs();
  if (dirs.isEmpty) {
    stderr.writeln(
      'No firebase_ai-* under pub cache. Run flutter pub get first.',
    );
    exitCode = 1;
    return;
  }
  var patched = 0;
  for (final d in dirs) {
    final f = File('${d.path}/src/live_session.dart');
    if (f.existsSync() && _patchIfNeeded(f)) patched++;
  }
  if (patched == 0) {
    stdout.writeln('firebase_ai live_session.dart: already patched or no match.');
  } else {
    stdout.writeln('Patched $patched firebase_ai live_session.dart (meta import).');
  }
}

List<Directory> _firebaseAiLibDirs() {
  final pubCache = Platform.environment['PUB_CACHE'] ?? _defaultPubCacheRoot();
  final hosted = Directory(
    '$pubCache${Platform.pathSeparator}hosted${Platform.pathSeparator}pub.dev',
  );
  if (!hosted.existsSync()) return [];
  final out = <Directory>[];
  for (final e in hosted.listSync(followLinks: false)) {
    if (e is! Directory) continue;
    final name = e.uri.pathSegments.where((s) => s.isNotEmpty).last;
    if (!name.startsWith('firebase_ai-')) continue;
    final lib = Directory('${e.path}${Platform.pathSeparator}lib');
    if (lib.existsSync()) out.add(lib);
  }
  return out;
}

String _defaultPubCacheRoot() {
  if (Platform.isWindows) {
    final la = Platform.environment['LOCALAPPDATA'];
    if (la != null) return '$la${Platform.pathSeparator}Pub${Platform.pathSeparator}Cache';
  }
  final home = Platform.environment['HOME'];
  if (home != null) {
    return '$home${Platform.pathSeparator}.pub-cache';
  }
  throw StateError('Cannot locate pub cache (set PUB_CACHE).');
}

bool _patchIfNeeded(File f) {
  var s = f.readAsStringSync();
  if (s.contains("import 'package:meta/meta.dart';") ||
      s.contains('import "package:meta/meta.dart";')) {
    return false;
  }
  const needle = "import 'package:flutter/foundation.dart';\n";
  if (!s.contains(needle)) return false;
  s = s.replaceFirst(
    needle,
    "${needle}import 'package:meta/meta.dart';\n",
  );
  f.writeAsStringSync(s);
  stdout.writeln('[patch] ${f.path}');
  return true;
}
