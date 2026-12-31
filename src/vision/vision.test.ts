import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { makeGarage, project, shake, takePicture } from '../../sim/scene.ts'
import { dartAt, toWire } from '../game/board.ts'
import { label } from '../game/dart.ts'
import { calibrate, toBoard } from './calibrate.ts'
import { findDart } from './detect.ts'
import { readModel, see, type ModelInfo } from './model.ts'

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
