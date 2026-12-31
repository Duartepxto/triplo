import { convolveFast } from './fast.ts'
import { dartAt, toWire } from '../game/board.ts'
import type { Dart } from '../game/dart.ts'
import { refine, toPicture, type Calibration } from './calibrate.ts'
import type { Picture } from './picture.ts'

/*
 * Runs the two small networks trained in treino/treinar.py. They only have convolutions, so this is
 * all it takes, in the browser or in Node.
 */

interface Net {
  layers: { in: number; out: number; size: number; stride: number }[]
  downs: number
  keep: number[]
}
export interface ModelInfo { size: number; mm: number; crop: number; where: Net; exact: Net }
export interface Model extends ModelInfo { weights: Float32Array }

/** One value for each channel, row and column, in that order. */
interface Block { data: Float32Array; channels: number; size: number }

export interface Seen {
  dart: Dart
  x: number
  y: number
  margin: number
  /** 0 to 1: how sure the model is that there is a new dart. */
  sure: number
  /** False when it believes that nobody threw. The place then means nothing. */
  there: boolean
  /** Where the first network looked, 0 to 1, over the whole straightened board. */
  glow: { data: Float32Array; size: number }
  /** The board as the model saw it, three values from 0 to 1 for each pixel. */
  flat: Float32Array
  calibration: Calibration
}

/** Below this the model believes that nobody threw. */
export const ENOUGH = 0.2

export function readModel(info: ModelInfo, file: ArrayBuffer): Model {
  const half = new DataView(file)
  const weights = Float32Array.from({ length: file.byteLength / 2 }, (_, i) => {
    const h = half.getUint16(i * 2, true)
    const e = (h >> 10) & 31
    const m = h & 1023
    return (h >> 15 ? -1 : 1) * (e === 0 ? m * 2 ** -24 : (1 + m / 1024) * 2 ** (e - 15))
  })
  return { ...info, weights }
}

function convolve(x: Block, l: Net['layers'][number], w: Float32Array, at: number, relu: boolean, fast: boolean): Block {
  const n = Math.ceil(x.size / l.stride)
  const s = x.size
  const pad = (l.size - 1) / 2
  // A border of zeros saves checking the edges at every step.
  const wide = s + 2 * pad
  const input = pad ? new Float32Array(l.in * wide * wide) : x.data
  if (pad) for (let c = 0; c < l.in; c++) for (let r = 0; r < s; r++) input.set(x.data.subarray((c * s + r) * s, (c * s + r + 1) * s), (c * wide + r + 1) * wide + 1)
  const bias = at + l.out * l.in * l.size * l.size
  const quick = fast && l.size === 3 && l.stride === 1 ? convolveFast(input, w.subarray(at, bias), l.in, l.out, n) : null
  const out = quick ?? new Float32Array(l.out * n * n)
  for (let o = 0; o < l.out; o++) {
    const from = o * n * n
    const b = w[bias + o]!
    if (!quick) for (let c = 0; c < l.in; c++) {
      const k = at + (o * l.in + c) * l.size * l.size
      if (l.size === 1) {
        const v = w[k]!
        for (let i = 0; i < n * n; i++) out[from + i]! += v * input[c * n * n + i]!
        continue
      }
      const a0 = w[k]!, a1 = w[k + 1]!, a2 = w[k + 2]!, b0 = w[k + 3]!, b1 = w[k + 4]!, b2 = w[k + 5]!, c0 = w[k + 6]!, c1 = w[k + 7]!, c2 = w[k + 8]!
      for (let r = 0; r < n; r++) {
        let p = (c * wide + r * l.stride) * wide
        let q = from + r * n
        for (let i = 0; i < n; i++, p += l.stride, q++) {
          out[q]! += a0 * input[p]! + a1 * input[p + 1]! + a2 * input[p + 2]!
            + b0 * input[p + wide]! + b1 * input[p + wide + 1]! + b2 * input[p + wide + 2]!
            + c0 * input[p + 2 * wide]! + c1 * input[p + 2 * wide + 1]! + c2 * input[p + 2 * wide + 2]!
        }
      }
    }
    for (let i = from; i < from + n * n; i++) {
      const v = out[i]! + b
      out[i] = relu && v < 0 ? 0 : v
    }
  }
  return { data: out, channels: l.out, size: n }
}

/** Doubles the first and puts the second behind it. */
function join(a: Block, b: Block): Block {
  const n = b.size
  const data = new Float32Array((a.channels + b.channels) * n * n)
  for (let c = 0; c < a.channels; c++) for (let r = 0; r < n; r++) for (let i = 0; i < n; i++) {
    data[(c * n + r) * n + i] = a.data[(c * a.size + (r >> 1)) * a.size + (i >> 1)]!
  }
  data.set(b.data, a.channels * n * n)
  return { data, channels: a.channels + b.channels, size: n }
}

const sizeOf = (net: Net) => net.layers.reduce((sum, l) => sum + l.out * (l.in * l.size * l.size + 1), 0)

export function run(net: Net, weights: Float32Array, start: number, input: Float32Array, size: number, fast = true): Block {
  let at = start
  const step = (x: Block, i: number, relu = true) => {
    const l = net.layers[i]!
    const y = convolve(x, l, weights, at, relu, fast)
    at += l.out * (l.in * l.size * l.size + 1)
    return y
  }
  let x = step({ data: input, channels: 6, size }, 0)
  const seen = [x]
  for (let i = 1; i <= net.downs; i++) seen.push((x = step(x, i)))
  const keep = [...net.keep].reverse()
  keep.forEach((k, i) => { x = step(join(x, seen[k]!), net.downs + 1 + i) })
  return step(x, net.layers.length - 1, false)
}

/** The board seen from the front, `size` pixels wide with `mm` millimetres each. */
export function straighten(p: Picture, c: Calibration, size: number, mm: number): Float32Array {
  const out = new Float32Array(3 * size * size)
  const half = (size * mm) / 2
  const { width, height, data } = p
  for (let r = 0; r < size; r++) for (let i = 0; i < size; i++) {
    for (let k = 0; k < 4; k++) {
      const [u, v] = toPicture(c, (i + (k & 1 ? 0.75 : 0.25)) * mm - half, (r + (k & 2 ? 0.75 : 0.25)) * mm - half)
      const x = Math.max(0, Math.min(width - 1.001, u))
      const y = Math.max(0, Math.min(height - 1.001, v))
      const x0 = Math.floor(x)
      const y0 = Math.floor(y)
      const fx = x - x0
      const fy = y - y0
      const o = (y0 * width + x0) * 4
      const w = width * 4
      for (let ch = 0; ch < 3; ch++) {
        out[(ch * size + r) * size + i]! += ((data[o + ch]! * (1 - fx) + data[o + 4 + ch]! * fx) * (1 - fy) + (data[o + w + ch]! * (1 - fx) + data[o + w + 4 + ch]! * fx) * fy) / 1020
      }
    }
  }
  return out
}

/** The middle of the hottest place, finer than one cell. */
function hottest(p: Float32Array, n: number): [number, number] {
  let top = 0
  for (let i = 1; i < p.length; i++) if (p[i]! > p[top]!) top = i
  const u = top % n
  const v = Math.floor(top / n)
  let sum = 0
  let x = 0
  let y = 0
  for (let r = Math.max(0, v - 2); r <= Math.min(n - 1, v + 2); r++) for (let i = Math.max(0, u - 2); i <= Math.min(n - 1, u + 2); i++) {
    const w = p[r * n + i]!
    sum += w
    x += w * (i + 0.5)
    y += w * (r + 0.5)
  }
  return [x / sum, y / sum]
}

/** From two straightened pictures to a place on the board, in millimetres from the centre. */
export function locate(m: Model, before: Float32Array, after: Float32Array): { x: number; y: number; sure: number; glow: Seen['glow'] } {
  const { size, mm, crop } = m
  const both = new Float32Array(6 * size * size)
  const one = 3 * size * size
  for (let i = 0; i < one; i++) {
    both[i] = after[i]! - 0.45
    both[one + i] = (after[i]! - before[i]!) * 2
  }
  const h = size / 2
  const small = new Float32Array(6 * h * h)
  for (let c = 0; c < 6; c++) for (let r = 0; r < h; r++) for (let i = 0; i < h; i++) {
    const o = (c * size + 2 * r) * size + 2 * i
    small[(c * h + r) * h + i] = (both[o]! + both[o + 1]! + both[o + size]! + both[o + size + 1]!) / 4
  }
  const rough = run(m.where, m.weights, 0, small, h)
  const heat = rough.data.map((v) => 1 / (1 + Math.exp(-v)))
  const sure = heat.reduce((a, b) => Math.max(a, b), 0)
  const corner = hottest(heat, rough.size).map((v) => Math.max(0, Math.min(size - crop, Math.round((v * size) / rough.size - crop / 2)))) as [number, number]
  const square = new Float32Array(6 * crop * crop)
  for (let c = 0; c < 6; c++) for (let r = 0; r < crop; r++) {
    const o = (c * size + corner[1] + r) * size + corner[0]
    square.set(both.subarray(o, o + crop), (c * crop + r) * crop)
  }
  const fine = run(m.exact, m.weights, sizeOf(m.where), square, crop).data
  const top = fine.reduce((a, b) => Math.max(a, b), -Infinity)
  const [u, v] = hottest(fine.map((q) => Math.exp(q - top)), crop)
  const half = (size * mm) / 2
  return { x: (u + corner[0]) * mm - half, y: (v + corner[1]) * mm - half, sure, glow: { data: heat, size: rough.size } }
}

/** Looks for the dart that is in `after` and not in `before`, with the trained model. */
export function see(m: Model, before: Picture, after: Picture, was: Calibration): Seen {
  const is = refine(after, was.toPicture, was.bend, [5, 4, 4]) ?? was
  const flat = straighten(after, is, m.size, m.mm)
  const { x, y, sure, glow } = locate(m, straighten(before, was, m.size, m.mm), flat)
  return { dart: dartAt(x, y), x, y, margin: toWire(x, y), sure, there: sure >= ENOUGH, glow, flat, calibration: is }
}
