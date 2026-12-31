import type { Dart } from '../game/dart.ts'

/** One dart of a garage round: what the camera said and what was really there. */
export interface Tried {
  /** Null when the camera missed it. */
  said: (Dart & { x: number; y: number; doubt: boolean }) | null
  /** Null when there was no dart at all. */
  truth: Dart | null
  /** The picture with this dart in, by file name. */
  photo: string | null
  /** Milliseconds the reading took on this device. */
  took: number
}

/** What is saved for each round, next to its pictures. */
export interface Tour {
  /** From the pretend camera: it says nothing about the real board. */
  simulated: boolean
  device: string
  width: number
  height: number
  /** The board before the first dart. */
  before: string | null
  darts: Tried[]
  /** Whether the camera noticed the darts coming out before the round was confirmed. */
  cleared: boolean
}

export const same = (a: Dart, b: Dart) => a.n === b.n && (a.mult === b.mult || a.n === 0)

export function score(tours: Pick<Tour, 'darts'>[]) {
  const all = tours.flatMap((t) => t.darts)
  const real = all.filter((d) => d.truth)
  return {
    real: real.length,
    right: real.filter((d) => d.said && d.truth && same(d.said, d.truth)).length,
    missed: real.filter((d) => !d.said).length,
    invented: all.length - real.length,
  }
}
