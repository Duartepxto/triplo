import { advise, type Advice } from '../vision/advice'
import { ENOUGH, locate, readModel, type ModelInfo } from '../vision/model'
import { makeWatcher, type Happening, type OnLook } from '../vision/watcher'

/** Reads the video away from the page, so the game never stutters. Frames are looked at and forgotten. */
let look: ReturnType<typeof makeWatcher> | null = null
let canvas: OffscreenCanvas | null = null

export type FromWatcher = { kind: 'loaded' } | { kind: 'reading' } | { kind: 'failed' } | { kind: 'seen'; happenings: Happening[]; width: number; height: number; took: number; photo: Blob | null; advice: Advice | null; view: View | null }
export type ToWatcher = { frame: ImageBitmap; time: number; keep: boolean; snap: boolean; explain: boolean }

/** What the model saw the last time it looked: the board from the front, with where it was looking lit up. */
export interface View { image: ImageData; at: [number, number] | null; sure: number }
let view: View | null = null
let explaining = false

async function load() {
  const [info, file] = await Promise.all([fetch('/modelo/modelo.json'), fetch('/modelo/modelo.bin')])
  if (!info.ok || !file.ok) throw new Error('The model did not load')
  const model = readModel((await info.json()) as ModelInfo, await file.arrayBuffer())
  // Once for nothing, so the first dart does not pay for the browser warming up.
  const nothing = new Float32Array(3 * model.size * model.size)
  locate(model, nothing, nothing)
  look = makeWatcher(model, () => say({ kind: 'reading' }), (flat, seen) => {
    if (explaining) view = draw(flat, seen, model.size, model.mm)
  })
}

function draw(flat: Float32Array, seen: Parameters<OnLook>[1], n: number, mm: number): View {
  const image = new ImageData(n, n)
  const glow = seen?.glow
  for (let i = 0; i < n * n; i++) {
    const g = glow ? glow.data[Math.floor((Math.floor(i / n) * glow.size) / n) * glow.size + Math.floor(((i % n) * glow.size) / n)]! : 0
    // Dimmed, so what stands out is where the model is looking.
    const of = (ch: number, blue: number) => flat[ch * n * n + i]! * 255 * 0.6 * (1 - g) + blue * g
    image.data.set([of(0, 57), of(1, 135), of(2, 229), 255], i * 4)
  }
  const wide = n * mm
  return { image, at: seen && seen.sure >= ENOUGH ? [seen.x / wide + 0.5, seen.y / wide + 0.5] : null, sure: seen?.sure ?? 0 }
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
  const { frame, time, keep, snap, explain } = data
  explaining = explain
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
  say({ kind: 'seen', happenings, width, height, took, photo, advice, view })
  view = null
}
