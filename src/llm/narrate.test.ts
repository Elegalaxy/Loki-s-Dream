import { describe, expect, it } from 'vitest'
import { ebbDoors } from '../content/index.ts'
import { applyCommand } from '../sim/commands.ts'
import { createGame } from '../sim/game.ts'
import { stateHash } from '../sim/hash.ts'
import { createFakeClient, type Scripted } from './fake.ts'
import { narrateRequest, narrateTurn, type NarrationInput } from './narrate.ts'
import { renderTurn } from './template.ts'

function played(): NarrationInput {
  const made = createGame(ebbDoors.world, 'narrate', { might: 2, agility: 2, wits: 3, presence: 1 })
  if (!made.ok) throw new Error(made.reason)
  const before = made.state
  const { state: after, result } = applyCommand(before, ebbDoors.world, {
    type: 'intent', intent: { action: 'go', target: 'flats', item: null }, confirmed: true,
  })
  if (!result.ok || !result.turn) throw new Error('the walk was refused')
  return { content: ebbDoors, before, after, turn: result.turn, history: ['one', 'two', 'three', 'four'] }
}

const GOOD = 'You come down onto the wet sand of the Flats, where the doors stand.'
const BAD = 'You find the Storm Glass lying in the sand.'
const LIST = JSON.stringify({ gained: [], lost: [], actors: [], endsAt: 'the Flats', died: [], playerDies: false })
const WRONG_LIST = JSON.stringify({ gained: ['gold ring'], lost: [], actors: [], endsAt: null, died: [], playerDies: false })

const run = async (script: Scripted[]) => {
  const client = createFakeClient(script)
  const input = played()
  const result = await narrateTurn(client, input)
  return { ...result, client, template: renderTurn({ world: ebbDoors.world, story: ebbDoors.story, flags: input.after.flags }, input.turn) }
}

describe('the authored opening', () => {
  it('is the history of the first turn, and drops out as turns pile up', () => {
    const first = narrateRequest({ ...played(), history: [] }, 'model', [])
    expect(first.user).toContain(ebbDoors.story.opening)
    expect(narrateRequest(played(), 'model', []).user).not.toContain(ebbDoors.story.opening)
  })
})

describe('the paths to shown text', () => {
  it('passes', async () => {
    const result = await run([GOOD, LIST])
    expect(result).toMatchObject({ text: GOOD, path: 'pass', extraction: 'ran', violations: [] })
    expect(result.usage.map((use) => use.role)).toEqual(['narrate', 'extract'])
  })

  it('retries after the keyword pass, naming the violation, then passes', async () => {
    const result = await run([BAD, GOOD, LIST])
    expect(result).toMatchObject({ text: GOOD, path: 'retryPass' })
    expect(result.client.requests[1].user).toContain('it names Storm Glass')
  })

  it('retries after the extraction pass, then passes', async () => {
    const result = await run([GOOD, WRONG_LIST, GOOD, LIST])
    expect(result).toMatchObject({ path: 'retryPass' })
    expect(result.violations.map((violation) => violation.kind)).toEqual(['item'])
  })

  it('falls back to the template after two rejections', async () => {
    const result = await run([BAD, BAD])
    expect(result).toMatchObject({ path: 'template', text: result.template })
    expect(result.client.requests).toHaveLength(2)
  })

  it('uses at most four calls', async () => {
    const result = await run([GOOD, WRONG_LIST, GOOD, WRONG_LIST])
    expect(result).toMatchObject({ path: 'template', text: result.template })
    expect(result.client.requests).toHaveLength(4)
  })

  it.each<[string, Scripted]>([
    ['fails', { ok: false, error: 'network' }],
    ['is refused', { ok: false, error: 'refusal' }],
    ['is not a list', 'no idea'],
  ])('accepts checked prose when the extraction call %s', async (_case, reply) => {
    const result = await run([GOOD, reply])
    expect(result).toMatchObject({ text: GOOD, path: 'pass', extraction: 'failed' })
  })

  it.each(['auth', 'credit', 'rateLimit', 'network', 'timeout', 'refusal'] as const)('shows the template at once on %s', async (error) => {
    const result = await run([{ ok: false, error }])
    expect(result).toMatchObject({ path: 'template', error, text: result.template })
    expect(result.client.requests).toHaveLength(1)
  })

  it.each(['truncated', 'badOutput'] as const)('asks once more after %s', async (error) => {
    expect(await run([{ ok: false, error }, GOOD, LIST])).toMatchObject({ path: 'retryPass', text: GOOD })
    expect(await run([{ ok: false, error }, { ok: false, error }])).toMatchObject({ path: 'template', error })
  })

  it('shows the template with no key', async () => {
    const result = await narrateTurn(null, played())
    expect(result).toMatchObject({ path: 'noKey', usage: [] })
    expect(result.text).not.toBe('')
  })

  it('never changes the state', async () => {
    const input = played()
    const hashes = [stateHash(input.before), stateHash(input.after)]
    await narrateTurn(createFakeClient([BAD, GOOD, WRONG_LIST]), input)
    expect([stateHash(input.before), stateHash(input.after)]).toEqual(hashes)
  })
})

describe('the request', () => {
  it('has the bible as system text and the history, scene and facts as user text', () => {
    const request = narrateRequest(played(), 'claude-sonnet-5-6', [])
    expect(request.system).toContain(ebbDoors.bible)
    expect(request).toMatchObject({ role: 'narrate', maxTokens: 2048, effort: 'low' })
    expect(request.schema).toBeUndefined()
    expect(request.user).toContain('Place: the Flats')
    expect(request.user).toContain('FACTS OF THIS TURN\nYou head for the Flats')
    expect(request.user).toContain('two\n\nthree\n\nfour')
    expect(request.user).not.toContain('one\n\n')
  })
})
