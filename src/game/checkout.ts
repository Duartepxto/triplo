import { value, type Dart } from './dart'

const NUMBERS = Array.from({ length: 20 }, (_, i) => 20 - i)
/** Doubles players like to leave, best first. */
const GOOD_DOUBLES = [20, 16, 8, 12, 10, 18, 4]

const singles: Dart[] = [...NUMBERS, 25].map((n) => ({ n, mult: 1 }))
const doubles: Dart[] = [...NUMBERS, 25].map((n) => ({ n, mult: 2 }))
const trebles: Dart[] = NUMBERS.map((n) => ({ n, mult: 3 }))
const all = [...singles, ...trebles, ...doubles]

/** How hard a dart is to hit. Only the order matters. */
function effort(d: Dart): number {
  if (d.n === 25) return d.mult === 2 ? 5.5 : 2.5
  if (d.mult === 1) return 1 + (20 - d.n) * 0.002
  if (d.mult === 3) return 2.9 + (20 - d.n) * 0.03
  const rank = GOOD_DOUBLES.indexOf(d.n)
  return rank === -1 ? 3.2 : 2.8 + rank * 0.04
}

const EACH_DART = 1.6

/** Best way to finish `left` with at most `darts` darts, or null. */
export function checkout(left: number, darts: number, doubleOut: boolean): Dart[] | null {
  let best: Dart[] | null = null
  let bestCost = Infinity
  const lasts = doubleOut ? doubles : all

  const search = (rest: number, room: number, path: Dart[], cost: number) => {
    for (const last of lasts) {
      if (value(last) !== rest) continue
      const total = cost + effort(last) + EACH_DART
      if (total < bestCost) {
        best = [...path, last]
        bestCost = total
      }
    }
    if (room === 1) return
    for (const d of all) {
      if (value(d) >= rest) continue
      const next = cost + effort(d) + EACH_DART
      if (next < bestCost) search(rest - value(d), room - 1, [...path, d], next)
    }
  }

  if (left > 0 && left <= 180 && darts > 0) search(left, darts, [], 0)
  return best
}
