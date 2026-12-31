import type { Picture } from './picture.ts'

/** What would make the camera see better. None of it stops the game. */
export type Advice = 'dark' | 'cut' | 'far' | 'front' | 'steep'

/** How bright the bright parts are, from 0 to 255, looking at a few thousand pixels. */
export function brightness({ data, width, height }: Picture): number {
  const seen: number[] = []
  const step = Math.max(1, Math.floor((width * height) / 3000)) * 4
  for (let o = 0; o + 2 < data.length; o += step) seen.push(data[o]! * 0.3 + data[o + 1]! * 0.59 + data[o + 2]! * 0.11)
  return seen.sort((a, b) => a - b)[Math.floor(seen.length * 0.9)] ?? 0
}

/** Below this even the cream beds are lost in the grain. */
export const DARK = 50

/** `outline` is the edge of the doubles in pixels, or null while there is no board. */
export function advise(p: Picture, outline: [number, number][] | null): Advice | null {
  if (brightness(p) < DARK) return 'dark'
  if (!outline?.length) return null
  const edge = Math.min(p.width, p.height) * 0.02
  if (outline.some(([x, y]) => x < edge || y < edge || x > p.width - edge || y > p.height - edge)) return 'cut'
  const n = outline.length
  const [mx, my] = outline.reduce(([a, b], [x, y]) => [a + x / n, b + y / n], [0, 0])
  let [xx, xy, yy] = [0, 0, 0]
  for (const [x, y] of outline) {
    xx += (x - mx) ** 2 / n
    xy += ((x - mx) * (y - my)) / n
    yy += (y - my) ** 2 / n
  }
  // The two half axes of the ellipse. Their ratio says how far to the side the camera is.
  const spread = Math.hypot((xx - yy) / 2, xy)
  const long = Math.sqrt(2 * ((xx + yy) / 2 + spread))
  const short = Math.sqrt(2 * Math.max(0, (xx + yy) / 2 - spread))
  if (long < 150) return 'far'
  const angle = (Math.acos(Math.min(1, short / long)) * 180) / Math.PI
  return angle < 12 ? 'front' : angle > 50 ? 'steep' : null
}
