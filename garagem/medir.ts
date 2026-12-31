import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { label } from '../src/game/dart.ts'
import { same, score, type Tour } from '../src/lab/record.ts'
import { calibrate } from '../src/vision/calibrate.ts'
import { readModel, see, type ModelInfo } from '../src/vision/model.ts'
import { readPng } from '../sim/png.ts'

/*
 * npm run garagem:medir            what the camera got right on the day, and what today's model gets
 *                                  right on the rounds kept aside
 * npm run garagem:medir -- afinar  the other rounds, with every mistake, to learn from
 * npm run garagem:medir -- simulado  only to rehearse
 */
const what = process.argv.slice(2)
const tuning = what.includes('afinar')
const pretend = what.includes('simulado')
const root = process.env.GARAGEM ?? 'fotografias'

const rounds = (existsSync(root) ? readdirSync(root) : []).flatMap((visit) => readdirSync(`${root}/${visit}`).filter((f) => f.endsWith('.json')).map((file) => ({
  visit, id: file.replace('.json', ''), number: Number(/\d+/.exec(file)?.[0] ?? 0), tour: JSON.parse(readFileSync(`${root}/${visit}/${file}`, 'utf8')) as Tour,
}))).filter((r) => r.tour.simulated === pretend)

if (!rounds.length) {
  console.log(`Ainda não há rondas ${pretend ? 'simuladas ' : ''}guardadas em ${root}/.`)
} else {
  const day = score(rounds.map((r) => r.tour))
  const took = rounds.flatMap((r) => r.tour.darts.map((d) => d.took)).filter((t) => t > 0).sort((a, b) => a - b)
  console.log(`${pretend ? 'SIMULADO. ' : ''}No jogo, em ${rounds.length} rondas: ${day.right} de ${day.real} certos, ${day.missed} não vistos, ${day.invented} inventados. Leitura: metade até ${took[took.length >> 1] ?? 0} ms.`)

  // Odd rounds are for learning, even ones only for judging. They never mix.
  const mine = rounds.filter((r) => (r.number % 2 === 1) === tuning)
  const model = readModel(JSON.parse(readFileSync('public/modelo/modelo.json', 'utf8')) as ModelInfo, new Uint8Array(readFileSync('public/modelo/modelo.bin')).buffer)
  let right = 0
  let all = 0
  let lost = 0
  for (const { visit, id, tour } of mine) {
    const open = (f: string) => readPng(readFileSync(`${root}/${visit}/${f}`))
    let before = tour.before ? open(tour.before) : null
    const photos = tour.darts.map((d) => d.photo)
    for (const [i, d] of tour.darts.entries()) {
      if (!d.photo) {
        // Nothing to look at again, but leaving it out would flatter the result.
        if (d.truth) all++
        continue
      }
      const after = open(d.photo)
      const alone = photos.filter((p) => p === d.photo).length === 1
      if (before && d.truth && alone) {
        const board = calibrate(before)
        all++
        if (!board) lost++
        else {
          const seen = see(model, before, after, board)
          if (seen.there && same(seen.dart, d.truth)) right++
          else if (tuning) console.log(`  ${visit}/${id} dardo ${i + 1}: era ${label(d.truth)}, ${seen.there ? `agora diz ${label(seen.dart)}` : 'agora não vê nada'}`)
        }
      }
      before = after
    }
  }
  console.log(`Rondas para ${tuning ? 'afinar' : 'provar'} (${mine.length}), com o modelo de agora: ${right} de ${all} certos${lost ? `, e em ${lost} não encontrou o alvo` : ''}.`)
}
