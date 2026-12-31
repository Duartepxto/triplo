import { describe, expect, it } from 'vitest'
import { advise } from './advice.ts'

const picture = (light: number) => ({ width: 1280, height: 960, data: new Uint8ClampedArray(1280 * 960 * 4).fill(light) })
const seen = (radius: number, degrees: number, x = 640) =>
  Array.from({ length: 48 }, (_, i): [number, number] => [x + radius * Math.cos((degrees * Math.PI) / 180) * Math.sin((i * Math.PI) / 24), 480 + radius * Math.cos((i * Math.PI) / 24)])

describe('advice about the camera', () => {
  const room = picture(180)
  it('has nothing to say about a good place', () => expect(advise(room, seen(290, 25))).toBeNull())
  it('says what is wrong, the worst first', () => {
    expect(advise(picture(20), seen(290, 25))).toBe('dark')
    expect(advise(room, seen(290, 25, 200))).toBe('cut')
    expect(advise(room, seen(100, 25))).toBe('far')
    expect(advise(room, seen(290, 4))).toBe('front')
    expect(advise(room, seen(290, 62))).toBe('steep')
  })
  it('only speaks of light before the board is found', () => {
    expect(advise(room, null)).toBeNull()
    expect(advise(picture(20), null)).toBe('dark')
  })
})
