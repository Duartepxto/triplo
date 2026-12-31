import { dartAt, R, toWire } from '../game/board.ts'
import type { Dart } from '../game/dart.ts'
import { calibrate, refine, toPicture, type Calibration } from './calibrate.ts'
import { ENOUGH, locate, straighten, type Model } from './model.ts'
import type { Picture } from './picture.ts'

/*
 * Follows a video of the board and says what happened: a dart went in, or the darts were taken out.
 * It only thinks hard when the picture has changed and is still again. Nothing is kept but the last
 * straightened board, in memory.
 */

export type Watching = 'searching' | 'ready' | 'reading' | 'blocked'
export type Happening =
  | { kind: 'state'; state: Watching }
  /** Where the edge of the doubles and every wire are in the picture, to draw them over the video. */
  | { kind: 'board'; outline: [number, number][]; wires: [number, number][][] }
  /** `pixel` is where the point is in the picture. `sure` goes from 0 to 1. */
  | { kind: 'dart'; dart: Dart; x: number; y: number; doubt: boolean; sure: number; pixel: [number, number] }
  | { kind: 'cleared' }

/** The picture must be still for this long, in milliseconds, before it is read. */
const STILL = 350
/** With the board hidden or gone for this long, it starts looking again from nothing. */
const LOST = 4000
/** Something big that does not move for this long is not a person. */
const STUCK = 8000
/** Surer than this, a dart counts at once. Below `MAYBE` it has to wait even longer. */
const SURE = 0.6
const MAYBE = 0.35
/** Cells of the quick look, across the board. */
const CELLS = 48
/** How much a cell must change, out of 255, to count as movement. */
const MOVED = 9
/** The most the phone may shiver, in pixels, and the light may vary from place to place. */
const SHIVER = 4
const BANDS = 0.08
/** More than this share of the board changed: that is a person, not a dart. */
const PERSON = 0.026
/** Less than this share is grain, wires and light. */
const NOTHING = 0.0006
/** The same, when a hole or a shadow may be left behind. */
const BARE = 0.0012

type Flat = Float32Array

/** A tiny grey board, quick enough to take from every frame, and how it would change if the phone moved by a pixel. */
interface Glance { grey: Float32Array; dx: Float32Array; dy: Float32Array; white: number; moved: (x: number, y: number) => Glance }

const SPOTS = 6
/** Where in the picture each cell is looked at. It only changes with the calibration. */
function places(c: Calibration): Float32Array {
  const out = new Float32Array(CELLS * CELLS * SPOTS * SPOTS * 2).fill(-1)
  const step = (2 * R.rim) / CELLS
  let o = 0
  for (let r = 0; r < CELLS; r++) for (let i = 0; i < CELLS; i++) {
    const inside = Math.hypot((i + 0.5) * step - R.rim, (r + 0.5) * step - R.rim) <= R.rim - 4
    for (let k = 0; k < SPOTS * SPOTS; k++, o += 2) {
      if (!inside) continue
      const [u, v] = toPicture(c, (i + ((k % SPOTS) + 0.5) / SPOTS) * step - R.rim, (r + (Math.floor(k / SPOTS) + 0.5) / SPOTS) * step - R.rim)
      out[o] = u
      out[o + 1] = v
    }
  }
  return out
}

function glance(p: Picture, where: Float32Array, sx = 0, sy = 0): Glance {
  const n = CELLS * CELLS
  const spots = SPOTS * SPOTS
  const grey = new Float32Array(n)
  const dx = new Float32Array(n)
  const dy = new Float32Array(n)
  const { data, width: w, height: h } = p
  const at = (x: number, y: number) => {
    const o = (y * w + x) * 4
    return data[o]! * 0.3 + data[o + 1]! * 0.59 + data[o + 2]! * 0.11
  }
  for (let i = 0; i < n; i++) {
    if (where[i * spots * 2]! < 0 && where[i * spots * 2 + 1]! < 0) continue
    for (let k = 0; k < spots; k++) {
      const o = (i * spots + k) * 2
      const x = Math.max(2, Math.min(w - 3, Math.round(where[o]! + sx)))
      const y = Math.max(2, Math.min(h - 3, Math.round(where[o + 1]! + sy)))
      grey[i]! += at(x, y) / spots
      dx[i]! += (at(x + 2, y) - at(x - 2, y)) / 4 / spots
      dy[i]! += (at(x, y + 2) - at(x, y - 2)) / 4 / spots
    }
  }
  const sorted = Float32Array.from(grey).sort()
  return { grey, dx, dy, white: Math.max(20, sorted[Math.floor(n * 0.9)]!), moved: (x, y) => glance(p, where, x, y) }
}

/** Solves three equations with three unknowns. */
function solve(m: number[][]): [number, number, number] {
  for (let i = 0; i < 3; i++) {
    const pivot = m[i]![i]! || 1e-9
    for (let r = 0; r < 3; r++) {
      if (r === i) continue
      const f = m[r]![i]! / pivot
      for (let c = i; c < 4; c++) m[r]![c]! -= f * m[i]![c]!
    }
  }
  return [m[0]![3]! / (m[0]![0]! || 1e-9), m[1]![3]! / (m[1]![1]! || 1e-9), m[2]![3]! / (m[2]![2]! || 1e-9)]
}

const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v))

/**
 * Cells that really differ between two glances. A shiver of the phone, a change of light and the bands
 * of a flickering lamp are worked out and taken away first.
 */
function differ(a: Glance, b: Glance, again = true): number {
  const n = a.grey.length
  let move: [number, number, number] = [0, 0, 0]
  const rest = a.grey.map((v, i) => v - b.grey[i]!)
  const update = () => {
    for (let i = 0; i < n; i++) rest[i] = a.grey[i]! - b.grey[i]! * (1 + move[2]) - move[0] * b.dx[i]! - move[1] * b.dy[i]!
  }
  for (let turn = 0; turn < 5; turn++) {
    const m = [[1e-3, 0, 0, 0], [0, 1e-3, 0, 0], [0, 0, 1e-3, 0]]
    for (let i = 0; i < n; i++) {
      if (b.grey[i] === 0) continue
      const weight = 1 / (1 + (rest[i]! / 5) ** 2)
      const row = [b.dx[i]!, b.dy[i]!, b.grey[i]!, a.grey[i]! - b.grey[i]!]
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) m[r]![c]! += weight * row[r]! * row[c]!
    }
    const [x, y, light] = solve(m)
    move = [clamp(x, SHIVER), clamp(y, SHIVER), clamp(light, 0.5)]
    update()
  }
  // Look again with the shiver undone, instead of trusting the slope of each cell.
  if (again && Math.hypot(move[0], move[1]) > 0.3) return differ(a.moved(-move[0], -move[1]), b, false)
  const most = Math.max(5, (MOVED * a.white) / 200)
  // The light of each part of the board, smooth from one part to the next.
  const parts = 12
  const block = CELLS / parts
  const ratios: number[] = []
  const bands = new Float32Array(parts * parts)
  for (let q = 0; q < bands.length; q++) {
    ratios.length = 0
    const r0 = Math.floor(q / parts) * block
    const c0 = (q % parts) * block
    for (let r = Math.max(0, r0 - 1); r < Math.min(CELLS, r0 + block + 1); r++) for (let c = Math.max(0, c0 - 3); c < Math.min(CELLS, c0 + block + 3); c++) {
      const i = r * CELLS + c
      if (b.grey[i]! > 0) ratios.push(rest[i]! / (b.grey[i]! + 10))
    }
    bands[q] = clamp(ratios.sort((x, y) => x - y)[ratios.length >> 1] ?? 0, BANDS)
  }
  const slack = 0.4 * Math.hypot(move[0], move[1])
  const odd = new Uint8Array(n)
  for (let r = 0; r < CELLS; r++) for (let c = 0; c < CELLS; c++) {
    const i = r * CELLS + c
    if (b.grey[i] === 0) continue
    const v = Math.max(0, Math.min(parts - 1.001, (r + 0.5) / block - 0.5))
    const u = Math.max(0, Math.min(parts - 1.001, (c + 0.5) / block - 0.5))
    const q = Math.floor(v) * parts + Math.floor(u)
    const fu = u % 1
    const fv = v % 1
    const band = (bands[q]! * (1 - fu) + bands[q + 1]! * fu) * (1 - fv) + (bands[q + parts]! * (1 - fu) + bands[q + parts + 1]! * fu) * fv
    // Along the wires a bigger shiver never cancels out completely.
    if (Math.abs(rest[i]! - band * (b.grey[i]! + 10)) > most + slack * Math.hypot(b.dx[i]!, b.dy[i]!)) odd[i] = 1
  }
  // A dart takes several cells together. One on its own is a wire that did not line up.
  let count = 0
  for (let r = 1; r < CELLS - 1; r++) for (let c = 1; c < CELLS - 1; c++) {
    const i = r * CELLS + c
    if (odd[i] && odd[i - 1]! + odd[i + 1]! + odd[i - CELLS]! + odd[i + CELLS]! >= 2) count++
  }
  return count
}

/** Adds up still frames, so the grain fades and the bands of a lamp even out. */
function makeStack() {
  let sum: Float32Array | null = null
  let first: Picture | null = null
  let count = 0
  let grain = 0
  return {
    get count() { return count },
    /** How many frames it takes to see clearly: more of them when there is little light. */
    enough: (white: number) => Math.max(3, Math.min(10, Math.ceil((grain / white / 0.012) ** 2))),
    clear() { count = 0 },
    add(p: Picture) {
      if (!sum || sum.length !== p.data.length) sum = new Float32Array(p.data.length)
      if (count === 0) {
        sum.set(p.data)
        first = p
      } else {
        for (let i = 0; i < sum.length; i++) sum[i]! += p.data[i]!
        if (count === 1 && first) {
          const apart: number[] = []
          for (let i = 1; i < sum.length; i += 1604) apart.push(Math.abs(p.data[i]! - first.data[i]!))
          grain = apart.sort((x, y) => x - y)[apart.length >> 1]!
          first = null
        }
      }
      count++
    },
    picture(like: Picture): Picture {
      const data = new Uint8ClampedArray(like.data.length)
      if (sum) for (let i = 0; i < data.length; i++) data[i] = sum[i]! / count
      return { width: like.width, height: like.height, data }
    },
  }
}

/** Brings the light of one straightened board to that of another, place by place, but never enough to hide an arm. */
function relight(flat: Flat, like: Flat, size: number): Flat {
  const n = size * size
  const out = new Float32Array(flat.length)
  const grid = 8
  const side = size / grid
  const middle = (list: number[], otherwise: number) => (list.length > 20 ? list.sort((x, y) => x - y)[list.length >> 1]! : otherwise)
  for (let ch = 0; ch < 3; ch++) {
    const ratio = (i: number, into: number[]) => { if (like[i]! > 0.2 && flat[i]! > 0.1) into.push(like[i]! / flat[i]!) }
    const all: number[] = []
    for (let i = ch * n; i < (ch + 1) * n; i += 53) ratio(i, all)
    const whole = middle(all, 1)
    const local = new Float32Array(grid * grid)
    for (let q = 0; q < grid * grid; q++) {
      const near: number[] = []
      const r0 = Math.floor(q / grid) * side
      const c0 = (q % grid) * side
      for (let r = Math.max(0, r0 - side / 2); r < Math.min(size, r0 + side * 1.5); r += 4) for (let c = Math.max(0, c0 - side / 2); c < Math.min(size, c0 + side * 1.5); c += 4) ratio(ch * n + r * size + c, near)
      local[q] = whole * (1 + clamp(middle(near, whole) / whole - 1, BANDS))
    }
    for (let r = 0; r < size; r++) {
      const v = Math.max(0, Math.min(grid - 1.001, (r + 0.5) / side - 0.5))
      const r0 = Math.floor(v)
      for (let c = 0; c < size; c++) {
        const u = Math.max(0, Math.min(grid - 1.001, (c + 0.5) / side - 0.5))
        const c0 = Math.floor(u)
        const q = r0 * grid + c0
        const k = (local[q]! * (1 - u + c0) + local[q + 1]! * (u - c0)) * (1 - v + r0) + (local[q + grid]! * (1 - u + c0) + local[q + grid + 1]! * (u - c0)) * (v - r0)
        out[ch * n + r * size + c] = flat[ch * n + r * size + c]! * k
      }
    }
  }
  return out
}

const apart = (a: Flat, b: Flat, i: number, n: number) => Math.abs(a[i]! - b[i]!) + Math.abs(a[i + n]! - b[i + n]!) + Math.abs(a[i + 2 * n]! - b[i + 2 * n]!)

/** What changed between two straightened boards, and how much of that went back to the empty board. Shares of the picture. */
function compare(now: Flat, last: Flat, empty: Flat, size: number): { changed: number; back: number } {
  const n = size * size
  let changed = 0
  let back = 0
  for (let r = 1; r < size - 1; r++) for (let c = 1; c < size - 1; c++) {
    const i = r * size + c
    if (apart(now, last, i, n) < 0.35) continue
    // Alone among still neighbours it is only a wire that slipped.
    let company = 0
    for (const j of [i - 1, i + 1, i - size, i + size]) if (apart(now, last, j, n) >= 0.35) company++
    if (company < 3) continue
    changed++
    if (apart(now, empty, i, n) < 0.5 * apart(last, empty, i, n)) back++
  }
  return { changed: changed / n, back: back / n }
}

/** Whether what was new in `then` is still there now. An arm would have moved. */
function stays(then: Flat, last: Flat, now: Flat, size: number): boolean {
  const n = size * size
  let fresh = 0
  let same = 0
  for (let i = 0; i < n; i++) {
    if (apart(then, last, i, n) < 0.35) continue
    fresh++
    if (apart(now, then, i, n) < 0.5 * apart(then, last, i, n)) same++
  }
  return fresh > 0 && same > 0.8 * fresh
}

/** What the model was given and what it made of it, to be shown. `seen` is null when the board is empty. */
export type OnLook = (flat: Float32Array, seen: ReturnType<typeof locate> | null) => void

/** The wires of a board, in millimetres. */
const RINGS = [R.bull, R.outer, R.trebleIn, R.trebleOut, R.doubleIn, R.doubleOut].map((r) =>
  Array.from({ length: 49 }, (_, i): [number, number] => [r * Math.sin((i * Math.PI) / 24), -r * Math.cos((i * Math.PI) / 24)]))
const SPOKES = Array.from({ length: 20 }, (_, i) => ((i + 0.5) * Math.PI) / 10).map((a) =>
  [R.outer, R.doubleOut].map((r): [number, number] => [r * Math.sin(a), -r * Math.cos(a)]))

/** `onRead` is called right before the slow part, so the screen can say so at once. */
export function makeWatcher(model: Model, onRead: () => void = () => {}, onLook: OnLook = () => {}) {
  let state: Watching = 'searching'
  let c: Calibration | null = null
  let where: Float32Array | null = null
  /** The board as it was last understood, and with no darts at all. It must be empty at the start. */
  let last: Flat | null = null
  let empty: Flat | null = null
  let glanceOfLast: Glance | null = null
  let glanceBefore: Glance | null = null
  let glanceDone: Glance | null = null
  /** A decision that waits to see if the picture stays the same. */
  let waiting: { until: number; now: Flat; dart: boolean; done: () => Happening[] } | null = null
  let stillSince = 0
  let lastGood = 0
  const stack = makeStack()

  /** The straightened board. In a dark room it is brought up to the light the model was trained with. */
  const flatten = (p: Picture, k: Calibration): Flat => {
    const flat = straighten(p, k, model.size, model.mm)
    const white = Float32Array.from({ length: Math.floor(flat.length / 37) }, (_, i) => flat[i * 37]!).sort()
    const top = white[Math.floor(white.length * 0.9)]!
    return top < 0.6 ? flat.map((v) => (v * 0.8) / Math.max(0.1, top)) : flat
  }
  const outline = (k: Calibration): Happening => ({
    kind: 'board',
    outline: Array.from({ length: 48 }, (_, i) => toPicture(k, R.doubleOut * Math.sin((i * Math.PI) / 24), -R.doubleOut * Math.cos((i * Math.PI) / 24))),
    wires: [...RINGS, ...SPOKES].map((line) => line.map(([x, y]) => toPicture(k, x, y))),
  })
  const become = (to: Watching): Happening[] => {
    if (state === to) return []
    state = to
    return [{ kind: 'state', state: to }]
  }
  const adopt = (k: Calibration) => {
    c = k
    where = places(k)
  }
  const forget = () => {
    c = where = null
    glanceBefore = glanceDone = glanceOfLast = null
    waiting = null
    stack.clear()
  }

  /** Takes the next frame of the video, with its time in milliseconds. */
  return function look(p: Picture, time: number): Happening[] {
    if (!c || !where) {
      const found = calibrate(p)
      if (!found) return become('searching')
      adopt(found)
      glanceBefore = glance(p, places(found))
      stillSince = lastGood = time
      stack.clear()
      stack.add(p)
      return []
    }

    const view = glance(p, where)
    const moving = !glanceBefore || differ(view, glanceBefore) > 0
    glanceBefore = view
    if (moving) {
      stillSince = time
      stack.clear()
      stack.add(p)
      // The very first time it must stay put. Afterwards an arm may well be passing.
      if (!last) forget()
      return []
    }
    if (glanceOfLast && differ(view, glanceOfLast) === 0) {
      lastGood = time
      waiting = null
      stack.clear()
      return time - stillSince < STILL ? [] : become('ready')
    }
    // The same view is never read twice.
    if (glanceDone && differ(view, glanceDone) === 0) {
      if (waiting && time - stillSince >= waiting.until) {
        const { done } = waiting
        waiting = null
        return done()
      }
      if (waiting || time - lastGood < LOST) return []
      forget()
      return become('searching')
    }
    stack.add(p)
    if (time - stillSince < STILL || stack.count < stack.enough(view.white)) return []

    // Something is different and everything is still. From here on comes the slow part.
    onRead()
    const clear = stack.picture(p)
    stack.clear()
    glanceDone = view
    const good = (k: Calibration | null) => (k && k.error < 1.2 && k.found > 0.45 ? k : null)
    let is = good(refine(clear, c.toPicture, c.bend, [5, 4, 4]))
    const out: Happening[] = []
    if (!is) {
      // Hidden, or somebody knocked the phone. If the board is in full view somewhere else, follow it there.
      is = good(calibrate(clear))
      if (is) out.push(outline(is))
    }
    if (!is) {
      waiting = null
      return become('blocked')
    }
    const k = is
    if (!last || !empty) {
      last = empty = flatten(clear, k)
      onLook(last, null)
      adopt(k)
      glanceOfLast = glance(p, places(k))
      lastGood = time
      return [outline(k), ...become('ready')]
    }
    if (out.length) adopt(k)
    const now = relight(flatten(clear, k), last, model.size)
    // A doubtful dart, and then another one came. If the first is still there, it was a dart.
    if (waiting?.dart && stays(waiting.now, last, now, model.size)) out.push(...waiting.done())
    waiting = null

    const settle = (flat: Flat) => {
      adopt(k)
      last = flat
      glanceOfLast = glance(p, places(k))
      lastGood = time
    }
    // First of all: is it simply empty again? However much changed, that settles it.
    const bare = relight(empty, now, model.size)
    const { changed, back } = compare(now, last, bare, model.size)
    if (changed < NOTHING) {
      settle(now)
      return [...out, ...become('ready')]
    }
    const left = back > 0.5 * changed ? compare(now, bare, bare, model.size).changed : 1
    if (left < BARE || (left < 4 * BARE && locate(model, bare, now).sure < ENOUGH)) {
      settle(now)
      empty = now
      onLook(now, null)
      return [...out, ...become('ready'), { kind: 'cleared' }]
    }
    // Some darts came out and nothing else is new.
    if (back > 0.5 * changed && changed - back < 3 * BARE) {
      settle(now)
      return [...out, ...become('ready')]
    }
    if (changed > PERSON) {
      // Nobody stands this still. Whatever it is, it belongs to the board from now on.
      waiting = { until: STUCK, now, dart: false, done: () => { settle(now); return become('ready') } }
      return [...out, ...become('blocked')]
    }
    const seen = locate(model, last, now)
    onLook(now, seen)
    const margin = toWire(seen.x, seen.y)
    const done = () => {
      settle(now)
      // Not a dart, but it stays: something fell, or the light changed. It is part of the board now.
      if (seen.sure < ENOUGH) return become('ready')
      return [...become('ready'), { kind: 'dart' as const, dart: dartAt(seen.x, seen.y), x: seen.x, y: seen.y, doubt: margin < 1 || seen.sure < SURE, sure: seen.sure, pixel: toPicture(k, seen.x, seen.y) }]
    }
    if (seen.sure >= SURE) return [...out, ...done()]
    // A hand can look a little like a dart, but it does not stay still for long.
    waiting = { until: seen.sure >= MAYBE ? 1200 : 2500, now, dart: seen.sure >= ENOUGH, done }
    return seen.sure >= ENOUGH ? [...out, ...become('reading')] : out
  }
}
