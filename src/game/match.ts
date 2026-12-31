import { checkout } from './checkout'
import { MISS, value, type Dart } from './dart'

export type Mode = 301 | 501 | 701 | 901 | 'cricket'
export const MODES: readonly Mode[] = [301, 501, 701, 901, 'cricket']
export const TARGETS = [20, 19, 18, 17, 16, 15, 25] as const

export interface Config {
  mode: Mode
  doubleOut: boolean
  players: string[]
  /** The match ends after this many rounds, even if nobody closed. Without it there is no limit. */
  rounds?: number | null
}

/** Only what was thrown is kept. Every score is worked out from it, so any dart can be corrected. */
export interface Match {
  config: Config
  /** When it began. Also tells one match from another in the history. */
  startedAt: number
  /** Visit `i` belongs to player `i % players.length`. */
  visits: Dart[][]
}

export interface Visit {
  index: number
  player: number
  darts: Dart[]
  /** Points counted for the visit. Zero when bust. */
  points: number
  marks: number
  /** The player's score once the visit ended. */
  score: number
  bust: boolean
  won: boolean
  over: boolean
}

export interface Player {
  name: string
  /** Points left in 301 to 901, points made in cricket. */
  score: number
  marks: Record<number, number>
  visits: Visit[]
}

export interface Table {
  players: Player[]
  current: Visit
  winner: number | null
  route: Dart[] | null
}

export const newMatch = (config: Config, startedAt = Date.now()): Match => ({ config, startedAt, visits: [[]] })

function playX01(player: Player, visit: Visit, thrown: Dart[], doubleOut: boolean) {
  const before = player.score
  for (const d of thrown.slice(0, 3)) {
    visit.darts.push(d)
    player.score -= value(d)
    visit.points += value(d)
    if (player.score === 0 && (!doubleOut || d.mult === 2)) {
      visit.won = true
      return
    }
    if (player.score < (doubleOut ? 2 : 1)) {
      player.score = before
      visit.points = 0
      visit.bust = true
      return
    }
  }
}

/** Everyone closed the number, so it gives no more points. Never when playing alone. */
export const isDead = (players: Player[], n: number): boolean => players.length > 1 && players.every((p) => p.marks[n] === 3)

function playCricket(players: Player[], player: Player, visit: Visit, thrown: Dart[]) {
  const others = players.filter((p) => p !== player)
  for (const d of thrown.slice(0, 3)) {
    visit.darts.push(d)
    const had = player.marks[d.n]
    if (had !== undefined) {
      const closing = Math.min(3 - had, d.mult)
      const extra = d.mult - closing
      // Playing alone there is nobody to shut it, so it always scores.
      const open = others.length === 0 || others.some((p) => (p.marks[d.n] ?? 0) < 3)
      player.marks[d.n] = had + closing
      visit.marks += closing + (open ? extra : 0)
      if (open) {
        player.score += extra * d.n
        visit.points += extra * d.n
      }
    }
    const closed = TARGETS.every((t) => player.marks[t] === 3)
    if (closed && others.every((p) => p.score <= player.score)) {
      visit.won = true
      return
    }
  }
}

/** Who is ahead when the rounds run out, or null when it is level and another round is needed. */
function ahead(players: Player[], mode: Mode): number | null {
  const marks = (p: Player) => Object.values(p.marks).reduce((a, b) => a + b, 0)
  const worth = players.map((p) => (mode === 'cricket' ? p.score * 100 + marks(p) : -p.score))
  const best = Math.max(...worth)
  return worth.filter((w) => w === best).length === 1 ? worth.indexOf(best) : null
}

export function table({ config, visits }: Match): Table {
  const { mode, doubleOut } = config
  const players = config.players.map<Player>((name) => ({
    name,
    score: mode === 'cricket' ? 0 : mode,
    marks: Object.fromEntries(TARGETS.map((t) => [t, 0])),
    visits: [],
  }))

  let current: Visit | undefined
  let winner: number | null = null
  for (const [index, thrown] of visits.entries()) {
    const seat = index % players.length
    const player = players[seat]
    if (!player) break
    current = { index, player: seat, darts: [], points: 0, marks: 0, score: 0, bust: false, won: false, over: false }
    if (mode === 'cricket') playCricket(players, player, current, thrown)
    else playX01(player, current, thrown, doubleOut)
    current.over = current.won || current.bust || current.darts.length === 3
    current.score = player.score
    player.visits.push(current)
    if (current.won) winner = seat
    else if (config.rounds && current.over && seat === players.length - 1 && index + 1 >= config.rounds * players.length) {
      winner = ahead(players, mode)
    }
    if (winner !== null) break
  }
  if (!current) throw new Error('A match needs at least one player and one visit')

  const left = players[current.player]?.score ?? 0
  return {
    players,
    current,
    winner,
    route: mode === 'cricket' || current.over ? null : checkout(left, 3 - current.darts.length, doubleOut),
  }
}

export function throwDart(match: Match, dart: Dart): Match {
  if (table(match).current.over) return match
  return { ...match, visits: match.visits.map((v, i) => (i === match.visits.length - 1 ? [...v, dart] : v)) }
}

export function nextPlayer(match: Match): Match {
  const { current, winner } = table(match)
  return current.over && winner === null ? { ...match, visits: [...match.visits, []] } : match
}

/**
 * The darts were pulled out of the board, so the turn is over. Darts the camera never saw missed the
 * board. With none thrown yet it means nothing: someone tidied up.
 */
export function takeDarts(match: Match): Match {
  const { current } = table(match)
  if (current.darts.length === 0) return match
  let m = match
  while (!table(m).current.over) m = throwDart(m, MISS)
  return nextPlayer(m)
}

/** Takes back the last dart, or goes back to the previous player if none was thrown yet. */
export function undo(match: Match): Match {
  const last = match.visits.at(-1) ?? []
  const before = match.visits.slice(0, -1)
  if (last.length > 0) return { ...match, visits: [...before, last.slice(0, -1)] }
  return before.length > 0 ? { ...match, visits: before } : match
}

export function correct(match: Match, visit: number, dart: number, to: Dart): Match {
  const visits = match.visits.map((v, i) => (i === visit ? v.map((d, j) => (j === dart ? to : d)) : v))
  const { current } = table({ ...match, visits })
  // A correction can end the match or the visit sooner. What came after no longer happened.
  return { ...match, visits: [...visits.slice(0, current.index), current.darts] }
}

export function stats(player: Player) {
  const darts = player.visits.reduce((n, v) => n + v.darts.length, 0)
  const sum = (key: 'points' | 'marks') => player.visits.reduce((n, v) => n + v[key], 0)
  return {
    darts,
    average: darts ? (sum('points') / darts) * 3 : 0,
    marksPerVisit: darts ? (sum('marks') / darts) * 3 : 0,
    best: Math.max(0, ...player.visits.map((v) => v.points)),
    maximums: player.visits.filter(isMaximum).length,
  }
}

export const isMaximum = (v: Visit): boolean =>
  !v.bust && v.darts.length === 3 && v.darts.every((d) => d.n === 20 && d.mult === 3)
