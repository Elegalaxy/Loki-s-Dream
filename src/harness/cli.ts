// Headless harness CLI (plan Step 10): npm run sim -- --runs 500 --bot all --seed x
// With --trace it plays one game per bot and prints it in template text.
// May import src/sim, src/content and src/llm (never the network adapter); never src/ui or src/persist.

import { ebbDoors } from '../content/index.ts'
import { renderTurn } from '../llm/template.ts'
import { parseArgs } from './args.ts'
import { formatReport, playRun, runBatch } from './run.ts'

const parsed = parseArgs(process.argv.slice(2))
if (!parsed.ok) {
  console.error(`[sim] ${parsed.reason}`)
  process.exit(1)
}
const { runs, bots, seed, trace } = parsed.args
const { world, story } = ebbDoors

for (const bot of bots) {
  if (!trace) {
    console.log(`${formatReport(runBatch(bot, runs, seed))}\n`)
    continue
  }
  console.log(`== ${bot}, seed ${seed}`)
  const result = playRun(bot, seed, (choice, turn, state) => {
    console.log(`${turn.turn}. > ${choice ?? `${turn.intent.action} ${turn.intent.target ?? turn.intent.item ?? ''}`}`)
    console.log(`   ${renderTurn({ world, story, flags: state.flags }, turn)} [HP ${state.player.hp}]`)
  })
  console.log(`[sim] ${result.turns} turns, ending ${result.ending ?? 'none'}, hash ${result.hash}\n`)
}
