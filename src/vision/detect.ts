import { dartAt, R, toWire } from '../game/board.ts'
import type { Dart } from '../game/dart.ts'
import { refine, toBoard, toPicture, type Calibration } from './calibrate.ts'
import type { Picture } from './picture.ts'

export interface Found {
  dart: Dart
  /** Where the point went in, in millimetres from the centre. */
  x: number
  y: number
  /** Millimetres to the nearest wire. Small means it is worth a second look. */
  margin: number
  /** 0 to 1: how well what was seen looks like a dart. */
  fit: number
  /** The board as seen in this picture, to start the next one from. */
  calibration: Calibration
}

type Vec = [number, number, number]
/** Where the point is, how much the dart leans sideways and upwards, and how its flights are turned. */
type Guess = [number, number, number, number, number]

/** The camera in board space, worked out from the calibration. */
function pose(c: Calibration): (x: number, y: number, z: number) => [number, number] {
  // Square pixels and a centred lens leave the focal length as the only unknown.
  const m = c.toPicture
  const cx = c.width / 2
  const cy = c.height / 2
  const h = [m[0] - cx * m[6], m[1] - cx * m[7], m[2] - cx * m[8], m[3] - cy * m[6], m[4] - cy * m[7], m[5] - cy * m[8]] as const
  // Seen from the front the numbers say nothing about the lens, so the usual phone lens weighs in.
  const usual = (0.76 * Math.max(c.width, c.height)) ** 2
  const k1 = m[6] * m[7] * 1e6
  const k2 = (m[6] ** 2 - m[7] ** 2) * 1e6
  const d1 = -(h[0] * h[1] + h[3] * h[4]) * 1e6
  const d2 = -(h[0] ** 2 + h[3] ** 2 - h[1] ** 2 - h[4] ** 2) * 1e6
  const prior = 0.02
  const f2 = Math.max(usual * 0.5, Math.min(usual * 2, (k1 * d1 + k2 * d2 + prior * usual) / (k1 * k1 + k2 * k2 + prior)))
  const f = Math.sqrt(f2)
  const a: Vec = [h[0] / f, h[3] / f, m[6]]
  const b: Vec = [h[1] / f, h[4] / f, m[7]]
  const n = Math.sqrt(Math.hypot(...a) * Math.hypot(...b))
  // Out of the board, towards the player.
  const out: Vec = [-(a[1] * b[2] - a[2] * b[1]) / n, -(a[2] * b[0] - a[0] * b[2]) / n, -(a[0] * b[1] - a[1] * b[0]) / n]
  const flat: Calibration = { ...c, bend: 0 }
  return (x, y, z) => {
    if (z === 0) return toPicture(c, x, y)
    const w = m[6] * x + m[7] * y + m[8]
    const px = m[0] * x + m[1] * y + m[2] + z * (out[0] * f + out[2] * cx)
    const py = m[3] * x + m[4] * y + m[5] + z * (out[1] * f + out[2] * cy)
    const pw = w + z * out[2]
    return bent(flat, c.bend, px / pw, py / pw)
  }
}
function bent(c: Calibration, bend: number, u: number, v: number): [number, number] {
  const x = (u - c.width / 2) / (c.width / 2)
  const y = (v - c.height / 2) / (c.width / 2)
  const k = 1 + bend * (x * x + y * y)
  return [((x * k + 1) * c.width) / 2, c.height / 2 + (y * k * c.width) / 2]
}

/**
 * What is new in a picture, from 0 to 1 for each pixel. The camera may have moved a hair and the
 * light changed a little. A shadow only darkens, so it counts for less than a dart.
 */
function changes(before: Picture, after: Picture, was: Calibration, is: Calibration): { seen: Float32Array; raw: Float32Array; grain: number } {
  const { width, height } = after
  const [u0, v0] = toPicture(was, 0, 0)
  const [u1, v1] = toPicture(is, 0, 0)
  const dx = u1 - u0
  const dy = v1 - v0
  const a = after.data
  const b = before.data
  const gain = [0, 1, 2].map((ch) => {
    const ratios: number[] = []
    for (let o = 0; o < a.length; o += 4 * 97) if (b[o + ch]! > 60 && b[o + ch]! < 240) ratios.push(a[o + ch]! / b[o + ch]!)
    return ratios.sort((x, y) => x - y)[ratios.length >> 1] ?? 1
  })
  const old = new Float32Array(width * height * 3)
  const fx = -dx - Math.floor(-dx)
  const fy = -dy - Math.floor(-dy)
  const ix = Math.floor(-dx)
  const iy = Math.floor(-dy)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const x0 = Math.max(0, Math.min(width - 2, x + ix))
    const y0 = Math.max(0, Math.min(height - 2, y + iy))
    const o = (y0 * width + x0) * 4
    const w = width * 4
    for (let ch = 0; ch < 3; ch++) {
      old[(y * width + x) * 3 + ch] = gain[ch]! * ((b[o + ch]! * (1 - fx) + b[o + 4 + ch]! * fx) * (1 - fy) + (b[o + w + ch]! * (1 - fx) + b[o + w + 4 + ch]! * fx) * fy)
    }
  }
  const raw = new Float32Array(width * height)
  const full = new Float32Array(width * height)
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x
    const d = [0, 1, 2].map((ch) => a[i * 4 + ch]! - old[i * 3 + ch]!)
    // Next to a wire a tiny slip looks like a change. Only what no neighbour explains is new.
    let least = Math.abs(d[0]!) + Math.abs(d[1]!) + Math.abs(d[2]!)
    if (least > 24) {
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        least = Math.min(least, Math.abs(a[i * 4]! - old[j * 3]!) + Math.abs(a[i * 4 + 1]! - old[j * 3 + 1]!) + Math.abs(a[i * 4 + 2]! - old[j * 3 + 2]!))
      }
    }
    const [r, g, bl] = [old[i * 3]!, old[i * 3 + 1]!, old[i * 3 + 2]!]
    const sum = r + g + bl
    const k = (a[i * 4]! + a[i * 4 + 1]! + a[i * 4 + 2]!) / (sum + 1)
    let shadow = false
    if (k < 0.97 && k > 0.2) {
      const tint = Math.abs(a[i * 4]! - k * r) + Math.abs(a[i * 4 + 1]! - k * g) + Math.abs(a[i * 4 + 2]! - k * bl)
      shadow = tint < 14 + 0.05 * sum
    }
    full[i] = least
    raw[i] = shadow ? Math.min(least * 0.35, 22) : least
  }
  // The grain of the picture sets how much change is worth noticing.
  const some: number[] = []
  for (let i = 0; i < raw.length; i += 61) some.push(raw[i]!)
  const grain = some.sort((x, y) => x - y)[some.length >> 1]!
  const low = Math.max(12, grain * 2)
  const high = low + 40
  const out = new Float32Array(raw.length)
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x
    const m = (raw[i]! * 2 + raw[i - 1]! + raw[i + 1]! + raw[i - width]! + raw[i + width]!) / 6
    out[i] = Math.max(0, Math.min(1, (m - low) / (high - low)))
  }
  return { seen: out, raw: full, grain }
}

/** Half the thickness of a common dart, by distance from the point. */
const thickness = (s: number) => (s < 28 ? 1.1 : s < 78 ? 3.2 : 2.3)

/** Finds the dart that is in `after` and not in `before`. Null when nothing looks like one. */
export function findDart(before: Picture, after: Picture, was: Calibration): Found | null {
  const is = refine(after, was.toPicture, was.bend, [5, 4, 4]) ?? was
  const { width, height } = after
  const { seen, raw, grain } = changes(before, after, was, is)
  const place = pose(is)
  const at = (u: number, v: number) => {
    const x = Math.round(u)
    const y = Math.round(v)
    return x < 0 || y < 0 || x >= width || y >= height ? 0 : seen[y * width + x]!
  }

  // A black shaft over black sisal changes nothing. There the picture cannot say yes or no.
  const maybe = (u: number, v: number) => {
    const x = Math.round(u)
    const y = Math.round(v)
    if (x < 0 || y < 0 || x >= width || y >= height) return 0.4
    const i = y * width + x
    const dark = after.data[i * 4]! + after.data[i * 4 + 1]! + after.data[i * 4 + 2]! < 200
    return dark ? Math.max(0.45, seen[i]!) : seen[i]!
  }

  /** How much the change looks like a dart with its point at x, y, leaning by a and b. */
  const score = (x: number, y: number, a: number, b: number, step: number): number => {
    let total = 0
    let weight = 0
    const [u0, v0] = place(x, y, 0)
    const [u1, v1] = place(x + a * 100, y + b * 100, 100)
    const length = Math.hypot(u1 - u0, v1 - v0)
    // Pointing almost straight at the camera there is no line to follow.
    if (length < 4) return -1
    const nx = -(v1 - v0) / length
    const ny = (u1 - u0) / length
    const scale = Math.hypot(...sub(place(x + 5, y, 0), place(x - 5, y, 0))) / 10
    // Seen almost from the front, the flights stand behind the barrel and hide what is beside it.
    const [fu, fv] = place(x + a * 130, y + b * 130, 130)
    const wide = (21 * scale + 3) ** 2
    for (let s = 1; s < 142; s += step) {
      const [u, v] = place(x + a * s, y + b * s, s)
      const half = thickness(s) * scale
      const w = s < 30 ? 1.6 : 1
      const inside = (maybe(u, v) + maybe(u + nx * half * 0.5, v + ny * half * 0.5) + maybe(u - nx * half * 0.5, v - ny * half * 0.5)) / 3
      const o = half + 2.5
      const hidden = (fu - u) ** 2 + (fv - v) ** 2 < wide
      const beside = hidden ? 0.5 : s < 76 ? (at(u + nx * o, v + ny * o) + at(u - nx * o, v - ny * o)) / 2 : 0
      total += w * (inside - 0.7 * beside)
      weight += w
    }
    // Before the point there must be nothing.
    const dx = (u1 - u0) / length
    const dy = (v1 - v0) / length
    let past = 0
    for (let k = 2; k <= 10; k += 2) past += at(u0 - dx * k, v0 - dy * k)
    return total / weight - 0.05 * past
  }

  // The flights are wide and a dart must explain all that changed, not only a line in the middle of it.
  const lit: [number, number, number][] = []
  for (let v = 1; v < height; v += 3) for (let u = 1; u < width; u += 3) if (at(u, v) > 0.5) lit.push([u, v, at(u, v)])
  const some = lit.filter((_, i) => i % Math.ceil(lit.length / 500) === 0)
  const mass = some.reduce((sum, l) => sum + l[2], 0) || 1
  /** The outline of a whole dart, with its four flights, against all that changed. */
  const outline = ([x, y, a, b, spin]: Guess) => {
    const along = Math.sqrt(1 + a * a + b * b)
    const on = (s: number, h: number, turn: number) => {
      const z = s / along
      const e = h * Math.cos(turn)
      const f = h * Math.sin(turn)
      return place(x + a * z + e, y + b * z + f, z - a * e - b * f)
    }
    const body = [0, 28, 78, 140].map((s) => {
      const [u, v] = on(s, 0, 0)
      const [w, t] = on(s, 1, 0)
      return { u, v, scale: Math.hypot(w - u, t - v) }
    })
    let there = 0
    let count = 0
    const blades: number[][][] = []
    for (let k = 0; k < 4; k++) {
      const turn = spin + (k * Math.PI) / 2
      blades.push([on(110, 0, turn), on(122, 17, turn), on(150, 17, turn), on(150, 0, turn)])
      for (const s of [122, 134, 146]) for (const h of [5, 10, 15]) {
        there += maybe(...on(s, h, turn))
        count++
      }
    }
    const inBlade = (u: number, v: number, q: number[][]) => {
      // Inside, or within 3 pixels of a side: seen from its edge a flight is only a line.
      let sign = 0
      let inside = true
      let near = false
      for (let i = 0; i < 4; i++) {
        const [u0, v0] = q[i] as [number, number]
        const [u1, v1] = q[(i + 1) % 4] as [number, number]
        const du = u1 - u0
        const dv = v1 - v0
        const c = du * (v - v0) - dv * (u - u0)
        if (sign === 0) sign = Math.sign(c)
        else if (c * sign < 0) inside = false
        const t = Math.max(0, Math.min(1, ((u - u0) * du + (v - v0) * dv) / (du * du + dv * dv + 1e-9)))
        if ((u0 + t * du - u) ** 2 + (v0 + t * dv - v) ** 2 < 9) near = true
      }
      return inside || near
    }
    let sum = 0
    for (const [u, v, w] of some) {
      let hit = false
      for (let i = 0; i < 3 && !hit; i++) {
        const p = body[i]!
        const q = body[i + 1]!
        const du = q.u - p.u
        const dv = q.v - p.v
        const t = Math.max(0, Math.min(1, ((u - p.u) * du + (v - p.v) * dv) / (du * du + dv * dv + 1e-9)))
        hit = (p.u + t * du - u) ** 2 + (p.v + t * dv - v) ** 2 < ((i ? 3.6 : 1.5) * q.scale + 1.5) ** 2
      }
      if (hit || blades.some((q) => inBlade(u, v, q))) sum += w
    }
    return { like: 2 * (sum / mass) + there / count, area: (sum / some.length) * lit.length * 9 }
  }
  // Darts land level or with the tail a little up, rarely far to the side.
  const odd = ([, , a, b]: Guess) => (a / 0.14) ** 2 + ((b + 0.17) / 0.2) ** 2
  const judge = (g: Guess, step: number) => score(g[0], g[1], g[2], g[3], step) + outline(g).like - 0.04 * odd(g)

  /**
   * Finds where the thin steel really ends. The flights are big and easy to place, so the line turns
   * a little around them and the point slides along it.
   */
  const sharpen = (g: Guess): [number, number] => {
    const [x, y, a, b] = g
    const [u0, v0] = place(x, y, 0)
    const [u1, v1] = place(x + a * 130, y + b * 130, 130)
    const length = Math.hypot(u1 - u0, v1 - v0)
    if (length < 20) return [x, y]
    const near = (u: number, v: number) => {
      const px = Math.max(0, Math.min(width - 1, Math.round(u)))
      const py = Math.max(0, Math.min(height - 1, Math.round(v)))
      return Math.min(260, raw[py * width + px]!)
    }
    const mm = 130 / length
    const out = Math.round(Math.min(60, 45 / mm))
    const into = Math.round(Math.min(24, 20 / mm))
    const start = out + 8
    let best = { s: 0.9, u: u0, v: v0 }
    for (let turn = -10; turn <= 10; turn++) {
      const tu = u0 - ((v1 - v0) / length) * turn
      const tv = v0 + ((u1 - u0) / length) * turn
      const l = Math.hypot(u1 - tu, v1 - tv)
      const dx = (u1 - tu) / l
      const dy = (v1 - tv) / l
      const strip = (k: number, w: number) => near(tu + dx * k - dy * w, tv + dy * k + dx * w)
      const line: number[] = []
      const beside: number[] = []
      for (let k = -start; k <= into + 14; k++) {
        line.push((strip(k, -1) + strip(k, -0.5) + strip(k, 0) + strip(k, 0.5) + strip(k, 1)) / 5)
        beside.push((strip(k, -5) + strip(k, 5)) / 2)
      }
      const steel = line.slice(start, start + 12).sort((m, n) => m - n)[6] ?? 0
      const mid = Math.max(grain * 1.5 + 8, Math.min(75, steel * 0.4))
      const level = (list: number[]) => list.map((q) => Math.max(-1, Math.min(1, (q - mid) / (mid * 0.6))))
      const sure = level(line)
      const wide = level(beside)
      const mean = (list: number[], from: number, to: number) => {
        let sum = 0
        for (let k = from; k < to; k++) sum += list[k]!
        return sum / (to - from)
      }
      // Steel after, nothing before, nothing beside. A small pull keeps it near the first answer.
      const steps = line.map((_, k) => k < 8 || k > start + into ? -Infinity
        : mean(sure, k, k + 12) - mean(sure, k - 8, k) - 0.4 * mean(wide, k, k + 10) - 0.0002 * ((k - start) * mm) ** 2 - 0.004 * Math.abs(turn))
      const most = Math.max(...steps)
      if (most <= best.s) continue
      // The barrel starts with a step too, so of the clear steps the one furthest out is the point.
      let top = steps.findIndex((q) => q > most * 0.85)
      while (steps[top + 1]! > steps[top]!) top++
      // The blur of the picture makes the point look about a pixel longer than it is.
      const slide = top - start + 1
      best = { s: most, u: tu + dx * slide, v: tv + dy * slide }
    }
    return toBoard(is, best.u, best.v)
  }

  // Any new pixel on the board may be the point. Try them all roughly, then polish the best.
  const starts: { p: Guess; s: number }[] = []
  for (let v = 2; v < height - 2; v += 4) for (let u = 2; u < width - 2; u += 4) {
    if (Math.max(at(u, v), at(u + 2, v), at(u, v + 2), at(u + 2, v + 2)) < 0.3) continue
    const [x, y] = toBoard(is, u + 1, v + 1)
    if (Math.hypot(x, y) > R.rim) continue
    for (const a of [-0.16, 0, 0.16]) for (const b of [-0.4, -0.2, 0, 0.12]) {
      const s = score(x, y, a, b, 6)
      if (s > 0) starts.push({ p: [x, y, a, b, 0], s })
    }
  }
  const apart = (list: typeof starts, most: number) => {
    const kept: typeof starts = []
    for (const c of list.sort((m, n) => n.s - m.s)) {
      if (kept.length >= most) break
      if (kept.every((k) => Math.hypot(k.p[0] - c.p[0], k.p[1] - c.p[1]) > 4 || Math.abs(k.p[2] - c.p[2]) + Math.abs(k.p[3] - c.p[3]) > 0.15)) kept.push(c)
    }
    return kept
  }
  const promising = apart(starts, 150).flatMap(({ p }) => [0, 0.39, 0.79, 1.18].map((spin) => {
    const g: Guess = [p[0], p[1], p[2], p[3], spin]
    return { p: g, s: judge(g, 4) }
  }))
  let best: { p: Guess; s: number } | null = null
  for (const k of apart(promising, 10)) {
    let p = k.p
    let s = judge(p, 2)
    let size = [2.4, 2.4, 0.08, 0.08, 0.2]
    while (size[0]! > 0.12) {
      let better = false
      for (let i = 0; i < 5; i++) for (const sign of [-1, 1]) {
        const q: Guess = [...p]
        q[i]! += sign * size[i]!
        if (Math.abs(q[2]) > 0.35 || q[3] < -0.6 || q[3] > 0.25) continue
        const t = judge(q, 2)
        if (t > s) {
          p = q
          s = t
          better = true
        }
      }
      if (!better) size = size.map((x) => x / 2)
    }
    if (!best || s > best.s) best = { p, s }
  }
  // Grain and wires always leave a few specks. A dart changes a good patch of the picture, and looks like one.
  if (!best || best.s < 2.2 || outline(best.p).area < 150) return null
  const [x, y] = sharpen(best.p)
  return { dart: dartAt(x, y), x, y, margin: toWire(x, y), fit: Math.min(1, best.s / 3.8), calibration: is }
}

const sub = (a: [number, number], b: [number, number]): [number, number] => [a[0] - b[0], a[1] - b[1]]
