import { makeGarage, takePicture } from '../../sim/scene'
import { dartAt } from '../game/board'
import type { Dart } from '../game/dart'
import { calibrate, toPicture, type Calibration } from '../vision/calibrate'
import { readModel, see, type Model, type ModelInfo } from '../vision/model'
import type { Picture } from '../vision/picture'

/** One simulated throw, read by the model as it is now. Away from the page, so nothing freezes. */
export interface Throw {
  photo: Picture
  angle: number
  truth: { dart: Dart; x: number; y: number }
  said: { dart: Dart; x: number; y: number; sure: number; margin: number } | null
  glow: { data: Float32Array; size: number }
  flat: { data: Float32Array; size: number }
  /** Where the model saw the point, in the photograph. */
  mark: [number, number] | null
  /** Milliseconds the model took, without the drawing. */
  ms: number
}

const RUN = '/treino/dados/corrida'
let garage = makeGarage(1)
let thrown = 3
let before: Picture | null = null
let calibration: Calibration | null = null

async function load(): Promise<Model> {
  const [info, file] = await Promise.all([fetch(`${RUN}/modelo.json`, { cache: 'no-store' }), fetch(`${RUN}/modelo.bin`, { cache: 'no-store' })])
  if (!info.ok || !file.ok) throw new Error('no model')
  return readModel((await info.json()) as ModelInfo, await file.arrayBuffer())
}

onmessage = async () => {
  try {
    const model = await load()
    if (thrown === 3 || !before || !calibration) {
      // Three darts and it is another garage: other phone, other light, other darts.
      do {
        garage = makeGarage(700_000_000 + Math.floor(Math.random() * 1e8))
        before = takePicture(garage, 0)
        calibration = calibrate(before)
      } while (!calibration)
      thrown = 0
    }
    const dart = garage.darts[thrown]
    if (!dart) throw new Error('no dart')
    const photo = takePicture(garage, ++thrown)
    const t = performance.now()
    const seen = see(model, before, photo, calibration)
    const ms = performance.now() - t
    calibration = seen.calibration
    before = photo
    const [x, y] = dart.tip
    postMessage({
      photo, angle: garage.angle, ms, truth: { dart: dartAt(x, y), x, y },
      said: !seen.there ? null : { dart: seen.dart, x: seen.x, y: seen.y, sure: seen.sure, margin: seen.margin },
      glow: seen.glow, flat: { data: seen.flat, size: model.size },
      mark: !seen.there ? null : toPicture(seen.calibration, seen.x, seen.y),
    } satisfies Throw)
  } catch {
    postMessage(null)
  }
}
