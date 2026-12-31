import { BOARD_ORDER, MISS, type Dart } from './dart.ts'

/** Real measurements of a board, in millimetres from the centre. */
export const R = { bull: 6.35, outer: 15.9, trebleIn: 99, trebleOut: 107, doubleIn: 162, doubleOut: 170, rim: 225.5 } as const

/** The bed at a point of the board. Millimetres from the centre, x to the right and y down. */
export function dartAt(x: number, y: number): Dart {
  const r = Math.hypot(x, y)
  if (r <= R.bull) return { n: 25, mult: 2 }
  if (r <= R.outer) return { n: 25, mult: 1 }
  if (r > R.doubleOut) return MISS
  const turn = (Math.atan2(x, -y) * 180) / Math.PI
  const n = BOARD_ORDER[Math.floor((turn + 369) / 18) % 20] ?? 0
  const mult = r >= R.doubleIn ? 2 : r >= R.trebleIn && r <= R.trebleOut ? 3 : 1
  return { n, mult }
}

/** Distance in millimetres from a point to the nearest wire: how close the call is. */
export function toWire(x: number, y: number): number {
  const r = Math.hypot(x, y)
  const rings = Math.min(
    Math.abs(r - R.bull), Math.abs(r - R.outer), Math.abs(r - R.trebleIn),
    Math.abs(r - R.trebleOut), Math.abs(r - R.doubleIn), Math.abs(r - R.doubleOut),
  )
  if (r <= R.outer || r > R.doubleOut) return rings
  const turn = (Math.atan2(x, -y) * 180) / Math.PI
  const off = ((((turn + 9) % 18) + 18) % 18)
  return Math.min(rings, r * Math.sin((Math.min(off, 18 - off) * Math.PI) / 180))
}
