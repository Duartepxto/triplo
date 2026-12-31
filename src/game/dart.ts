export type Multiplier = 1 | 2 | 3

/** `n` is 1 to 20, 25 for the bull, or 0 for a dart that scored nothing. */
export interface Dart {
  n: number
  mult: Multiplier
  /** Where the point went in, in millimetres from the centre. Only the camera knows. */
  at?: [number, number]
}

export const MISS: Dart = { n: 0, mult: 1 }

/** Clockwise from the top, as on a real board. */
export const BOARD_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5] as const

export const value = (d: Dart): number => d.n * d.mult

export function label(d: Dart): string {
  if (d.n === 0) return 'Fora'
  if (d.n === 25) return d.mult === 2 ? 'Bull' : '25'
  return `${d.mult === 3 ? 'T' : d.mult === 2 ? 'D' : ''}${d.n}`
}

export function spoken(d: Dart): string {
  if (d.n === 0) return 'Fora'
  if (d.n === 25) return d.mult === 2 ? 'Bull, 50' : '25'
  return `${d.mult === 3 ? 'Triplo ' : d.mult === 2 ? 'Duplo ' : ''}${d.n}`
}

/** The doubles and trebles of alternate numbers are red and green. */
export function ringColour(n: number): 'red' | 'green' {
  return BOARD_ORDER.findIndex((x) => x === n) % 2 === 0 ? 'red' : 'green'
}
