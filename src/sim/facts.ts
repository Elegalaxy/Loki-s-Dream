// The events worth remembering, read from the game (design section 13.2). Code
// writes them, so the history the narrator sees holds nothing the engine did not
// do. A lower rank matters more and is dropped last.

import { nameOf } from './labels.ts'
import { clueFlag } from './place.ts'
import type { GameState, WorldDef } from './types.ts'

export interface StoryEvent {
  rank: number
  /** When it happened; a standing fact such as an attitude comes last. */
  turn: number
  text: string
}

const RANK = { beat: 0, ending: 0, decision: 1, death: 2, attitude: 3, item: 4, clue: 5, enemy: 6 } as const

export function storyEvents(state: GameState, world: WorldDef): StoryEvent[] {
  const events: StoryEvent[] = []
  const add = (kind: keyof typeof RANK, turn: number, text: string): void => {
    events.push({ rank: RANK[kind], turn, text })
  }
  const called = (id: string): string => nameOf(world, id) ?? 'something'
  const notable = (item: string): boolean =>
    Boolean(world.items[item]?.story) || world.survivalRewards.mythic.includes(item)

  const beatTurns = new Map<string, number>()
  let here = world.startLocationId
  for (const { turn, facts } of state.log) {
    for (const fact of facts) {
      switch (fact.kind) {
        case 'moved': here = fact.to; break
        case 'returned':
          add('death', turn, `You died at ${called(here)} and were pulled back.`)
          here = fact.at
          break
        case 'beat': beatTurns.set(fact.beat, turn); break
        case 'decided': {
          const taken = world.options.find((option) => option.setsFlag === fact.flag)
          if (taken) add('decision', turn, `You chose: ${taken.label}.`)
          break
        }
        case 'cheatedDeath': add('death', turn, `You should have died at ${called(here)}, and lived.`); break
        case 'itemGained': if (notable(fact.item)) add('item', turn, `You gained ${called(fact.item)}.`); break
        case 'itemLost': if (notable(fact.item)) add('item', turn, `You lost ${called(fact.item)}.`); break
        case 'enemyDown': add('enemy', turn, `You put down the ${called(fact.enemy)} at ${called(here)}.`); break
        case 'learned': {
          const clue = world.clues[fact.clue]
          if (clue && state.flags[clueFlag(fact.clue)]) add('clue', turn, `You learned that ${clue.text}.`)
          break
        }
        case 'ending': add('ending', turn, `The story ended: ${world.endings[fact.id]?.name ?? fact.id}.`); break
      }
    }
  }

  // Completed beats come from the state, so none is lost even with a short log.
  for (const beat of world.beats.slice(0, state.beat.index)) add('beat', beatTurns.get(beat.id) ?? 0, `Story: ${beat.name}.`)
  for (const npc of Object.values(world.npcs)) {
    const attitude = state.attitudes[npc.id] ?? npc.attitude
    if (attitude !== npc.attitude) {
      add('attitude', Infinity, `${npc.name} is now ${attitude > 0 ? 'friendly to you' : attitude < 0 ? 'hostile to you' : 'neutral toward you'}.`)
    }
  }
  return events
}
