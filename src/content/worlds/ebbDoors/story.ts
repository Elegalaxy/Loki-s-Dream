// The shape of the words a world tells its story with, when no model writes
// them. Every piece is a clause starting in lower case with no full stop, so it
// can be joined to others; ending sentences are whole.

/** One part of an ending: the first case whose flag is set, or else the default. */
export interface EndingPart {
  cases: { flag: string; text: string }[]
  otherwise: string
}

export interface StoryText {
  /** Shown before the first turn, and given to the narrator as history. */
  opening: string
  /** By beat id. */
  beats: Record<string, string>
  /** By decision flag. */
  decisions: Record<string, string>
  /** By ending id: an opening sentence, then one per part. */
  endings: Record<string, { opening: string; parts: EndingPart[] }>
}
