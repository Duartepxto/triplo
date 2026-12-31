import { evening, frameOf, type Scene } from '../../sim/video'
import { makeGarage, random } from '../../sim/scene'
import { label } from '../game/dart'

/** Plays simulated evenings, one frame at a time. `screen` waits for `go` and throws slowly, to be filmed. */
const FPS = 10
const rnd = random(Date.now() & 0xffff)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let go = () => {}
const started = new Promise<void>((r) => { go = r })

async function show(scene: Scene, frames: number) {
  for (let i = 0; i < frames; i++) {
    const began = performance.now()
    const p = frameOf(scene, null, i / Math.max(1, frames - 1), rnd)
    const frame = await createImageBitmap(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height))
    postMessage({ frame }, { transfer: [frame] })
    await wait(Math.max(0, 1000 / FPS - (performance.now() - began)))
  }
}

async function play(screen: boolean) {
  let seed = 800_000 + Math.floor(rnd.next() * 90_000)
  // The phone adds an angle of its own, so the one on the screen is an easy one.
  if (screen) while (Math.abs(makeGarage(seed, 0).angle - 22) > 5) seed++
  let first = true
  for (const scene of evening(seed, 40, undefined, screen ? 'lento' : 'normal')) {
    if (screen && first) {
      await show(scene, 1)
      await started
      first = false
      continue
    }
    first = false
    if (scene.truth) postMessage({ truth: scene.truth.kind === 'dart' ? label(scene.truth.dart) : 'retirados' })
    await show(scene, Math.max(1, Math.round((scene.lasts / 1000) * FPS)))
  }
}

onmessage = ({ data }: MessageEvent<{ kind: 'camera' | 'screen' | 'go' }>) => {
  if (data.kind === 'go') go()
  else void play(data.kind === 'screen')
}
