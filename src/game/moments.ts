import type { Dart } from './dart'
import { isMaximum, table, type Config, type Match, type Table, type Visit } from './match'

export type MomentKind =
  | 'nine' | 'fish' | 'finish' | 'win'
  | 'maximum' | 'hattrick' | 'shanghai' | 'horse' | 'bed' | 'ton60' | 'ton40' | 'ton20' | 'ton' | 'breakfast'

export interface Moment {
  kind: MomentKind
  /** Shown in place of the score while it lasts. */
  big: number
  title: string
}

const same = (darts: Dart[]) => darts.every((d) => d.n === darts[0]?.n && d.mult === darts[0]?.mult)

/** Three darts that mean something together, whatever they are worth. */
function pattern(v: Visit, cricket: boolean): Moment | null {
  const { darts } = v
  const [first] = darts
  if (!first) return null
  const face = darts.reduce((sum, d) => sum + d.n * d.mult, 0)
  if (isMaximum(v)) return { kind: 'maximum', big: 180, title: 'Máximo' }
  if (darts.every((d) => d.n === 25)) return { kind: 'hattrick', big: face, title: 'Hat-trick, três no centro' }
  if (darts.every((d) => d.n === first.n) && new Set(darts.map((d) => d.mult)).size === 3) {
    return { kind: 'shanghai', big: face, title: `Shanghai no ${first.n}` }
  }
  if (cricket) {
    return v.marks === 9 && darts.every((d) => d.mult === 3) && new Set(darts.map((d) => d.n)).size === 3
      ? { kind: 'horse', big: 9, title: 'White Horse, nove marcas' }
      : null
  }
  if (first.mult > 1 && same(darts)) return { kind: 'bed', big: face, title: 'Três no mesmo sítio' }
  if (darts.map((d) => (d.mult === 1 ? d.n : 0)).sort((a, b) => a - b).join() === '1,5,20') {
    return { kind: 'breakfast', big: 26, title: 'Pequeno-almoço' }
  }
  return null
}

/** The throw worth celebrating in the visit that has just ended, rarest first. */
export function momentOf(t: Table, { mode, doubleOut }: Config): Moment | null {
  const v = t.current
  // The rounds ran out, so the winner may not be who threw last.
  if (t.winner !== null && !v.won) {
    return { kind: 'win', big: t.players[t.winner]?.score ?? 0, title: t.players.length > 1 ? 'Ganhou' : 'Fim das rondas' }
  }
  if (!v.over || v.bust) return null
  const { darts, points } = v
  const cricket = mode === 'cricket'

  if (v.won) {
    const thrown = t.players[v.player]?.visits.reduce((n, x) => n + x.darts.length, 0)
    if (mode === 501 && doubleOut && thrown === 9) return { kind: 'nine', big: 9, title: 'Nove dardos, jogo perfeito' }
    if (!cricket && points === 170) return { kind: 'fish', big: 170, title: 'Big Fish, o fecho mais alto' }
    if (!cricket && points >= 100) return { kind: 'finish', big: points, title: 'Grande fecho' }
    return { kind: 'win', big: t.players[v.player]?.score ?? 0, title: 'Ganhou' }
  }

  // With a dart off the board only the points count.
  const special = darts.length === 3 && darts.every((d) => d.n > 0) ? pattern(v, cricket) : null
  if (special || cricket) return special
  if (points >= 160) return { kind: 'ton60', big: points, title: 'Quase o máximo' }
  if (points >= 140) return { kind: 'ton40', big: points, title: 'Que ronda' }
  if (points > 100) return { kind: 'ton20', big: points, title: 'Grande ronda' }
  if (points === 100) return { kind: 'ton', big: points, title: 'Cem certinhos' }
  return null
}

export interface Shown { moment: Moment; player: number }

/**
 * What to celebrate when a match goes from `was` to `now`. Several darts, and even the change of turn, may
 * arrive at once from the camera. Null stops whatever is on, and 'keep' leaves it: only the turn was passed.
 */
export function celebrate(was: Dart[][], now: Match): Shown | 'keep' | null {
  const old = was.flat()
  const darts = now.visits.flat()
  // A dart corrected or taken back is not a throw.
  if (darts.length < old.length || old.some((d, i) => d.n !== darts[i]?.n || d.mult !== darts[i]?.mult)) return null
  if (darts.length === old.length) return 'keep'
  const passed = now.visits.length > 1 && now.visits.at(-1)?.length === 0
  const t = table(passed ? { ...now, visits: now.visits.slice(0, -1) } : now)
  const moment = momentOf(t, now.config)
  return moment && { moment, player: t.winner ?? t.current.player }
}
