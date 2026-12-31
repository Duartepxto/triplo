import type { Dart } from './dart'
import { isMaximum, type Config, type Table } from './match'

export type MomentKind =
  | 'nine' | 'fish' | 'finish' | 'win'
  | 'maximum' | 'hattrick' | 'shanghai' | 'horse' | 'bed' | 'ton40' | 'ton' | 'breakfast'

export interface Moment {
  kind: MomentKind
  /** Shown in place of the score while it lasts. */
  big: number
  title: string
}

const same = (darts: Dart[]) => darts.every((d) => d.n === darts[0]?.n && d.mult === darts[0]?.mult)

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

  const [first] = darts
  if (!first || darts.length < 3 || darts.some((d) => d.n === 0)) return null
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
  if (points >= 140) return { kind: 'ton40', big: points, title: 'Que ronda' }
  if (points >= 100) return { kind: 'ton', big: points, title: points === 100 ? 'Cem certinhos' : 'Mais de cem' }
  if (darts.map((d) => (d.mult === 1 ? d.n : 0)).sort((a, b) => a - b).join() === '1,5,20') {
    return { kind: 'breakfast', big: 26, title: 'Pequeno-almoço' }
  }
  return null
}
