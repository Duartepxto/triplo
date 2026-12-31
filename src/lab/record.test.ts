import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { png, readPng } from '../../sim/png.ts'
import { MISS, type Dart } from '../game/dart.ts'
import { score, type Tried } from './record.ts'

const dart = (said: Dart | null, truth: Dart | null): Tried => ({ said: said && { ...said, x: 0, y: 0, doubt: false }, truth, photo: null, took: 0 })
const t20: Dart = { n: 20, mult: 3 }

describe('the garage test', () => {
  it('counts right, wrong, missed and invented darts apart', () => {
    const darts = [dart(t20, t20), dart({ n: 20, mult: 1 }, t20), dart(null, t20), dart(t20, null), dart(MISS, MISS)]
    expect(score([{ darts }])).toEqual({ real: 4, right: 2, missed: 1, invented: 1 })
  })

  it('opens the pictures it saved, whatever filter the browser chose for each row', () => {
    const p = { width: 5, height: 6, data: Uint8ClampedArray.from({ length: 120 }, (_, i) => (i % 4 === 3 ? 255 : (i * 73) % 256)) }
    expect(readPng(png(p))).toEqual(p)
    // The same picture, each row with another filter.
    const file = png(p)
    const rows: number[] = []
    const at = (x: number, y: number, c: number) => (x < 0 || y < 0 ? 0 : p.data[(y * 5 + x) * 4 + c]!)
    for (let y = 0; y < 6; y++) {
      rows.push(y % 5)
      for (let x = 0; x < 5; x++) for (let c = 0; c < 3; c++) {
        const [a, b, d] = [at(x - 1, y, c), at(x, y - 1, c), at(x - 1, y - 1, c)]
        const q = a + b - d
        const near = [a, b, d].reduce((m, v) => (Math.abs(q - v) < Math.abs(q - m) ? v : m), a)
        rows.push((at(x, y, c) - [0, a, b, (a + b) >> 1, near][y % 5]! + 256) % 256)
      }
    }
    const body = deflateSync(Buffer.from(rows))
    const head = Buffer.alloc(8)
    head.writeUInt32BE(body.length)
    head.write('IDAT', 4)
    expect(readPng(Buffer.concat([file.subarray(0, 33), head, body, Buffer.alloc(4)]))).toEqual(p)
  })
})
