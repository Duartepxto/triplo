import { closeSync, mkdirSync, openSync, writeFileSync, writeSync } from 'node:fs'
import { isMainThread, Worker, workerData } from 'node:worker_threads'
import { makeGarage, random, takeFlat } from '../sim/scene.ts'

/*
 * node treino/dados.ts <pasta> <garagens> <nome> <primeira>
 * Every garage gives four straightened pictures (empty, then after each dart) and three answers.
 */
export const SIZE = 384
export const MM = 1.2
const FRAMES = 4
const FRAME = SIZE * SIZE * 3

if (isMainThread) {
  const [folder = 'treino/dados', count = '100', name = 'treino', first = '2000000'] = process.argv.slice(2)
  const n = Number(count)
  mkdirSync(folder, { recursive: true })
  const file = `${folder}/${name}.bin`
  closeSync(openSync(file, 'w'))
  const answers = new Float32Array(new SharedArrayBuffer(n * 3 * 2 * 4))
  const hands = 8
  const t = performance.now()
  await Promise.all(Array.from({ length: hands }, (_, h) => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { file, n, h, hands, first: Number(first), answers } })
    w.on('error', fail)
    w.on('exit', () => done())
  })))
  writeFileSync(`${folder}/${name}.tips`, Buffer.from(new Float32Array(answers).buffer))
  console.log(`${n * 3} lançamentos em ${Math.round((performance.now() - t) / 1000)} s`)
} else {
  const { file, n, h, hands, first, answers } = workerData as { file: string; n: number; h: number; hands: number; first: number; answers: Float32Array }
  const out = openSync(file, 'r+')
  for (let i = h; i < n; i += hands) {
    const seed = first + i
    const g = makeGarage(seed)
    const rnd = random(seed * 5 + 3)
    // A straightened photo is softer and cleaner than a raw one, by an amount that changes.
    const blur = rnd.between(0.35, 0.9)
    const noise = rnd.between(1, 4.5)
    const all = Buffer.alloc(FRAMES * FRAME)
    for (let k = 0; k < FRAMES; k++) {
      const [a, b, c, d, e, f] = Array.from({ length: 6 }, () => rnd.normal())  as [number, number, number, number, number, number]
      const p = takeFlat(g, k, SIZE, MM, (x, y) => [x + 0.2 * a + 0.0012 * c * x + 0.0008 * d * y, y + 0.2 * b + 0.0012 * e * y + 0.0008 * f * x], blur, noise)
      for (let q = 0, o = k * FRAME; q < p.data.length; q += 4) {
        all[o++] = p.data[q] as number
        all[o++] = p.data[q + 1] as number
        all[o++] = p.data[q + 2] as number
      }
      if (k > 0) answers.set((g.darts[k - 1]?.tip ?? [0, 0]).slice(0, 2), (i * 3 + k - 1) * 2)
    }
    writeSync(out, all, 0, all.length, i * all.length)
  }
  closeSync(out)
}
