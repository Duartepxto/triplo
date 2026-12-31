import { crc32, deflateSync, inflateSync } from 'node:zlib'
import type { Picture } from '../src/vision/picture.ts'

export function png({ width, height, data }: Picture): Buffer {
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0, o = 0; y < height; y++) {
    rows[o++] = 0
    for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) rows[o++] = data[(y * width + x) * 4 + c] as number
  }
  const chunk = (name: string, body: Buffer) => {
    const tagged = Buffer.concat([Buffer.from(name), body])
    const out = Buffer.alloc(body.length + 12)
    out.writeUInt32BE(body.length)
    tagged.copy(out, 4)
    out.writeUInt32BE(crc32(tagged), body.length + 8)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width)
  head.writeUInt32BE(height, 4)
  head.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

/** Opens the PNG files that browsers make: eight bits, with or without transparency, not interlaced. */
export function readPng(file: Buffer): Picture {
  const width = file.readUInt32BE(16)
  const height = file.readUInt32BE(20)
  const [bits, colour, , , woven] = file.subarray(24, 29)
  const n = colour === 6 ? 4 : 3
  if (bits !== 8 || (colour !== 6 && colour !== 2) || woven) throw new Error('Este PNG não é dos que o navegador faz')
  const parts: Buffer[] = []
  for (let o = 8; o < file.length;) {
    const size = file.readUInt32BE(o)
    if (file.toString('latin1', o + 4, o + 8) === 'IDAT') parts.push(file.subarray(o + 8, o + 8 + size))
    o += size + 12
  }
  const raw = inflateSync(Buffer.concat(parts))
  const wide = width * n
  const rows = new Uint8Array(wide * height)
  for (let y = 0; y < height; y++) {
    const kind = raw[y * (wide + 1)]!
    for (let i = 0; i < wide; i++) {
      const left = i >= n ? rows[y * wide + i - n]! : 0
      const up = y ? rows[(y - 1) * wide + i]! : 0
      const corner = y && i >= n ? rows[(y - 1) * wide + i - n]! : 0
      let guess = kind === 1 ? left : kind === 2 ? up : kind === 3 ? (left + up) >> 1 : 0
      if (kind === 4) {
        const p = left + up - corner
        const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)]
        guess = a <= b && a <= c ? left : b <= c ? up : corner
      }
      rows[y * wide + i] = raw[y * (wide + 1) + 1 + i]! + guess
    }
  }
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = rows[i * n + c]!
  return { width, height, data }
}
