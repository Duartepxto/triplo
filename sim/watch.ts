import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { label } from '../src/game/dart.ts'
import { readModel, type ModelInfo } from '../src/vision/model.ts'
import { makeWatcher, type Happening } from '../src/vision/watcher.ts'
import { random, takePicture, type Garage } from './scene.ts'
import { evening, frameOf, spoil, TROUBLES, type Scene, type Trouble } from './video.ts'

/*
 * npm run sim:video -- 12 afinar             the usual evening
 * npm run sim:video -- 4 afinar tudo         every kind of trouble (or a list: treme,escuro)
 * npm run sim:video -- 8 provar tudo 910000  the same, starting from another garage
 * Plays whole evenings to the watcher and counts what it got right, missed or made up.
 */
const ROUNDS = 2
const FPS = 8

type Truth = Extract<Scene['truth'], { kind: 'dart' }>

interface Tally { trouble: Trouble; darts: number; right: number; missed: number; invented: number; doubts: number; doubtsWrong: number; clears: number; cleared: number; extraClears: number; reads: number[]; lines: string[] }

if (isMainThread) {
  const count = Number(process.argv[2] ?? 12)
  const set = process.argv[3] === 'afinar' ? 'afinar' : 'provar'
  const first = Number(process.argv[5] ?? (set === 'afinar' ? 5000 : 900000))
  const asked = (process.argv[4] ?? 'normal').split(',')
  const troubles = asked[0] === 'tudo' ? [...TROUBLES] : TROUBLES.filter((t) => asked.includes(t))
  // One evening at a time to whoever is free.
  const jobs = Array.from({ length: count }, (_, i) => troubles.map((trouble) => ({ seed: first + i, trouble }))).flat()
  const all: Tally[] = []
  await Promise.all(Array.from({ length: Math.min(8, jobs.length) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url))
    const next = () => {
      const job = jobs.shift()
      if (job) w.postMessage(job)
      else void w.terminate().then(() => done())
    }
    w.on('message', (t: Tally) => {
      all.push(t)
      next()
    })
    w.on('error', fail)
    next()
  })))
  console.log(`Vídeos para ${set}: ${count} a partir do ${first}, com ${ROUNDS} rondas cada`)
  console.log('situação    certos  não viu  trocou  inventou  dúvidas(erradas)  retirou  a mais  leitura')
  for (const trouble of troubles) {
    const mine = all.filter((t) => t.trouble === trouble)
    const sum = (f: (t: Tally) => number) => mine.reduce((n, t) => n + f(t), 0)
    const reads = mine.flatMap((t) => t.reads).sort((a, b) => a - b)
    const right = sum((t) => t.right)
    const darts = sum((t) => t.darts)
    const missed = sum((t) => t.missed)
    console.log([
      trouble.padEnd(10), `${right}/${darts}`.padStart(8), `${missed}`.padStart(8), `${darts - right - missed}`.padStart(7), `${sum((t) => t.invented)}`.padStart(9),
      `${sum((t) => t.doubts)}(${sum((t) => t.doubtsWrong)})`.padStart(17), `${sum((t) => t.cleared)}/${sum((t) => t.clears)}`.padStart(8), `${sum((t) => t.extraClears)}`.padStart(7),
      `${Math.round(reads[reads.length >> 1] ?? 0)} ms`.padStart(8),
    ].join(' '))
  }
  if (set === 'afinar') for (const t of all) for (const l of t.lines) console.log(`  ${t.trouble} ${l}`)
} else {
  const model = readModel(JSON.parse(readFileSync('public/modelo/modelo.json', 'utf8')) as ModelInfo, new Uint8Array(readFileSync('public/modelo/modelo.bin')).buffer)
  const folder = process.env.SIM_CACHE
  const draw = (g: Garage, name: string) => {
    const file = `${folder}/video-${name}.raw`
    if (folder && existsSync(file)) return { width: g.width, height: g.height, data: new Uint8ClampedArray(readFileSync(file)) }
    const p = takePicture(g, g.darts.length)
    if (folder) {
      mkdirSync(folder, { recursive: true })
      writeFileSync(file, p.data)
    }
    return p
  }
  parentPort?.on('message', ({ seed, trouble }: { seed: number; trouble: Trouble }) => {
    const look = makeWatcher(model)
    const rnd = random(seed + 9)
    const t: Tally = { trouble, darts: 0, right: 0, missed: 0, invented: 0, doubts: 0, doubtsWrong: 0, clears: 0, cleared: 0, extraClears: 0, reads: [], lines: [] }
    let time = 0
    let index = 0
    let busyUntil = 0
    const pending: Truth[] = []
    for (const scene of evening(seed, ROUNDS, draw, trouble)) {
      const frames = Math.max(1, Math.round((scene.lasts / 1000) * FPS))
      const said: Happening[] = []
      for (let i = 0; i < frames; i++) {
        const at = time
        time += 1000 / FPS
        if (at < busyUntil) continue
        const frame = spoil(frameOf(scene, null, i / Math.max(1, frames - 1), rnd), trouble, at, rnd)
        const began = performance.now()
        const what = look(frame, at)
        if (what.some((w) => w.kind === 'dart')) t.reads.push(performance.now() - began)
        // Slow frames are the ones that were read. A slow phone sees nothing meanwhile.
        if (trouble === 'lento' && performance.now() - began > 200) busyUntil = at + 2000
        said.push(...what)
      }
      const darts = said.filter((s) => s.kind === 'dart')
      const clears = said.filter((s) => s.kind === 'cleared').length
      const note = (text: string) => t.lines.push(`${seed} momento ${index}: ${text}`)
      if (scene.truth?.kind === 'dart') {
        t.darts++
        pending.push(scene.truth)
      }
      // A dart may be told a little late, when the next one is already in, but always in order.
      for (const d of darts) {
        const fits = (q: Truth | undefined) => !!q && d.dart.n === q.dart.n && (d.dart.mult === q.dart.mult || q.dart.n === 0)
        while (pending.length > 1 && !fits(pending[0]) && pending.slice(1).some(fits)) {
          t.missed++
          note(`não viu ${label(pending.shift()!.dart)}`)
        }
        const q = pending.shift()
        if (d.doubt) t.doubts++
        if (!q) {
          t.invented++
          note(`inventou ${label(d.dart)}${d.doubt ? ' com dúvida' : ''}`)
        } else if (fits(q)) t.right++
        else note(`era ${label(q.dart)}, disse ${label(d.dart)}${d.doubt ? ' com dúvida' : ''}, a ${Math.hypot(d.x - q.x, d.y - q.y).toFixed(1)} mm`)
        if (d.doubt && !fits(q)) t.doubtsWrong++
      }
      // Out of the board, nobody will see them any more.
      if (scene.truth?.kind === 'cleared') for (const q of pending.splice(0)) {
        t.missed++
        note(`não viu ${label(q.dart)}`)
      }
      if (scene.truth?.kind === 'cleared') {
        t.clears++
        if (clears) t.cleared++
        else note(`não deu pelos dardos retirados`)
        t.extraClears += Math.max(0, clears - 1)
      } else if (clears) {
        t.extraClears += clears
        note('deu os dardos por retirados cedo demais')
      }
      for (const s of said) if (s.kind === 'state' && s.state === 'searching') note('perdeu o alvo')
      index++
    }
    parentPort?.postMessage(t)
  })
}
