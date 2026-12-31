import { describe, expect, it } from 'vitest'
import { checkout } from './checkout'
import { label, MISS, value, type Dart, type Multiplier } from './dart'
import { celebrate, momentOf } from './moments'
import { correct, isDead, isMaximum, newMatch, nextPlayer, stats, table, throwDart, undo, type Match, type Mode, takeDarts } from './match'

const d = (s: string): Dart => {
  if (s === '-') return MISS
  if (s === 'Bull') return { n: 25, mult: 2 }
  const mult: Multiplier = s[0] === 'T' ? 3 : s[0] === 'D' ? 2 : 1
  return { n: Number(s.replace(/^[TD]/, '')), mult }
}
const start = (mode: Mode, players = ['A', 'B'], doubleOut = true) => newMatch({ mode, players, doubleOut })
const play = (m: Match, ...visits: string[]) =>
  visits.reduce((acc, v) => {
    const thrown = v.split(' ').reduce((x, s) => throwDart(x, d(s)), acc)
    return nextPlayer(thrown)
  }, m)
const route = (left: number, darts = 3, double = true) => checkout(left, darts, double)?.map(label).join(' ')

describe('301 to 901', () => {
  it('counts down and changes player', () => {
    const t = table(play(start(501), 'T20 T20 T20'))
    expect(t.players[0]?.score).toBe(321)
    expect(t.current.player).toBe(1)
    expect(isMaximum(t.players[0]!.visits[0]!)).toBe(true)
  })
  it('gives the score back on a bust', () => {
    for (const last of ['T20', '20', '19']) {
      // 301 - 180 - 60 - 41 = 20 left for A
      const m = play(start(301), 'T20 T20 T20', '- - -', 'T20 1 D20', '- - -', last === '19' ? '19' : last)
      const v = table(m).players[0]!.visits.at(-1)!
      expect([v.bust, v.points, table(m).players[0]!.score]).toEqual([true, 0, 20])
    }
  })
  it('needs a double to finish, unless told otherwise', () => {
    const before = ['T20 T20 T20', '- - -', 'T20 1 D20', '- - -'] as const
    expect(table(play(start(301), ...before, 'D10')).winner).toBe(0)
    expect(table(play(start(301, ['A', 'B'], false), ...before, '20')).winner).toBe(0)
  })
})

describe('checkouts', () => {
  it('knows the usual ones', () => {
    expect(route(170)).toBe('T20 T20 Bull')
    expect(route(167)).toBe('T20 T19 Bull')
    expect(route(100)).toBe('T20 D20')
    expect(route(60)).toBe('20 D20')
    expect(route(40)).toBe('D20')
    expect(route(50, 1)).toBe('Bull')
    expect(route(20, 1, false)).toBe('20')
  })
  it('covers exactly the scores that can be finished, and adds up', () => {
    const none = []
    for (let left = 2; left <= 180; left++) {
      const r = checkout(left, 3, true)
      if (!r) none.push(left)
      else {
        expect(r.reduce((n, x) => n + value(x), 0)).toBe(left)
        expect(r.at(-1)?.mult).toBe(2)
      }
    }
    expect(none).toEqual([159, 162, 163, 165, 166, 168, 169, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180])
  })
})

describe('cricket', () => {
  it('closes with three marks and scores while the other is open', () => {
    const t = table(play(start('cricket'), 'T20 20 5'))
    expect([t.players[0]?.marks[20], t.players[0]?.score]).toEqual([3, 20])
  })
  it('stops scoring when everyone has closed', () => {
    expect(table(play(start('cricket'), 'T20 - -', 'T20 - -', 'T20 - -')).players[0]?.score).toBe(0)
  })
  it('keeps scoring a closed number when playing alone', () => {
    const t = table(play(start('cricket', ['A']), '20 20 20', 'T20 20 -'))
    expect([t.players[0]?.marks[20], t.players[0]?.score, isDead(t.players, 20)]).toEqual([3, 80, false])
  })
  it('gives nothing for what is left of a triple when the others had already closed', () => {
    const t = table(play(start('cricket'), 'T20 - -', '20 T20 -'))
    expect([t.players[1]?.marks[20], t.players[1]?.score, isDead(t.players, 20)]).toEqual([3, 0, true])
  })
  it('scores after closing for as long as one of the others has it open', () => {
    const t = table(play(start('cricket', ['A', 'B', 'C']), 'T20 - -', 'T20 - -', '20 - -', 'T20 - -'))
    expect(t.players.map((p) => p.score)).toEqual([60, 0, 0])
  })
  it('is won with everything closed and no fewer points', () => {
    const rest = ['T20 T19 T18', '- - -', 'T17 T16 T15', '- - -', 'Bull 25'] as const
    expect(table(play(start('cricket'), ...rest)).winner).toBe(0)
    const behind = play(start('cricket'), '- - -', 'T20 T20 -', ...rest)
    expect(table(behind).winner).toBe(null)
  })
})

describe('a limit of rounds', () => {
  const limited = (mode: Mode, rounds: number, players = ['A', 'B']) => newMatch({ mode, doubleOut: true, players, rounds })
  it('ends after the last player of the last round, for whoever has less to go', () => {
    const m = play(limited(501, 2), '20 20 20', 'T20 - -', 'T20 20 20')
    expect(table(m).winner).toBe(null)
    const end = play(m, '1 1 1')
    expect(table(end).winner).toBe(0)
    expect(momentOf(table(end), end.config)).toMatchObject({ kind: 'win', big: 341 })
    expect(nextPlayer(end)).toBe(end)
    expect(table(undo(end)).winner).toBe(null)
  })
  it('plays another round while it is level', () => {
    const m = play(limited(501, 1), '20 20 20', 'T20 - -')
    expect([table(m).winner, m.visits.length]).toEqual([null, 3])
    expect(table(play(m, '1 1 1', '5 - -')).winner).toBe(1)
  })
  it('goes by points and then by marks in cricket', () => {
    expect(table(play(limited('cricket', 1), 'T20 20 -', 'T19 T18 T17')).winner).toBe(0)
    expect(table(play(limited('cricket', 1), 'T20 - -', 'T19 18 -')).winner).toBe(1)
  })
  it('still ends when someone closes first, and has no limit unless asked', () => {
    expect(table(play(limited(301, 9), 'T20 T20 T20', '- - -', 'T20 T7 D20')).winner).toBe(0)
    expect(table(play(start(501), '1 - -', '- - -')).winner).toBe(null)
  })
  it('ends for one player too, and a last bust counts', () => {
    const m = play(limited(301, 2, ['A']), 'T20 T20 T20', 'T20 T20 T20')
    expect(table(m)).toMatchObject({ winner: 0, players: [{ score: 121 }] })
    expect(momentOf(table(m), m.config)?.title).toBe('Fim das rondas')
  })
})

describe('big throws', () => {
  // The last visit is thrown but not passed on, as when the darts are still in the board.
  const kind = (mode: Mode, ...visits: string[]) => {
    const before = play(start(mode, ['A']), ...visits.slice(0, -1))
    const m = visits.at(-1)!.split(' ').reduce((x, s) => throwDart(x, d(s)), before)
    return momentOf(table(m), m.config)?.kind
  }
  it('tells them apart', () => {
    expect(kind(501, 'T20 T20 T20')).toBe('maximum')
    expect(kind(501, 'T20 T20 20')).toBe('ton40')
    expect(kind(501, 'T20 20 20')).toBe('ton')
    // The first and the last of each step.
    expect(['T20 20 19', 'T20 T20 -', 'T20 1 D20', 'T20 T19 2', 'T20 T20 19', 'T20 T20 D10', 'T20 T20 13', 'T20 T20 D19', 'T20 T20 D20', 'T20 T20 T19'].map((v) => kind(501, v)))
      .toEqual([undefined, 'ton20', 'ton20', 'ton20', 'ton20', 'ton40', 'ton20', 'ton40', 'ton60', 'ton60'])
    expect(kind(501, 'T19 T19 T19')).toBe('bed')
    expect(kind(501, '20 T20 D20')).toBe('shanghai')
    expect(kind(501, 'Bull 25 25')).toBe('hattrick')
    expect(kind(501, '20 1 5')).toBe('breakfast')
    expect(kind(501, '20 1 -')).toBe(undefined)
    expect(kind(501, 'T20 T20')).toBe(undefined)
    expect(kind('cricket', 'T20 T19 T18')).toBe('horse')
    expect(kind('cricket', 'T20 T19 T14')).toBe(undefined)
  })
  it('celebrates every visit of 100 or more, whatever the darts, and none that is just below', () => {
    const all: Dart[] = [MISS, { n: 25, mult: 1 }, { n: 25, mult: 2 }]
    for (let n = 1; n <= 20; n++) for (const mult of [1, 2, 3] as const) all.push({ n, mult })
    const wrong = new Set<string>()
    for (const a of all) for (const b of all) for (const c of all) {
      const points = value(a) + value(b) + value(c)
      if (points < 90) continue
      const m = { ...start(501), visits: [[a, b, c]] }
      const found = momentOf(table(m), m.config)?.kind
      if (points >= 100 ? !found : found?.startsWith('ton')) wrong.add([a, b, c].map(label).join(' '))
    }
    expect([...wrong]).toEqual([])
  })
  it('tells finishes apart', () => {
    expect(kind(501, 'T20 T20 T20', 'T20 T20 T20', 'T20 T19 D12')).toBe('nine')
    expect(kind(501, 'T20 T20 T20', '20 20 20', 'T17 20 20', 'T20 T20 Bull')).toBe('fish')
    expect(kind(301, 'T20 T20 T20', 'T20 T7 D20')).toBe('finish')
    expect(kind(301, 'T20 T20 T20', 'T20 1 D20', 'D10')).toBe('win')
  })
})

describe('when to celebrate', () => {
  const before = throwDart(throwDart(start(501), d('T20')), d('T20'))
  const full = throwDart(before, d('15'))
  it('celebrates the dart that ends the visit', () => {
    expect(celebrate(before.visits, full)).toMatchObject({ moment: { kind: 'ton20', big: 135 }, player: 0 })
    expect(celebrate(start(501).visits, before)).toBe(null)
    expect(celebrate(before.visits, throwDart(before, MISS))).toMatchObject({ moment: { kind: 'ton20', big: 120 } })
  })
  it('does so when the camera gives several darts at once, or the last one and the empty board', () => {
    const one = throwDart(start(501), d('T20'))
    expect(celebrate(one.visits, full)).toMatchObject({ moment: { kind: 'ton20' }, player: 0 })
    expect(celebrate(before.visits, takeDarts(full))).toMatchObject({ moment: { big: 135 }, player: 0 })
  })
  it('goes on when only the turn was passed, and stops on a correction', () => {
    expect(celebrate(full.visits, takeDarts(full))).toBe('keep')
    expect(celebrate(full.visits, correct(full, 0, 2, d('20')))).toBe(null)
    expect(celebrate(full.visits, undo(full))).toBe(null)
  })
})

describe('corrections', () => {
  it('takes back darts and then the change of player', () => {
    let m = play(start(501), '20 20 20')
    m = undo(m)
    expect(table(m).current.player).toBe(0)
    m = undo(m)
    expect(table(m).players[0]?.score).toBe(461)
    expect(undo(start(501)).visits).toEqual([[]])
  })
  it('changes an old dart and every score after it', () => {
    const m = play(start(501), '20 20 20', '1 1 1', '20 20 20')
    const t = table(correct(m, 0, 1, d('5')))
    expect(t.players[0]?.score).toBe(396)
    expect(t.current.index).toBe(3)
  })
  it('can undo a finish', () => {
    const m = play(start(301, ['A']), 'T20 T20 T20', 'T20 1 D20', 'D10')
    expect(table(m).winner).toBe(0)
    const fixed = table(correct(m, 2, 0, d('10')))
    expect([fixed.winner, fixed.players[0]?.score, fixed.current.over]).toEqual([null, 10, false])
  })
  it('works out averages', () => {
    expect(stats(table(play(start(501), '20 20 20')).players[0]!).average).toBe(60)
  })
})

describe('taking the darts out of the board', () => {
  const start = newMatch({ mode: 501, doubleOut: true, players: ['Ana', 'Rui'] }, 1)
  const t20: Dart = { n: 20, mult: 3 }

  it('passes the turn, and what the camera never saw missed the board', () => {
    const after = takeDarts(throwDart(start, t20))
    expect(after.visits).toEqual([[t20, MISS, MISS], []])
    expect(table(after).current.player).toBe(1)
  })

  it('passes the turn after a bust without adding darts', () => {
    const low = { ...newMatch({ mode: 301, doubleOut: true, players: ['Ana', 'Rui'] }, 1), visits: [[t20, t20, t20], [], [t20, t20]] }
    expect(table(low).current.bust).toBe(true)
    expect(takeDarts(low).visits).toEqual([[t20, t20, t20], [], [t20, t20], []])
  })

  it('does nothing when nobody has thrown', () => expect(takeDarts(start)).toBe(start))
})
