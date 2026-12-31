import { dartAt } from '../src/game/board.ts'
import type { Dart } from '../src/game/dart.ts'
import type { Picture } from '../src/vision/picture.ts'
import { makeGarage, project, random, takePicture, type Garage } from './scene.ts'

/*
 * A pretend evening in front of a fixed phone: three darts go in, an arm takes them out, someone walks
 * past. The board is drawn once for each change and the rest is laid on top, so it runs as a video.
 */

export interface Scene {
  picture: Picture
  /** Milliseconds this moment lasts. */
  lasts: number
  /** What a perfect watcher would have said by the end of it. */
  truth: { kind: 'dart'; dart: Dart; x: number; y: number } | { kind: 'cleared' } | null
  /** What is in front of the board: from 0 to 1 through the moment. */
  over?: (frame: Uint8ClampedArray, g: Garage, k: number) => void
}

/** What can go wrong in a real garage. `lento` is a phone that takes two seconds to read, so it misses frames. */
export const TROUBLES = ['normal', 'treme', 'empurrado', 'escuro', 'luz', 'pisca', 'rapido', 'cai', 'lento'] as const
export type Trouble = (typeof TROUBLES)[number]

type Point = [number, number]

/** A soft-edged limb between two points, wider at the start. */
export function limb(data: Uint8ClampedArray, w: number, h: number, from: Point, to: Point, a: number, b: number, colour: [number, number, number], solid = 1) {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const n = dx * dx + dy * dy || 1
  const pad = Math.max(a, b) + 3
  const y1 = Math.min(h - 1, Math.ceil(Math.max(from[1], to[1]) + pad))
  const x1 = Math.min(w - 1, Math.ceil(Math.max(from[0], to[0]) + pad))
  for (let y = Math.max(0, Math.floor(Math.min(from[1], to[1]) - pad)); y <= y1; y++) for (let x = Math.max(0, Math.floor(Math.min(from[0], to[0]) - pad)); x <= x1; x++) {
    const t = Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / n))
    const d = Math.hypot(x - from[0] - t * dx, y - from[1] - t * dy)
    const r = a + (b - a) * t
    const k = solid * Math.max(0, Math.min(1, r - d + 0.5))
    if (k === 0) continue
    const shade = 1 - 0.45 * (d / r) ** 2
    const o = (y * w + x) * 4
    for (let c = 0; c < 3; c++) data[o + c] = data[o + c]! * (1 - k) + colour[c]! * shade * k
  }
}

/** Rounds of three darts in the same garage. `draw` lets the caller keep the slow pictures. */
export function* evening(seed: number, rounds: number, draw: (g: Garage, name: string) => Picture = (g) => takePicture(g, g.darts.length), trouble: Trouble = 'normal'): Generator<Scene> {
  const g = makeGarage(seed, rounds * 3)
  const rnd = random(seed * 17 + 1)
  const skin = rnd.pick([[224, 172, 140], [198, 134, 98], [120, 78, 54], [240, 200, 175]] as [number, number, number][])
  const sleeve = rnd.pick([[40, 44, 60], [180, 40, 40], [210, 210, 205], [30, 90, 70]] as [number, number, number][])
  const { width: w, height: h } = g
  // Every picture gets its own seed: other grain, and the phone moved by a hair.
  let shot = 0
  const board = (darts: Garage['darts']) => draw({ ...g, darts, seed: seed * 100 + shot }, `${seed}-${shot++}`)

  const walk: Scene['over'] = (data, _, k) => limb(data, w, h, [w * (1.5 * k - 0.25), h * 0.3], [w * (1.5 * k - 0.25), h * 1.3], w * 0.09, w * 0.16, sleeve)
  let now = board([])
  // A slow phone needs longer to find the board, and nobody throws before it does.
  yield { picture: now, lasts: trouble === 'lento' ? 8000 : 2500, truth: null }
  for (let round = 0; round < rounds; round++) {
    const own = g.darts.slice(round * 3, round * 3 + 3)
    for (let i = 0; i < 3; i++) {
      const dart = own[i]!
      const before = now
      const next = board(own.slice(0, i + 1))
      const hit = project(g, dart.tip)
      // The hand lets go in front of the camera, and the dart is a blur for a couple of frames.
      const start: Point = [w * (0.5 + 0.3 * rnd.normal()), h * 1.1]
      const flight = (): Scene => ({
        picture: before, lasts: 260, truth: null,
        over: (data, _, k) => {
          const at = (q: number): Point => [start[0] + (hit[0] - start[0]) * q, start[1] + (hit[1] - start[1]) * q - Math.sin(q * Math.PI) * 60]
          limb(data, w, h, at(Math.max(0, k - 0.2)), at(k), 9, 4, dart.flight, 0.6)
        },
      })
      // This one hits a wire and falls to the floor: nothing to score.
      if (trouble === 'cai' && i !== 1) {
        yield flight()
        yield { picture: before, lasts: 1700, truth: null }
      }
      yield flight()
      now = next
      const [x, y] = dart.tip
      yield { picture: now, lasts: trouble === 'rapido' ? 850 : trouble === 'lento' ? 3600 : rnd.between(1500, 2600), truth: { kind: 'dart', dart: dartAt(x, y), x, y } }
    }
    if (rnd.next() < 0.5) yield { picture: now, lasts: 1500, truth: null, over: walk }
    // Someone comes and pulls them out one by one, resting a hand on each.
    const side = rnd.next() < 0.5 ? -0.15 : 1.15
    const left = [...own]
    while (left.length) {
      const dart = left.pop()!
      const [u, v] = project(g, [dart.tip[0] + dart.axis[0] * 45, dart.tip[1] + dart.axis[1] * 45, 45])
      const shoulder: Point = [w * side, h * 1.05]
      const reach = (k: number): Point => [shoulder[0] + (u - shoulder[0]) * k, shoulder[1] + (v - shoulder[1]) * k]
      const arm = (k: number): Scene['over'] => (data) => {
        const hand = reach(k)
        const wrist = reach(k * 0.72)
        limb(data, w, h, shoulder, wrist, 62, 40, sleeve)
        limb(data, w, h, wrist, hand, 30, 24, skin)
      }
      yield { picture: now, lasts: 450, truth: null, over: (data, garage, k) => arm(k)?.(data, garage, k) }
      yield { picture: now, lasts: rnd.between(200, 1100), truth: null, over: arm(1) }
      now = board(left)
      yield { picture: now, lasts: 450, truth: null, over: (data, garage, k) => arm(1 - k)?.(data, garage, k) }
      // Sometimes there is a wait before the next one.
      if (left.length && rnd.next() < 0.4) yield { picture: now, lasts: 900, truth: null }
    }
    yield { picture: now, lasts: trouble === 'lento' ? 5000 : 1900, truth: { kind: 'cleared' } }
  }
}

/** One frame of a scene, `k` from 0 to 1 through it, with its own grain and a flicker of the light. */
export function frameOf(s: Scene, g: Garage | null, k: number, rnd: ReturnType<typeof random>): Picture {
  const { width, height } = s.picture
  const data = new Uint8ClampedArray(s.picture.data)
  if (s.over) s.over(data, g as Garage, k)
  const light = 1 + rnd.normal() * 0.006
  const grain = Float32Array.from({ length: 4096 }, () => rnd.normal() * 2)
  let at = 0
  for (let i = 0; i < data.length; i += 4) {
    if ((i & 8191) === 0) at = Math.floor(rnd.next() * 4096)
    for (let c = 0; c < 3; c++) data[i + c] = data[i + c]! * light + grain[at++ & 4095]!
  }
  return { width, height, data }
}

/** The same frame, `time` milliseconds into an evening where something is wrong. */
export function spoil(p: Picture, trouble: Trouble, time: number, rnd: ReturnType<typeof random>): Picture {
  const { width: w, height: h, data } = p
  if (trouble === 'treme' || trouble === 'empurrado') {
    // A tripod that shivers by a pixel, or a phone that someone knocks by a finger's width after 12 seconds.
    const knocked = time > 12000 ? 1 : 0
    const dx = trouble === 'treme' ? 1.1 * Math.sin(time / 37) + rnd.normal() * 0.35 : knocked * 11.4
    const dy = trouble === 'treme' ? 0.8 * Math.sin(time / 53) + rnd.normal() * 0.35 : knocked * -7.3
    const out = new Uint8ClampedArray(data.length)
    const fx = dx - Math.floor(dx)
    const fy = dy - Math.floor(dy)
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, Math.min(h - 1, y + Math.floor(dy))) * w
      const y1 = Math.max(0, Math.min(h - 1, y + Math.floor(dy) + 1)) * w
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, Math.min(w - 1, x + Math.floor(dx)))
        const x1 = Math.max(0, Math.min(w - 1, x + Math.floor(dx) + 1))
        const o = (y * w + x) * 4
        for (let c = 0; c < 4; c++) {
          const top = data[(y0 + x0) * 4 + c]! * (1 - fx) + data[(y0 + x1) * 4 + c]! * fx
          const low = data[(y1 + x0) * 4 + c]! * (1 - fx) + data[(y1 + x1) * 4 + c]! * fx
          out[o + c] = top * (1 - fy) + low * fy
        }
      }
    }
    return { width: w, height: h, data: out }
  }
  if (trouble === 'escuro' || trouble === 'luz' || trouble === 'pisca') {
    const grain = Float32Array.from({ length: 4096 }, () => rnd.normal() * (trouble === 'escuro' ? 5 : 0))
    // Clouds over a window, warmer as it gets darker. Or a cheap lamp, that draws bands across the picture.
    const cloud = trouble === 'luz' ? 0.85 + 0.2 * Math.sin(time / 4000) : 1
    const tint = trouble === 'luz' ? [1, 0.98, 0.94 + 0.06 * Math.sin(time / 4000)] : [1, 1, 1]
    let at = 0
    for (let y = 0; y < h; y++) {
      const k = trouble === 'escuro' ? 0.38 : trouble === 'pisca' ? 1 + 0.05 * Math.sin(y / 60 + time / 70) : cloud
      at = Math.floor(rnd.next() * 4096)
      for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
        const o = (y * w + x) * 4 + c
        data[o] = data[o]! * k * tint[c]! + grain[at++ & 4095]!
      }
    }
  }
  return p
}
