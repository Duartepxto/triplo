import { useEffect, useState } from 'react'
import type { Dart, Multiplier } from '../game/dart'
import type { Match, Mode } from '../game/match'
import { Back } from './icons'
import { Play } from './Play'

const EXAMPLES: [string, Mode, string[]][] = [
  ['26', 501, ['20 5 1']],
  ['100', 501, ['T20 20 20']],
  ['135', 501, ['T20 T20 15']],
  ['140', 501, ['T20 T20 20']],
  ['177', 501, ['T20 T20 T19']],
  ['180', 501, ['T20 T20 T20']],
  ['Três iguais', 501, ['T19 T19 T19']],
  ['Shanghai', 501, ['20 D20 T20']],
  ['Hat-trick', 501, ['25 D25 25']],
  ['White Horse', 'cricket', ['T20 T19 T18']],
  ['Ganhar', 301, ['T20 T20 T20', 'T20 1 D20', 'D10']],
  ['Fecho de 121', 301, ['T20 T20 T20', 'T20 T7 D20']],
  ['170', 501, ['T20 T20 T20', 'T20 20 20', '11 20 20', 'T20 T20 D25']],
  ['Nove dardos', 501, ['T20 T20 T20', 'T20 T20 T20', 'T20 T19 D12']],
]

const dart = (s: string): Dart => ({
  n: Number(s.replace(/^[TD]/, '')),
  mult: (s[0] === 'T' ? 3 : s[0] === 'D' ? 2 : 1) as Multiplier,
})

function build(i: number, mode: Mode, visits: string[]): Match {
  return { startedAt: i, config: { mode, doubleOut: true, players: ['Exemplo'] }, visits: visits.map((v) => v.split(' ').map(dart)) }
}

/** Throws everything but the last dart, then the last one, so the real animation plays. */
export default function Gallery() {
  const [run, setRun] = useState({ i: 0, n: 0 })
  const [ready, setReady] = useState(false)
  const example = EXAMPLES[run.i]

  useEffect(() => {
    setReady(false)
    const timer = setTimeout(() => setReady(true), 350)
    return () => clearTimeout(timer)
  }, [run])

  if (!example) return null
  const full = build(run.i, example[1], example[2])
  const match = ready ? full : { ...full, visits: full.visits.map((v, i, all) => (i === all.length - 1 ? v.slice(0, -1) : v)) }
  return (
    <>
      <Play key={run.n} match={match} onChange={null} />
      <a className="glass round gallery-back" href="#" aria-label="Voltar" title="Voltar"><Back /></a>
      <nav className="gallery" aria-label="Animações">
        {EXAMPLES.map(([name], i) => (
          <button key={name} aria-pressed={i === run.i} onClick={() => setRun({ i, n: run.n + 1 })}>{name}</button>
        ))}
      </nav>
    </>
  )
}
