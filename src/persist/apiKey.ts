// The player's own API key, in an entry of its own: never in the save or the
// settings, never logged, never put in an error. It stays in this browser until
// the player removes it.

import type { KeyValue } from './save.ts'

export const API_KEY_KEY = 'lokis-dream.apiKey.v1'

/** Printable characters with no spaces, so it can always be sent in a header. */
const KEY_FORM = /^[\x21-\x7e]{1,300}$/

/** The stored key, or null when there is none that could be sent. */
export function loadApiKey(storage: KeyValue): string | null {
  try {
    const key = storage.getItem(API_KEY_KEY)
    return key !== null && KEY_FORM.test(key) ? key : null
  } catch {
    return null
  }
}

/** Null when stored, otherwise why not. The reason never repeats what was entered. */
export function saveApiKey(storage: KeyValue, entered: string): string | null {
  const key = entered.trim()
  if (!KEY_FORM.test(key)) return 'That does not look like a key: it has spaces, unusual characters or is too long.'
  try {
    storage.setItem(API_KEY_KEY, key)
    return null
  } catch {
    return 'The browser would not store the key.'
  }
}

/** False when the browser would not remove it. */
export function removeApiKey(storage: KeyValue): boolean {
  try {
    storage.removeItem(API_KEY_KEY)
    return true
  } catch {
    return false
  }
}
