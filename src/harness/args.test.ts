import { describe, expect, it } from 'vitest'
import { parseArgs } from './args.ts'

describe('the harness arguments', () => {
  it('reads every flag', () => {
    expect(parseArgs(['--runs', '5', '--bot', 'careful', '--seed', 'x', '--trace'])).toEqual({
      ok: true,
      args: { runs: 5, bots: ['careful'], seed: 'x', trace: true },
    })
  })

  it('takes all bots by default', () => {
    const parsed = parseArgs([])
    expect(parsed.ok && parsed.args.bots).toHaveLength(5)
  })

  it.each([[['--runs', '0']], [['--runs', 'many']], [['--bot', 'x']], [['--seed']], [['--speed', '2']]])('rejects %j', (argv) => {
    expect(parseArgs(argv).ok).toBe(false)
  })
})
