import { advise, type Advice } from '../vision/advice'
import { locate, readModel, type ModelInfo } from '../vision/model'
import { makeWatcher, type Happening } from '../vision/watcher'

/** Reads the video away from the page, so the game never stutters. Frames are looked at and forgotten. */
let look: ReturnType<typeof makeWatcher> | null = null
let canvas: OffscreenCanvas | null = null

export type FromWatcher = { kind: 'loaded' } | { kind: 'reading' } | { kind: 'failed' } | { kind: 'seen'; happenings: Happening[]; width: number; height: number; took: number; photo: Blob | null; advice: Advice | null }
export type ToWatcher = { frame: ImageBitmap; time: number; keep: boolean; snap: boolean }

async function load() {
  const [info, file] = await Promise.all([fetch('/modelo/modelo.json'), fetch('/modelo/modelo.bin')])
  if (!info.ok || !file.ok) throw new Error('The model did not load')
  const model = readModel((await info.json()) as ModelInfo, await file.arrayBuffer())
  // Once for nothing, so the first dart does not pay for the browser warming up.
  const nothing = new Float32Array(3 * model.size * model.size)
  locate(model, nothing, nothing)
  look = makeWatcher(model, () => say({ kind: 'reading' }))
}

const say = (m: FromWatcher) => postMessage(m)
load().then(() => say({ kind: 'loaded' }), () => say({ kind: 'failed' }))

/** The edge of the doubles, as last found. */
let outline: [number, number][] = []
let advice: Advice | null = null
let advised = -Infinity

/** A picture of the board alone. Whatever is around it, people included, is painted over. */
function still(c: OffscreenCanvasRenderingContext2D): Promise<Blob> {
  const { width, height } = c.canvas
  const [x, y] = outline.reduce(([a, b], [u, v]) => [a + u / outline.length, b + v / outline.length], [0, 0])
  c.save()
  c.globalCompositeOperation = 'destination-in'
  c.beginPath()
  for (const [u, v] of outline) c.lineTo(x + (u - x) * 1.6, y + (v - y) * 1.6)
  c.fill()
  c.globalCompositeOperation = 'destination-over'
  c.fillStyle = '#444'
  c.fillRect(0, 0, width, height)
  c.restore()
  return c.canvas.convertToBlob({ type: 'image/png' })
}

onmessage = async ({ data }: MessageEvent<ToWatcher>) => {
  const { frame, time, keep, snap } = data
  const { width, height } = frame
  if (canvas?.width !== width || canvas.height !== height) canvas = new OffscreenCanvas(width, height)
  const c = canvas.getContext('2d', { willReadFrequently: true })
  c?.drawImage(frame, 0, 0)
  frame.close()
  const began = performance.now()
  const picture = c?.getImageData(0, 0, width, height)
  const happenings = picture && look ? look(picture, time) : []
  const took = performance.now() - began
  for (const h of happenings) {
    if (h.kind === 'board') outline = h.outline
    if (h.kind === 'state' && h.state === 'searching') outline = []
  }
  if (picture && (time - advised > 1500 || happenings.some((h) => h.kind === 'board'))) {
    advised = time
    advice = advise(picture, outline)
  }
  const photo = keep && c && outline.length && (snap || happenings.some((h) => h.kind !== 'state')) ? await still(c) : null
  say({ kind: 'seen', happenings, width, height, took, photo, advice })
}
