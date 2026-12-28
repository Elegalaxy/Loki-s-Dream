// The shape of one world as the game ships it: the engine's data, the
// narrator's bible and the words used when no model writes them. Story pieces
// are clauses starting in lower case with no full stop, so they can be joined to
// others; ending sentences are whole.

import type { WorldDef } from '../sim/types.ts'

/** One part of an ending: the first case whose flag is set, or else the default. */
export interface EndingPart {
  cases: { flag: string; text: string }[]
  otherwise: string
}

/** What this world calls the things every world has. `{turns}` and `{place}` are filled in. */
export interface WorldWords {
  /** Shown in the world picker. */
  tagline: string
  /** The name of the dive's clock. */
  clock: string
  clockLost: string
  clockWon: string
  /** Said of a skill that works once the clock is spent. */
  outOfClock: string
  pulledBack: string
  home: string
  /** Named to the fact reader as background that does not count as someone acting. */
  background: string
}

/** Why a way is shut, shown once the player has heard of it. The first case whose flag is set wins. */
export interface LockText extends EndingPart {
  /** What the player calls the way, using only what has been told by then. */
  name: string
  /** Not shown until this flag is set. */
  knownWhen: string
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
  words: WorldWords
  /** By the location the shut way leads to. A way with no entry is not shown while shut. */
  locks: Record<string, LockText>
}

export interface WorldContent {
  world: WorldDef
  story: StoryText
  bible: string
  /** Named in the bible, but with no rules of their own. */
  factions: string[]
  /** People the narrator may name from memory when they are not there. */
  remembered: string[]
  /** What the whole city is called, a fair answer to where a passage ends up. */
  cityNames: string[]
}
