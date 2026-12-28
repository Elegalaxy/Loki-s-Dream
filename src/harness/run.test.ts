// A few runs per bot; the 500-run report is run by hand with npm run sim.

import { describe, expect, it } from 'vitest'
import { emberedSpire } from '../content/index.ts'
import { BOT_NAMES } from './bots.ts'
import { formatReport, playRun, runBatch } from './run.ts'

describe('the harness', () => {
  it.each(BOT_NAMES)('plays the %s bot without crashing or sticking, the same way twice', (bot) => {
    const first = playRun(bot, 'test-1')
    expect(first.stuck).toBe(false)
    expect(first.turns).toBeGreaterThan(0)
    expect(playRun(bot, 'test-1').hash).toBe(first.hash)
  }, 30_000)

  it('gives different seeds different runs', () => {
    expect(playRun('careful', 'a').hash).not.toBe(playRun('careful', 'b').hash)
  }, 30_000)

  it('plays another world when given one', () => {
    const report = runBatch('careful', 3, 'report', emberedSpire.world)
    expect(report.stuck).toBe(0)
    expect(formatReport(report, emberedSpire.world)).toContain('crackedShaft 3')
  }, 30_000)

  it('reports a batch', () => {
    const report = runBatch('careful', 3, 'report')
    expect(report.runs).toBe(3)
    expect(formatReport(report)).toContain('== careful (3 runs)')
  }, 30_000)
})
