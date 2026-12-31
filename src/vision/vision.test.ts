import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { makeGarage, project, shake, takePicture } from '../../sim/scene.ts'
import { dartAt, toWire } from '../game/board.ts'
import { label } from '../game/dart.ts'
import { calibrate, toBoard, toPicture } from './calibrate.ts'
import { findDart } from './detect.ts'
import { readModel, run, see, type ModelInfo } from './model.ts'

describe('from a point of the board to a score', () => {
  const at = (r: number, degrees: number) => label(dartAt(r * Math.sin((degrees * Math.PI) / 180), -r * Math.cos((degrees * Math.PI) / 180)))

  it('knows every ring', () => {
    expect([0, 6, 7, 15, 17, 98, 100, 106, 108, 161, 163, 169, 171].map((r) => at(r, 0)))
      .toEqual(['Bull', 'Bull', '25', '25', '20', '20', 'T20', 'T20', '20', '20', 'D20', 'D20', 'Fora'])
  })

  it('goes round the board clockwise, and changes number on the wire', () => {
    expect([0, 18, 90, 180, 270, 342].map((d) => at(130, d))).toEqual(['20', '1', '6', '3', '11', '5'])
    expect([8.9, 9.1, -8.9, -9.1].map((d) => at(130, d))).toEqual(['20', '1', '20', '5'])
  })

  it('says how close the wire is', () => {
    expect(toWire(0, -103)).toBeCloseTo(4)
    expect(toWire(0, -169)).toBeCloseTo(1)
    expect(toWire(0, -172)).toBeCloseTo(2)
  })
})

describe('reading a simulated picture', () => {
  const g = makeGarage(1000)
  const empty = takePicture(g, 0)
  const c = calibrate(empty)

  it('straightens the board to less than half a millimetre', () => {
    expect(c).not.toBeNull()
    const [sx, sy] = shake(g, 0)
    for (let i = 0; i < 24; i++) {
      const x = 160 * Math.sin((i * Math.PI) / 12)
      const y = 160 * Math.cos((i * Math.PI) / 12)
      const [u, v] = project(g, [x, y, 0])
      const [bx, by] = toBoard(c!, u - sx - 0.5, v - sy - 0.5)
      expect(Math.hypot(bx - x, by - y)).toBeLessThan(0.5)
    }
  }, 60_000)

  it('is not fooled by a red surround, nor by green that looks teal', () => {
    const data = new Uint8ClampedArray(empty.data)
    for (let i = 0; i < data.length; i += 4) {
      const p = i / 4
      const [x, y] = toBoard(c!, p % empty.width, Math.floor(p / empty.width))
      if (Math.hypot(x, y) > 228) data.set([190, 20, 60], i)
      else if (data[i + 1]! > 30 && data[i + 1]! > data[i]! * 1.35) data[i + 2] = data[i + 1]! * 0.92
    }
    const found = calibrate({ ...empty, data })
    expect(found).not.toBeNull()
    for (const [u, v] of [[0, -170], [170, 0], [0, 170], [-170, 0]].map(([x, y]) => toPicture(c!, x!, y!))) {
      const [x, y] = toBoard(found!, u, v)
      expect(Math.abs(Math.hypot(x, y) - 170)).toBeLessThan(0.7)
    }
  }, 60_000)

  it('finds the first dart', () => {
    const [x, y] = g.darts[0]!.tip
    const f = findDart(empty, takePicture(g, 1), c!)
    expect(f).not.toBeNull()
    expect(Math.hypot(f!.x - x, f!.y - y)).toBeLessThan(3)
    expect(f!.dart).toEqual(dartAt(x, y))
  }, 60_000)

  it('sees no dart when nobody threw', () => {
    expect(findDart(empty, takePicture({ ...g, darts: [] }, 1), c!)).toBeNull()
  }, 60_000)

  it('the trained model finds the dart, and stays quiet when nobody threw', () => {
    const info = JSON.parse(readFileSync('public/modelo/modelo.json', 'utf8')) as ModelInfo
    const model = readModel(info, new Uint8Array(readFileSync('public/modelo/modelo.bin')).buffer)
    const [x, y] = g.darts[0]!.tip
    const s = see(model, empty, takePicture(g, 1), c!)
    expect(s.there).toBe(true)
    expect(Math.hypot(s.x - x, s.y - y)).toBeLessThan(2)
    expect(s.dart).toEqual(dartAt(x, y))
    expect(see(model, empty, takePicture({ ...g, darts: [] }, 1), c!).there).toBe(false)
  }, 60_000)

  it('sees no board on a bare wall', () => {
    expect(calibrate({ width: 640, height: 480, data: new Uint8ClampedArray(640 * 480 * 4).fill(128) })).toBeNull()
  })
})

describe('the fast way through the model', () => {
  it('gives the same answer as the plain one, for both networks', () => {
    const m = readModel(JSON.parse(readFileSync('public/modelo/modelo.json', 'utf8')) as ModelInfo, new Uint8Array(readFileSync('public/modelo/modelo.bin')).buffer)
    for (const net of [m.where, m.exact]) {
      const start = net === m.where ? 0 : m.where.layers.reduce((n, l) => n + l.out * (l.in * l.size ** 2 + 1), 0)
      const size = net === m.where ? m.size / 2 : m.crop
      const input = Float32Array.from({ length: 6 * size * size }, (_, i) => Math.sin(i * 0.37) * 0.5)
      const [quick, plain] = [run(net, m.weights, start, input, size), run(net, m.weights, start, input, size, false)]
      expect(quick.data.length).toBe(plain.data.length)
      expect(quick.data.reduce((worst, v, i) => Math.max(worst, Math.abs(v - plain.data[i]!)), 0)).toBeLessThan(1e-3)
    }
  })
})
