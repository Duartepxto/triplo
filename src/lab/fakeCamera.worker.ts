import { evening, frameOf } from '../../sim/video'
import { random } from '../../sim/scene'
import { label } from '../game/dart'

/** Plays simulated evenings, one frame at a time. */
const FPS = 10
const rnd = random(Date.now() & 0xffff)

async function play() {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const seed = 800_000 + Math.floor(rnd.next() * 90_000)
  for (const scene of evening(seed, 40)) {
    if (scene.truth) postMessage({ truth: scene.truth.kind === 'dart' ? label(scene.truth.dart) : 'retirados' })
    const frames = Math.max(1, Math.round((scene.lasts / 1000) * FPS))
    for (let i = 0; i < frames; i++) {
      const began = performance.now()
      const p = frameOf(scene, null, i / Math.max(1, frames - 1), rnd)
      const frame = await createImageBitmap(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height))
      postMessage({ frame }, { transfer: [frame] })
      await wait(Math.max(0, 1000 / FPS - (performance.now() - began)))
    }
  }
}
void play()
