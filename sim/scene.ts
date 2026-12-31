import { BOARD_ORDER, ringColour } from '../src/game/dart.ts'
import { R, toWire } from '../src/game/board.ts'
import type { Picture } from '../src/vision/picture.ts'

/*
 * A pretend garage. The board lies on the plane z = 0, in millimetres, with x to the right,
 * y down and z towards the player. Every picture is traced from it, so the answer is known.
 */

export type Vec = [number, number, number]
type Rgb = [number, number, number]

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec): Vec => {
  const n = Math.hypot(...a)
  return [a[0] / n, a[1] / n, a[2] / n]
}

/** Repeatable random numbers: the same seed always gives the same garage. */
export function random(seed: number) {
  let s = seed >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const between = (a: number, b: number) => a + (b - a) * next()
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next())
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T
  return { next, between, normal, pick }
}
type Random = ReturnType<typeof random>

export interface Camera { at: Vec; forward: Vec; right: Vec; down: Vec; focal: number; distortion: number }
export interface Thrown { tip: Vec; axis: Vec; side: Vec; barrel: Rgb; shaft: Rgb; flight: Rgb; long: number; half: number }
export interface Garage {
  camera: Camera
  width: number
  height: number
  light: Vec
  ambient: number
  warmth: number
  blur: number
  noise: number
  wall: Rgb
  darts: Thrown[]
  seed: number
  /** How the picture was taken, to see later what makes it fail. */
  angle: number
}

export function aim(at: Vec, target: Vec, focal: number, roll: number, distortion: number): Camera {
  const forward = unit(add(target, at, -1))
  const level = unit([-forward[2], 0, forward[0]])
  const upright = unit(add([0, 1, 0], forward, -forward[1]))
  const c = Math.cos(roll)
  const s = Math.sin(roll)
  return { at, forward, focal, distortion, right: add([level[0] * c, level[1] * c, level[2] * c], upright, s), down: add([upright[0] * c, upright[1] * c, upright[2] * c], level, -s) }
}

const LOOKS: [Rgb, Rgb, Rgb][] = [
  [[150, 150, 155], [25, 25, 28], [200, 30, 40]],
  [[150, 150, 155], [30, 30, 32], [30, 80, 190]],
  [[70, 70, 75], [200, 200, 205], [240, 240, 240]],
  [[190, 160, 90], [25, 25, 28], [20, 20, 24]],
  [[120, 120, 125], [180, 30, 30], [240, 200, 40]],
]

function throwOne(rnd: Random, look: [Rgb, Rgb, Rgb], others: Thrown[]): Thrown {
  for (;;) {
    // Half go for the favourites, as real players do. The others land anywhere on the board.
    const [ax, ay] = rnd.next() < 0.5 ? rnd.pick([[0, -103], [0, 0], [-32, 98], [0, -166], [-157, 51]] as const) : [NaN, NaN]
    const far = 168 * Math.sqrt(rnd.next())
    const turn = rnd.between(0, 2 * Math.PI)
    const x = Number.isNaN(ax) ? far * Math.cos(turn) : ax + rnd.normal() * 14
    const y = Number.isNaN(ay) ? far * Math.sin(turn) : ay + rnd.normal() * 14
    // A point cannot stand on a wire, nor inside another dart.
    if (Math.hypot(x, y) > 176 || toWire(x, y) < 1 || others.some((o) => Math.hypot(o.tip[0] - x, o.tip[1] - y) < 4)) continue
    const lift = (rnd.between(0, 20) * Math.PI) / 180
    const sway = (rnd.normal() * 5 * Math.PI) / 180
    const axis = unit([Math.tan(sway), -Math.tan(lift), 1])
    const spin = rnd.between(0, Math.PI / 2)
    const e = unit(cross(axis, [0, 1, 0]))
    const f = cross(axis, e)
    const side = add([e[0] * Math.cos(spin), e[1] * Math.cos(spin), e[2] * Math.cos(spin)], f, Math.sin(spin))
    return { tip: [x, y, 0], axis, side, barrel: look[0], shaft: look[1], flight: look[2], long: 1, half: 19 }
  }
}

/** `angle` limits how far to the side the phone may be, in degrees. */
export function makeGarage(seed: number, darts = 3, angle = 40): Garage {
  const rnd = random(seed)
  const width = 1280
  const height = 960
  const sideways = rnd.between(-angle, angle)
  const above = rnd.between(-10, 25)
  const focal = width * rnd.between(0.68, 0.85)
  const distance = (focal * 2 * R.rim) / (height * rnd.between(0.72, 0.95))
  const a = (sideways * Math.PI) / 180
  const b = (above * Math.PI) / 180
  const at: Vec = [Math.sin(a) * Math.cos(b) * distance, -Math.sin(b) * distance, Math.cos(a) * Math.cos(b) * distance]
  const camera = aim(at, [rnd.between(-20, 20), rnd.between(-15, 15), 0], focal, rnd.normal() * 0.035, rnd.between(-0.02, 0.02))
  const look = rnd.pick(LOOKS)
  const list: Thrown[] = []
  for (let i = 0; i < darts; i++) list.push(throwOne(rnd, look, list))
  // Every garage has its own set of darts: longer or shorter, with wider or narrower flights.
  const own = random(seed * 13 + 7)
  const long = own.between(0.9, 1.08)
  const half = own.between(14, 20)
  for (const d of list) Object.assign(d, { long, half })
  const g = rnd.between(60, 200)
  return {
    camera, width, height, darts: list, seed,
    light: [rnd.between(-900, 900), rnd.between(-1500, -700), rnd.between(500, 1700)],
    ambient: rnd.between(0.25, 0.6), warmth: rnd.between(-0.1, 0.18),
    blur: rnd.between(0.4, 1.1), noise: rnd.between(1.5, 5), wall: [g * rnd.between(0.9, 1.1), g, g * rnd.between(0.85, 1.1)],
    angle: Math.round((Math.acos(Math.cos(a) * Math.cos(b)) * 180) / Math.PI),
  }
}

/* ---- The board ---- */

const hash = (x: number, y: number) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const BLACK: Rgb = [26, 26, 28]
const CREAM: Rgb = [214, 194, 150]
const RED: Rgb = [186, 34, 28]
const GREEN: Rgb = [18, 112, 62]
const STEEL: Rgb = [176, 178, 182]
/** Seven strokes, enough for the numbers round the board to look like numbers. */
const STROKES: [number, number, number, number][] = [[-5, -9, 5, -9], [5, -9, 5, 0], [5, 0, 5, 9], [-5, 9, 5, 9], [-5, 0, -5, 9], [-5, -9, -5, 0], [-5, 0, 5, 0]]
const DIGITS = ['012345', '12', '01346', '01236', '1256', '02356', '023456', '012', '0123456', '012356']

function onNumber(x: number, y: number, n: number, turn: number): boolean {
  const px = x * Math.cos(turn) + y * Math.sin(turn)
  const py = -x * Math.sin(turn) + y * Math.cos(turn) + 193
  const text = String(n)
  for (let i = 0; i < text.length; i++) {
    const cx = px - (i - (text.length - 1) / 2) * 15
    if (Math.abs(cx) > 7 || Math.abs(py) > 11) continue
    for (const k of DIGITS[Number(text[i])] ?? '') {
      const [x0, y0, x1, y1] = STROKES[Number(k)] as [number, number, number, number]
      const t = Math.max(0, Math.min(1, ((cx - x0) * (x1 - x0) + (py - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2)))
      if (Math.hypot(cx - x0 - t * (x1 - x0), py - y0 - t * (y1 - y0)) < 1.2) return true
    }
  }
  return false
}

function boardColour(x: number, y: number, wall: Rgb): Rgb {
  const r = Math.hypot(x, y)
  if (r > R.rim) return wall
  const angle = Math.atan2(x, -y)
  const i = Math.floor(((angle * 180) / Math.PI + 369) / 18) % 20
  const n = BOARD_ORDER[i] as number
  if (r < 175 && toWire(x, y) < 0.7) return STEEL
  if (r > R.doubleOut) return onNumber(x, y, n, (i * Math.PI) / 10) ? STEEL : BLACK
  const base = r < R.bull ? RED : r < R.outer ? GREEN
    : (r > R.trebleIn && r < R.trebleOut) || r > R.doubleIn ? (ringColour(n) === 'red' ? RED : GREEN)
    : i % 2 ? CREAM : BLACK
  const grain = 0.9 + 0.2 * hash(Math.floor(x * 1.3), Math.floor(y * 1.3))
  return [base[0] * grain, base[1] * grain, base[2] * grain]
}

/* ---- The darts ---- */

/** From the point outwards: start, end, radius. */
const PARTS: [number, number, number, 'point' | 'barrel' | 'shaft'][] = [[0, 30, 1.15, 'point'], [30, 80, 3.4, 'barrel'], [80, 122, 2.4, 'shaft']]
const FLIGHT = { from: 112, to: 152 }
const LENGTH = 152

/** Distance along the ray to a dart, and what was hit. */
function hitDart(o: Vec, d: Vec, dart: Thrown): { t: number; colour: Rgb; normal: Vec } | null {
  const w = add(o, dart.tip, -1)
  const da = dot(d, dart.axis)
  const wa = dot(w, dart.axis)
  const wd = dot(w, d)
  const ww = dot(w, w)
  const a = 1 - da * da
  const b = wd - wa * da
  // Closest the ray gets to the endless axis. Beyond the flights there is nothing to hit.
  if (a > 1e-9 && ww - wa * wa - (b * b) / a > dart.half ** 2) return null
  let best: { t: number; colour: Rgb; normal: Vec } | null = null
  for (const [from, to, radius, name] of PARTS) {
    const disc = b * b - a * (ww - wa * wa - radius * radius)
    if (disc < 0 || a < 1e-9) continue
    const t = (-b - Math.sqrt(disc)) / a
    const s = wa + t * da
    if (t <= 1e-3 || s < from * dart.long || s > to * dart.long || (best && t > best.t)) continue
    const p = add(w, d, t)
    const knurl = name === 'barrel' && Math.floor(s / 2.5) % 2 ? 0.72 : 1
    const c = name === 'point' ? ([165, 165, 170] as Rgb) : name === 'barrel' ? dart.barrel : dart.shaft
    best = { t, colour: [c[0] * knurl, c[1] * knurl, c[2] * knurl], normal: unit(add(p, dart.axis, -s)) }
  }
  const other = cross(dart.axis, dart.side)
  for (const [normal, along] of [[other, dart.side], [dart.side, other]] as const) {
    const dn = dot(d, normal)
    if (Math.abs(dn) < 1e-6) continue
    const t = -dot(w, normal) / dn
    if (t <= 1e-3 || (best && t > best.t)) continue
    const p = add(w, d, t)
    const s = dot(p, dart.axis)
    const h = Math.abs(dot(p, along))
    if (s < FLIGHT.from * dart.long || s > FLIGHT.to * dart.long || h > Math.min(dart.half, 3 + (s - FLIGHT.from * dart.long) * 1.6)) continue
    best = { t, colour: dart.flight, normal }
  }
  return best
}

/* ---- The picture ---- */

export function project(g: Garage, p: Vec): [number, number] {
  const c = g.camera
  const v = add(p, c.at, -1)
  const z = dot(v, c.forward)
  const x = dot(v, c.right) / z
  const y = dot(v, c.down) / z
  // The ray of a pixel bends by (1 + k r2), so going back takes a few steps.
  let k = 1
  for (let i = 0; i < 6; i++) k = 1 / (1 + c.distortion * (x * x + y * y) * k * k)
  return [x * k * c.focal + g.width / 2, y * k * c.focal + g.height / 2]
}

/** How far the phone moved, in pixels, when it took picture `count`. */
export function shake(g: Garage, count: number): [number, number] {
  const rnd = random(g.seed * 77 + count + 5)
  return [rnd.normal() * 0.6, rnd.normal() * 0.6]
}

/** The picture after `count` darts. Each shot shakes a little and changes the exposure, as a phone does. */
export function takePicture(g: Garage, count: number): Picture {
  const { width, height, camera: c } = g
  const [shakeX, shakeY] = shake(g, count)
  return trace(g, count, width, height, (p) => project(g, p), (u, v) => {
    const x = (u + shakeX - width / 2) / c.focal
    const y = (v + shakeY - height / 2) / c.focal
    const bend = 1 + c.distortion * (x * x + y * y)
    return add(add(c.forward, c.right, x * bend), c.down, y * bend)
  }, g.blur, g.noise)
}

/**
 * The same scene, already straightened: what the model gets to see. It skips the photograph, so it is
 * quick enough to make thousands. `slip` moves the board a little, as an imperfect calibration would.
 */
export function takeFlat(g: Garage, count: number, size: number, mm: number, slip: (x: number, y: number) => [number, number], blur: number, noise: number): Picture {
  const c = g.camera
  const half = (size * mm) / 2
  return trace(g, count, size, size, (p) => {
    const k = c.at[2] / (c.at[2] - p[2])
    return [(c.at[0] + (p[0] - c.at[0]) * k + half) / mm, (c.at[1] + (p[1] - c.at[1]) * k + half) / mm]
  }, (u, v) => {
    const [x, y] = slip(u * mm - half, v * mm - half)
    return [x - c.at[0], y - c.at[1], -c.at[2]]
  }, blur, noise)
}

function trace(g: Garage, count: number, width: number, height: number, place: (p: Vec) => [number, number], ray: (u: number, v: number) => Vec, blur: number, noise: number): Picture {
  const c = g.camera
  const rnd = random(g.seed * 31 + count + 1)
  const gain = 1.25 * (1 + rnd.normal() * 0.03)
  const darts = g.darts.slice(0, count)
  // Only trace darts near where they are seen, and shadows near where they fall.
  const seen = darts.map((d) => {
    const ends = [0, 0.5, 1].map((k) => place(add(d.tip, d.axis, LENGTH * d.long * k)))
    const pad = 60
    return [Math.min(...ends.map((e) => e[0])) - pad, Math.min(...ends.map((e) => e[1])) - pad, Math.max(...ends.map((e) => e[0])) + pad, Math.max(...ends.map((e) => e[1])) + pad] as const
  })
  const shadows = darts.map((d) => {
    const end = add(d.tip, d.axis, LENGTH * d.long)
    const k = end[2] / (g.light[2] - end[2])
    const x = end[0] - (g.light[0] - end[0]) * k
    const y = end[1] - (g.light[1] - end[1]) * k
    const pad = 70
    return [Math.min(x, d.tip[0]) - pad, Math.min(y, d.tip[1]) - pad, Math.max(x, d.tip[0]) + pad, Math.max(y, d.tip[1]) + pad] as const
  })
  const raw = new Float32Array(width * height * 3)
  const samples = [[0.25, 0.25], [0.75, 0.4], [0.4, 0.75], [0.85, 0.85]] as const
  for (let v = 0; v < height; v++) {
    for (let u = 0; u < width; u++) {
      const near = !darts.length ? darts : darts.filter((_, i) => {
        const [x0, y0, x1, y1] = seen[i] as readonly [number, number, number, number]
        return u > x0 && u < x1 && v > y0 && v < y1
      })
      let red = 0
      let green = 0
      let blue = 0
      for (let k = 0; k < 4; k++) {
        const [su, sv] = samples[k] as readonly [number, number]
        const d = unit(ray(u + su, v + sv))
        let hit: ReturnType<typeof hitDart> = null
        for (const dart of near) {
          const h = hitDart(c.at, d, dart)
          if (h && (!hit || h.t < hit.t)) hit = h
        }
        // A lamp has some size, so each sample is lit from a slightly different spot.
        const lamp = add(g.light, [((k % 2) - 0.5) * 60, (k > 1 ? 0.5 : -0.5) * 60, 0])
        let colour: Rgb
        let lit: number
        const t = -c.at[2] / d[2]
        if (hit && hit.t < t) {
          const p = add(c.at, d, hit.t)
          const l = unit(add(lamp, p, -1))
          const facing = Math.abs(dot(l, hit.normal))
          colour = hit.colour
          lit = g.ambient + (1 - g.ambient) * facing + 0.5 * facing ** 24
        } else {
          const p = add(c.at, d, t)
          const l = unit(add(lamp, p, -1))
          colour = boardColour(p[0], p[1], g.wall)
          const shade = darts.some((dart, i) => {
            const [x0, y0, x1, y1] = shadows[i] as readonly [number, number, number, number]
            return p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1 && hitDart(p, l, dart) !== null
          }) ? 0 : 1
          lit = g.ambient + (1 - g.ambient) * shade * (0.35 + 0.65 * l[2])
        }
        red += colour[0] * lit
        green += colour[1] * lit
        blue += colour[2] * lit
      }
      const o = (v * width + u) * 3
      raw[o] = (red / 4) * gain * (1 + g.warmth)
      raw[o + 1] = (green / 4) * gain
      raw[o + 2] = (blue / 4) * gain * (1 - g.warmth)
    }
  }
  return develop(raw, width, height, blur, noise, rnd)
}

/** Softens the focus and adds the grain of the sensor. */
function develop(raw: Float32Array, width: number, height: number, blur: number, noise: number, rnd: Random): Picture {
  const weights = [-3, -2, -1, 0, 1, 2, 3].map((x) => Math.exp((-x * x) / (2 * blur * blur)))
  const total = weights.reduce((a, b) => a + b, 0)
  const pass = (from: Float32Array, dx: number, dy: number) => {
    const to = new Float32Array(from.length)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let ch = 0; ch < 3; ch++) {
      let sum = 0
      for (let k = -3; k <= 3; k++) {
        const px = Math.max(0, Math.min(width - 1, x + k * dx))
        const py = Math.max(0, Math.min(height - 1, y + k * dy))
        sum += (from[(py * width + px) * 3 + ch] as number) * (weights[k + 3] as number)
      }
      to[(y * width + x) * 3 + ch] = sum / total
    }
    return to
  }
  const soft = pass(pass(raw, 1, 0), 0, 1)
  const data = new Uint8ClampedArray(width * height * 4)
  // A long table of noise read from random places is far quicker than drawing each number.
  const grain = Float32Array.from({ length: 65536 }, () => rnd.normal() * noise)
  let g = 0
  for (let i = 0; i < width * height; i++) {
    if (i % 997 === 0) g = Math.floor(rnd.next() * 65536)
    for (let ch = 0; ch < 3; ch++) data[i * 4 + ch] = (soft[i * 3 + ch] as number) + (grain[g++ & 65535] as number)
    data[i * 4 + 3] = 255
  }
  return { width, height, data }
}
