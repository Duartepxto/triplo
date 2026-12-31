import { R } from '../game/board.ts'
import type { Picture } from './picture.ts'

/** Row by row. Takes millimetres on the board to pixels. */
export type Matrix = [number, number, number, number, number, number, number, number, number]

export interface Calibration {
  toPicture: Matrix
  toBoard: Matrix
  /** Bend of the lens, for a radius counted in half widths of the picture. */
  bend: number
  width: number
  height: number
  /** Typical miss of the wires found, in pixels. */
  error: number
  /** Share of the wires looked for that were found. */
  found: number
}

const times = (a: Matrix, b: Matrix): Matrix => {
  const at = (r: number, c: number) => a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[c + 3]! + a[r * 3 + 2]! * b[c + 6]!
  return [at(0, 0), at(0, 1), at(0, 2), at(1, 0), at(1, 1), at(1, 2), at(2, 0), at(2, 1), at(2, 2)]
}
const inverse = ([a, b, c, d, e, f, g, h, i]: Matrix): Matrix => {
  const A = e * i - f * h
  const B = f * g - d * i
  const C = d * h - e * g
  const k = 1 / (a * A + b * B + c * C)
  return [A * k, (c * h - b * i) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, (c * d - a * f) * k, C * k, (b * g - a * h) * k, (a * e - b * d) * k]
}
const apply = (m: Matrix, x: number, y: number): [number, number] => {
  const w = m[6] * x + m[7] * y + m[8]
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]
}

/** Moves a point from a perfect lens to the real one. */
function bendPoint([u, v]: [number, number], bend: number, width: number, height: number): [number, number] {
  const x = (u - width / 2) / (width / 2)
  const y = (v - height / 2) / (width / 2)
  const k = 1 + bend * (x * x + y * y)
  return [(x * k * width + width) / 2, (y * k * width + height) / 2]
}

type Lens = Pick<Calibration, 'toPicture' | 'bend' | 'width' | 'height'>
export const toPicture = (c: Lens, x: number, y: number): [number, number] => bendPoint(apply(c.toPicture, x, y), c.bend, c.width, c.height)

export function toBoard(c: Calibration, u: number, v: number): [number, number] {
  let p: [number, number] = [u, v]
  for (let i = 0; i < 4 && c.bend !== 0; i++) {
    const q = bendPoint(p, c.bend, c.width, c.height)
    p = [p[0] + u - q[0], p[1] + v - q[1]]
  }
  return apply(c.toBoard, p[0], p[1])
}

/** Solves a small set of equations. Null when they do not settle on one answer. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]!])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r
    ;[m[c], m[p]] = [m[p]!, m[c]!]
    if (Math.abs(m[c]![c]!) < 1e-12) return null
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const k = m[r]![c]! / m[c]![c]!
      for (let j = c; j <= n; j++) m[r]![j]! -= k * m[c]![j]!
    }
  }
  return m.map((row, i) => row[n]! / row[i]!)
}

/** 1 for the red of the board, -1 for the green, 0 for anything else. */
function paint(data: Uint8ClampedArray, o: number): number {
  const r = data[o]!
  const g = data[o + 1]!
  const b = data[o + 2]!
  if (r > 45 && r > g * 1.9 && r > b * 1.7) return 1
  // Many cameras turn the green into teal.
  if (g > 30 && g > r * 1.35 && g > b * 1.04) return -1
  return 0
}

/** x² + bxy + cy² + dx + ey + f = 0, through the points by least squares. */
function conic(points: [number, number][]): number[] | null {
  const a = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0])
  const b = [0, 0, 0, 0, 0]
  for (const [x, y] of points) {
    const row = [x * y, y * y, x, y, 1]
    for (let i = 0; i < 5; i++) {
      b[i]! -= row[i]! * x * x
      for (let j = 0; j < 5; j++) a[i]![j]! += row[i]! * row[j]!
    }
  }
  const s = solve(a, b)
  return s && 4 * s[1]! - s[0]! ** 2 > 0 ? s : null
}

/**
 * First ideas of where the board is, from the ring of doubles and the bull. More than one, because the
 * outermost paint can also belong to a coloured surround.
 */
function* locate(p: Picture): Generator<Matrix> {
  const { width, height, data } = p
  const xs: number[] = []
  const ys: number[] = []
  for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
    if (paint(data, (y * width + x) * 4) !== 0) {
      xs.push(x)
      ys.push(y)
    }
  }
  if (xs.length < 300) return
  // A surround of one colour pulls the middle its way, but the other colour is only on the board.
  const tried: [number, number][] = []
  for (const colour of [0, -1, 1]) {
    const mine = colour === 0 ? xs.map((_, i) => i) : xs.flatMap((x, i) => (paint(data, (ys[i]! * width + x) * 4) === colour ? [i] : []))
    if (mine.length < 60) continue
    const middle = (list: number[]) => mine.map((i) => list[i]!).sort((a, b) => a - b)[mine.length >> 1]!
    const cx = middle(xs)
    const cy = middle(ys)
    if (tried.some(([x, y]) => Math.hypot(x - cx, y - cy) < width * 0.01)) continue
    tried.push([cx, cy])
    const ends = lookOut(p, cx, cy)
    for (const nth of [-1, 1, 2, 0, 3]) {
      const flat = fit(p, ends.map((stops) => stops.at(nth)).filter((e) => e !== undefined), xs, ys, cx, cy)
      if (flat) yield flat
    }
  }
}

/** Looking outwards from a point, every place where paint ends. On a plain wall the last is the doubles. */
function lookOut({ width, height, data }: Picture, cx: number, cy: number): [number, number][][] {
  const size = width / 2
  const ends: [number, number][][] = []
  for (let i = 0; i < 240; i++) {
    const dx = Math.cos((i * Math.PI) / 120)
    const dy = Math.sin((i * Math.PI) / 120)
    const stops: [number, number][] = []
    let run = 0
    for (let r = 10; ; r++) {
      const x = Math.round(cx + dx * r)
      const y = Math.round(cy + dy * r)
      const inside = x >= 0 && y >= 0 && x < width && y < height
      if (inside && paint(data, (y * width + x) * 4)) run++
      else {
        if (run >= 3) stops.push([(dx * (r - 1)) / size, (dy * (r - 1)) / size])
        run = 0
      }
      if (!inside) break
    }
    if (stops.length) ends.push(stops)
  }
  return ends
}

/** The board whose doubles end at most of these places. */
function fit({ width, height, data }: Picture, edge: [number, number][], xs: number[], ys: number[], cx: number, cy: number): Matrix | null {
  const size = width / 2
  if (edge.length < 60) return null

  // Something red on the wall must not count, so the curve that pleases most points wins.
  const miss = (s: number[], [x, y]: [number, number]) => {
    const value = x * x + s[0]! * x * y + s[1]! * y * y + s[2]! * x + s[3]! * y + s[4]!
    return Math.abs(value) / Math.hypot(2 * x + s[0]! * y + s[2]!, s[0]! * x + 2 * s[1]! * y + s[3]!)
  }
  let best: [number, number][] = []
  for (let i = 0; i < 300; i++) {
    const five = Array.from({ length: 5 }, (_, k) => edge[(i * 37 + k * (41 + (i % 29))) % edge.length]!)
    const s = conic(five)
    if (!s) continue
    const near = edge.filter((e) => miss(s, e) < 0.006)
    if (near.length > best.length) best = near
  }
  const s = best.length >= 50 ? conic(best) : null
  if (!s) return null

  // The ellipse as a stretched circle: picture = middle + shape · circle.
  const [b, c, d, e, f] = s as [number, number, number, number, number]
  const det = 4 * c - b * b
  const mx = (b * e - 2 * c * d) / det
  const my = (b * d - 2 * e) / det
  const level = -(mx * mx + b * mx * my + c * my * my + d * mx + e * my + f)
  if (level <= 0) return null
  const l21 = b / 2
  const l22 = Math.sqrt(c - l21 * l21)
  const k = Math.sqrt(level)
  const shape: Matrix = [k * size, (-k * l21 * size) / l22, cx + mx * size, 0, (k * size) / l22, cy + my * size, 0, 0, 1]
  const back = inverse(shape)

  // Perspective moves the bull off the middle of the ellipse. How far tells the tilt.
  let bx = 0
  let by = 0
  let n = 0
  for (let i = 0; i < xs.length; i++) {
    const [x, y] = apply(back, xs[i]!, ys[i]!)
    if (Math.hypot(x, y) < 0.3) {
      bx += x
      by += y
      n++
    }
  }
  if (n < 5) return null
  bx /= n
  by /= n
  const v2 = Math.max(1e-9, bx * bx + by * by)
  const g = 1 / Math.sqrt(1 - v2)
  const q = (g - 1) / v2
  const tilt: Matrix = [1 + q * bx * bx, q * bx * by, g * bx, q * bx * by, 1 + q * by * by, g * by, g * bx, g * by, g]
  const flat = times(shape, tilt)

  // Red and green take turns, so the rings say how much it is rotated. The 20 is the red nearest the top.
  let turn = 0
  let most = -Infinity
  for (let deg = -18; deg < 18; deg += 0.5) {
    let score = 0
    for (let i = 0; i < 20; i++) for (const off of [-6, -3, 0, 3, 6]) for (const r of [103 / 170, 166 / 170]) {
      const a = ((i * 18 + off + deg) * Math.PI) / 180
      const [x, y] = apply(flat, r * Math.sin(a), -r * Math.cos(a))
      const o = (Math.round(y) * width + Math.round(x)) * 4
      if (x >= 0 && y >= 0 && x < width - 1 && y < height - 1) score += paint(data, o) * (i % 2 ? -1 : 1)
    }
    if (score > most) {
      most = score
      turn = (deg * Math.PI) / 180
    }
  }
  if (most < 60) return null
  const co = Math.cos(turn) / R.doubleOut
  const si = Math.sin(turn) / R.doubleOut
  return times(flat, [co, -si, 0, si, co, 0, 0, 0, 1])
}

/** Points on the wires, each with the direction across it. */
const WIRES: { x: number; y: number; nx: number; ny: number }[] = []
for (const r of [R.outer, R.trebleIn, R.trebleOut, R.doubleIn, R.doubleOut]) {
  for (let i = 0; i < 20; i++) for (const off of r === R.outer ? [0] : [-6, -3, 0, 3, 6]) {
    const a = ((i * 18 + off) * Math.PI) / 180
    WIRES.push({ x: r * Math.sin(a), y: -r * Math.cos(a), nx: Math.sin(a), ny: -Math.cos(a) })
  }
}
for (let i = 0; i < 20; i++) for (const r of [35, 45, 55, 65, 75, 85, 93, 113, 121, 130, 139, 148, 156]) {
  const a = ((i * 18 + 9) * Math.PI) / 180
  WIRES.push({ x: r * Math.sin(a), y: -r * Math.cos(a), nx: Math.cos(a), ny: Math.sin(a) })
}

function sample({ width, height, data }: Picture, x: number, y: number, ch: number): number {
  const x0 = Math.max(0, Math.min(width - 2, Math.floor(x)))
  const y0 = Math.max(0, Math.min(height - 2, Math.floor(y)))
  const fx = Math.max(0, Math.min(1, x - x0))
  const fy = Math.max(0, Math.min(1, y - y0))
  const o = (y0 * width + x0) * 4 + ch
  const w = width * 4
  return (data[o]! * (1 - fx) + data[o + 4]! * fx) * (1 - fy) + (data[o + w]! * (1 - fx) + data[o + w + 4]! * fx) * fy
}

/**
 * How far across the wire the change of colour really is, in pixels. Each side should be one plain
 * colour. The strip where the wire would be is left out, so its shine does not pull the answer.
 */
function findWire(p: Picture, u: number, v: number, nx: number, ny: number, reach: number, size: number): number | null {
  // Never look as far as the next wire: the rings are only 8 mm wide.
  const half = Math.min(reach + 4, 6.8 * size)
  const gap = 0.7 * size + 1
  const fine = 2
  const count = Math.floor(half * fine)
  const n = count * 2 + 1
  // Running sums, to get the spread of any stretch at once.
  const sum = new Float64Array((n + 1) * 3)
  const squares = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) {
    const s = (i - count) / fine
    let q = 0
    for (let ch = 0; ch < 3; ch++) {
      const value = sample(p, u + nx * s, v + ny * s, ch)
      sum[(i + 1) * 3 + ch] = sum[i * 3 + ch]! + value
      q += value * value
    }
    squares[i + 1] = squares[i]! + q
  }
  const spread = (from: number, to: number) => {
    let q = squares[to]! - squares[from]!
    for (let ch = 0; ch < 3; ch++) q -= (sum[to * 3 + ch]! - sum[from * 3 + ch]!) ** 2 / (to - from)
    return q
  }
  const g = Math.round(gap * fine)
  const costs: { at: number; cost: number }[] = []
  for (let i = g + 3; i < n - g - 3; i++) costs.push({ at: i, cost: (spread(0, i - g) + spread(i + g + 1, n)) / (n - 2 * g - 1) })
  if (costs.length < 5) return null
  let top = 0
  costs.forEach((c, i) => { if (c.cost < costs[top]!.cost) top = i })
  if (top === 0 || top === costs.length - 1) return null
  const best = costs[top]!
  let step = 0
  for (let ch = 0; ch < 3; ch++) {
    const l = best.at - g
    const r = best.at + g + 1
    step += Math.abs(sum[l * 3 + ch]! / l - (sum[n * 3 + ch]! - sum[r * 3 + ch]!) / (n - r))
  }
  if (step < 45 || best.cost > step * step * 0.15) return null
  // The best place is a small flat stretch. Its middle is the wire.
  let total = 0
  let weight = 0
  const slack = best.cost + step * step * 0.004 + 15
  for (let i = Math.max(0, top - 6); i <= Math.min(costs.length - 1, top + 6); i++) {
    const w = Math.max(0, slack - costs[i]!.cost)
    total += w * costs[i]!.at
    weight += w
  }
  return (total / weight - count) / fine
}

/** Pulls a rough calibration onto the wires. Darts in the way are ignored as odd ones out. */
export function refine(p: Picture, start: Matrix, bend = 0, reaches = [9, 8, 7, 6, 5, 5]): Calibration | null {
  const { width, height } = p
  let lens: Lens = { toPicture: start, bend, width, height }
  let error = Infinity
  let found = 0
  // The lens only gets a say once the board is nearly in place, or it bends to excuse a bad start.
  const steady = Math.max(0, reaches.length - 3)
  for (const [pass, reach] of reaches.entries()) {
    const rows: { row: number[]; off: number }[] = []
    for (const w of WIRES) {
      const [u, v] = toPicture(lens, w.x, w.y)
      if (u < 12 || v < 12 || u > width - 12 || v > height - 12) continue
      const [u2, v2] = toPicture(lens, w.x + w.nx, w.y + w.ny)
      const size = Math.hypot(u2 - u, v2 - v)
      // The direction across the picture of the wire, not of the board: they differ when seen from the side.
      const [t1, t2] = toPicture(lens, w.x - w.ny, w.y + w.nx)
      const len = Math.hypot(t1 - u, t2 - v)
      let nx = -(t2 - v) / len
      let ny = (t1 - u) / len
      if (nx * (u2 - u) + ny * (v2 - v) < 0) [nx, ny] = [-nx, -ny]
      if (size < 0.4) continue
      const off = findWire(p, u, v, nx, ny, reach, (u2 - u) * nx + (v2 - v) * ny)
      if (off === null) continue
      const row = nudges(lens).map((l) => {
        const [a, b] = toPicture(l, w.x, w.y)
        return ((a - u) * nx + (b - v) * ny) / STEP
      })
      rows.push({ row, off })
    }
    if (rows.length < 80) return null
    let step: number[] = Array(9).fill(0)
    let scale = 2
    for (let round = 0; round < 6; round++) {
      const a = Array.from({ length: 9 }, () => Array<number>(9).fill(0))
      const b = Array<number>(9).fill(0)
      const left = rows.map(({ row, off }) => off - row.reduce((sum, x, i) => sum + x * step[i]!, 0))
      const sorted = left.map(Math.abs).sort((x, y) => x - y)
      scale = Math.max(0.25, 1.48 * sorted[sorted.length >> 1]!)
      rows.forEach(({ row, off }, k) => {
        const z = left[k]! / (4.7 * scale)
        const weight = round === 0 ? 1 / (1 + Math.abs(off)) : Math.abs(z) < 1 ? (1 - z * z) ** 2 : 0
        for (let i = 0; i < 9; i++) {
          b[i]! += weight * row[i]! * off
          for (let j = 0; j < 9; j++) a[i]![j]! += weight * row[i]! * row[j]!
        }
      })
      for (let i = 0; i < 9; i++) a[i]![i]! += 1e-6 * a[i]![i]! + 1e-9
      if (pass < steady) a[8]![8]! += 1e12
      const next = solve(a, b)
      if (!next) return null
      step = next
      error = sorted[sorted.length >> 1]!
      found = left.filter((l) => Math.abs(l) < 1.5).length / WIRES.length
    }
    lens = nudge(lens, step)
  }
  return { ...lens, toBoard: inverse(lens.toPicture), error, found }
}

const STEP = 1e-4
/** Small changes to the board before it is pictured, plus the bend of the lens. */
function nudge(l: Lens, s: number[]): Lens {
  const k = R.doubleOut
  const change: Matrix = [1 + s[0]!, s[1]!, s[2]! * k, s[3]!, 1 + s[4]!, s[5]! * k, s[6]! / k, s[7]! / k, 1]
  return { ...l, toPicture: times(l.toPicture, change), bend: l.bend + s[8]! }
}
const nudges = (l: Lens): Lens[] => Array.from({ length: 9 }, (_, i) => nudge(l, Array.from({ length: 9 }, (_, j) => (i === j ? STEP : 0))))

/** Finds the board in a picture and works out how to turn any pixel into millimetres. */
export function calibrate(p: Picture): Calibration | null {
  for (const start of locate(p)) {
    const c = refine(p, start)
    if (c && c.error < 1.2 && c.found > 0.45) return c
  }
  return null
}
