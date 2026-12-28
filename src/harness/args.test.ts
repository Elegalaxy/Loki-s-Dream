import { describe, expect, it } from 'vitest'
import { ebbDoors, emberedSpire } from '../content/index.ts'
import { parseArgs } from './args.ts'

describe('the harness arguments', () => {
  it('reads every flag', () => {
    expect(parseArgs(['--runs', '5', '--bot', 'careful', '--seed', 'x', '--trace'])).toEqual({
      ok: true,
      args: { runs: 5, bots: ['careful'], seed: 'x', world: ebbDoors, trace: true },
    })
  })

  it('finds a world by id, finished or not, and plays The Ebb Doors by default', () => {
    for (const [argv, content] of [[[], ebbDoors], [['--world', 'emberedSpire'], emberedSpire]] as const) {
      const parsed = parseArgs([...argv])
      expect(parsed.ok && parsed.args.world).toBe(content)
    }
  })

  it('takes all bots by default', () => {
    const parsed = parseArgs([])
    expect(parsed.ok && parsed.args.bots).toHaveLength(6)
  })

  it.each([[['--runs', '0']], [['--runs', 'many']], [['--bot', 'x']], [['--seed']], [['--speed', '2']], [['--world', 'nowhere']]])('rejects %j', (argv) => {
    expect(parseArgs(argv).ok).toBe(false)
  })
})
