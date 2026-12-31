import { parentPort, workerData } from 'node:worker_threads'
import { dartAt, toWire } from '../src/game/board.ts'
import { label } from '../src/game/dart.ts'
import { calibrate, type Calibration } from '../src/vision/calibrate.ts'
import { findDart } from '../src/vision/detect.ts'
import { readModel, see, type ModelInfo } from '../src/vision/model.ts'
import type { Picture } from '../src/vision/picture.ts'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { makeGarage, takePicture, type Garage } from './scene.ts'

export interface Result {
  seed: number; nth: number; angle: number; truth: string; said: string; right: boolean
  /** Millimetres between where the point is and where it was found. */
  off: number | null; wire: number; margin: number; fit: number; ms: number
}

/** Drawing is the slow part, so with SIM_CACHE set to a folder each picture is drawn only once. */
function picture(g: Garage, count: number, angle: number): Picture {
  const folder = process.env.SIM_CACHE
  if (!folder) return takePicture(g, count)
  const file = `${folder}/${g.seed}-${angle}-${count}.raw`
  if (existsSync(file)) return { width: g.width, height: g.height, data: new Uint8ClampedArray(readFileSync(file)) }
  const p = takePicture(g, count)
  mkdirSync(folder, { recursive: true })
  writeFileSync(file, p.data)
  return p
}

const { seeds, angle, model } = workerData as { seeds: number[]; angle: number; model: string | null }
const trained = model ? readModel(JSON.parse(readFileSync(`${model}.json`, 'utf8')) as ModelInfo, new Uint8Array(readFileSync(`${model}.bin`)).buffer) : null

/** Either the trained model or the rules written by hand, with the same questions and the same answers. */
function find(before: Picture, after: Picture, c: Calibration) {
  if (!trained) return findDart(before, after, c)
  const s = see(trained, before, after, c)
  return s.there ? { ...s, fit: s.sure } : null
}

for (const seed of seeds) {
  const g = makeGarage(seed, 3, angle)
  let before: Picture = picture(g, 0, angle)
  let c: Calibration | null = calibrate(before)
  // Nobody threw: the phone only moved a hair. Any dart found here is invented.
  const still = c && find(before, picture({ ...g, darts: [] }, 9, angle), c)
  parentPort?.postMessage({ seed, invented: !!still })
  g.darts.forEach((d, i) => {
    const truth = dartAt(d.tip[0], d.tip[1])
    const after = picture(g, i + 1, angle)
    const t = performance.now()
    const f = c && find(before, after, c)
    const result: Result = {
      seed, nth: i + 1, angle: g.angle, truth: label(truth), said: f ? label(f.dart) : c ? 'nada' : 'sem alvo',
      right: !!f && f.dart.n === truth.n && (f.dart.mult === truth.mult || truth.n === 0),
      off: f ? Math.hypot(f.x - d.tip[0], f.y - d.tip[1]) : null, wire: toWire(d.tip[0], d.tip[1]), margin: f?.margin ?? 0, fit: f?.fit ?? 0, ms: performance.now() - t,
    }
    parentPort?.postMessage(result)
    before = after
    if (f) c = f.calibration
  })
}
