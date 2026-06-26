import 'package:flutter/foundation.dart';

/// Sentinel prefix [StoryEngineParse] attaches to the [FormatException]
/// message when an LLM response cannot be decoded as JSON even after a
/// repair pass. The UI (see `game_screen.dart`) checks for this prefix on
/// `SessionProvider.lastError` to swap the raw stack-trace-like banner for
/// a friendlier "<provider> returned malformed JSON" message.
const String kLlmMalformedJsonSentinel = '[LLM_MALFORMED_JSON] ';

/// Result of [JsonRepair.repair].
class JsonRepairResult {
  const JsonRepairResult({required this.repaired, required this.repairs});

  /// Repaired JSON string, ready for `json.decode`. Equal to the input when
  /// no repairs were necessary.
  final String repaired;

  /// Number of individual fixes applied (one per offending escape or raw
  /// control character). Used purely for debug logging.
  final int repairs;
}

/// Repairs the most common JSON-syntax mistakes LLMs make inside string
/// literals so `json.decode` succeeds on responses that would otherwise blow
/// up with `FormatException: Bad escaped character` and similar.
///
/// What it fixes — only inside string literals, never in JSON structure:
///   * `\X` where `X` is not one of `" \ / b f n r t u`  ->  doubled to `\\X`
///   * `\u` not followed by exactly 4 hex digits         ->  doubled to `\\u`
///   * raw control chars (U+0000..U+001F)                ->  their JSON escape
///
/// What it deliberately does NOT do:
///   * Re-balance brackets, quote keys, or coerce types. If the model
///     truncated or scrambled the JSON structure, decode still fails and the
///     caller surfaces the sentinel error.
class JsonRepair {
  const JsonRepair._();

  static const Set<String> _validEscapeChars = {
    '"', r'\', '/', 'b', 'f', 'n', 'r', 't',
  };

  static JsonRepairResult repair(String raw) {
    final out = StringBuffer();
    var repairs = 0;
    var inString = false;
    var i = 0;
    while (i < raw.length) {
      final c = raw[i];

      if (!inString) {
        if (c == '"') inString = true;
        out.write(c);
        i++;
        continue;
      }

      // Inside a JSON string literal.
      if (c == '"') {
        inString = false;
        out.write(c);
        i++;
        continue;
      }

      if (c == r'\') {
        if (i + 1 >= raw.length) {
          // Dangling backslash at EOF: escape it so decode can finish.
          out.write(r'\\');
          repairs++;
          i++;
          continue;
        }
        final next = raw[i + 1];
        if (_validEscapeChars.contains(next)) {
          out.write(c);
          out.write(next);
          i += 2;
          continue;
        }
        if (next == 'u') {
          if (i + 6 <= raw.length && _isHex4(raw, i + 2)) {
            out.write(raw.substring(i, i + 6));
            i += 6;
            continue;
          }
          // Malformed \u escape: keep the literal "u" but double the slash.
          out.write(r'\\');
          out.write('u');
          repairs++;
          i += 2;
          continue;
        }
        // Any other char: invalid escape. Double the backslash, keep char.
        out.write(r'\\');
        out.write(next);
        repairs++;
        i += 2;
        continue;
      }

      final code = c.codeUnitAt(0);
      if (code < 0x20) {
        switch (code) {
          case 0x08:
            out.write(r'\b');
            break;
          case 0x09:
            out.write(r'\t');
            break;
          case 0x0A:
            out.write(r'\n');
            break;
          case 0x0C:
            out.write(r'\f');
            break;
          case 0x0D:
            out.write(r'\r');
            break;
          default:
            out.write('\\u${code.toRadixString(16).padLeft(4, '0')}');
        }
        repairs++;
        i++;
        continue;
      }

      out.write(c);
      i++;
    }

    final result = JsonRepairResult(
      repaired: out.toString(),
      repairs: repairs,
    );
    if (repairs > 0) {
      debugPrint(
        '[JsonRepair] applied $repairs fix(es); '
        'rawLen=${raw.length} repairedLen=${result.repaired.length}',
      );
    }
    return result;
  }

  static bool _isHex4(String s, int start) {
    for (var k = 0; k < 4; k++) {
      final idx = start + k;
      if (idx >= s.length) return false;
      final ch = s.codeUnitAt(idx);
      final isHex = (ch >= 0x30 && ch <= 0x39) ||
          (ch >= 0x41 && ch <= 0x46) ||
          (ch >= 0x61 && ch <= 0x66);
      if (!isHex) return false;
    }
    return true;
  }
}
