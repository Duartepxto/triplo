import { Worker } from 'node:worker_threads'
import type { Result } from './worker.ts'

/*
 * npm run sim:medir -- 100 afinar 40
 * Garages used to tune the program and garages used to judge it never mix.
 */
const count = Number(process.argv[2] ?? 60)
const set = process.argv[3] === 'afinar' ? 'afinar' : 'provar'
const angle = Number(process.argv[4] ?? 40)
/** `modelo`, or the path of another one without the ending. Nothing means the rules written by hand. */
const model = process.argv[5] === 'modelo' ? 'public/modelo/modelo' : process.argv[5] ?? null
const first = set === 'afinar' ? 1000 : 500000
const seeds = Array.from({ length: count }, (_, i) => first + i)
const hands = 8
const results: Result[] = []
let invented = 0
await Promise.all(Array.from({ length: hands }, (_, h) => new Promise<void>((done, fail) => {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { workerData: { seeds: seeds.filter((_, i) => i % hands === h), angle, model } })
  w.on('message', (r: Result | { invented: boolean }) => {
    if ('invented' in r) invented += r.invented ? 1 : 0
    else results.push(r)
  })
  w.on('error', fail)
  w.on('exit', () => done())
})))

const share = (list: Result[]) => `${list.filter((r) => r.right).length}/${list.length} (${((100 * list.filter((r) => r.right).length) / (list.length || 1)).toFixed(1)}%)`
const offs = results.flatMap((r) => (r.off === null ? [] : [r.off])).sort((a, b) => a - b)
const at = (q: number) => offs[Math.floor(q * (offs.length - 1))]?.toFixed(1)
console.log(model ? 'Modelo treinado' : 'Regras escritas à mão')
console.log(`Garagens para ${set}: ${count}, até ${angle} graus`)
console.log(`Certos           ${share(results)}`)
for (const n of [1, 2, 3]) console.log(`  ${n}.º dardo      ${share(results.filter((r) => r.nth === n))}`)
for (const [a, b] of [[0, 15], [15, 25], [25, 35], [35, 90]] as const) console.log(`  ${a} a ${b} graus   ${share(results.filter((r) => r.angle >= a && r.angle < b))}`)
console.log(`Erro da ponta    metade até ${at(0.5)} mm, 90% até ${at(0.9)} mm, 95% até ${at(0.95)} mm`)
const sure = results.filter((r) => r.off !== null && r.margin >= 2.5 && r.fit >= 0.7)
console.log(`Sem dúvidas      ${share(sure)}, os outros ${results.length - sure.length} pediam confirmação`)
console.log(`Inventados       ${invented} em ${count} fotografias sem dardo novo`)
console.log(`Tempo por dardo  ${Math.round(results.reduce((a, r) => a + r.ms, 0) / results.length)} ms`)
const wrong = results.filter((r) => !r.right).sort((a, b) => a.seed - b.seed)
if (set === 'afinar') for (const r of wrong) console.log(`  ${r.seed} n${r.nth} ${r.angle}º era ${r.truth} disse ${r.said} | erro ${r.off?.toFixed(1)} mm, arame a ${r.wire.toFixed(1)}, ajuste ${r.fit.toFixed(2)}`)
