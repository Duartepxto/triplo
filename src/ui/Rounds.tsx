import { label, spoken } from '../game/dart'
import { stats, type Player, type Table, type Visit } from '../game/match'

const decimal = new Intl.NumberFormat('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function summary(v: Visit, cricket: boolean): string {
  if (v.bust) return 'Rebentou'
  if (!cricket) return String(v.points)
  return v.marks === 1 ? '1 marca' : `${v.marks} marcas`
}

export function Numbers({ player, cricket }: { player: Player; cricket: boolean }) {
  const s = stats(player)
  const items: [string, string | number][] = cricket
    ? [['Marcas por ronda', decimal.format(s.marksPerVisit)], ['Pontos', player.score], ['Dardos', s.darts]]
    : [['Média por ronda', decimal.format(s.average)], ['Melhor ronda', s.best], ['180', s.maximums]]
  return (
    <dl className="numbers">
      {items.map(([name, v]) => <div key={name}><dt>{name}</dt><dd>{v}</dd></div>)}
    </dl>
  )
}

/** One player's visits, from the first down. With `onDart` each dart can be corrected. */
export function PlayerRounds({ player, cricket, onDart }: {
  player: Player; cricket: boolean; onDart: ((visit: number, dart: number) => void) | null
}) {
  return (
    <ol className="rounds">
      {player.visits.map((v, round) => v.darts.length > 0 && (
        <li key={v.index}>
          <span className="who">Ronda {round + 1}</span>
          <span className="darts">
            {v.darts.map((d, i) => onDart
              ? <button key={i} aria-label={`Corrigir ${spoken(d)}`} onClick={() => onDart(v.index, i)}>{label(d)}</button>
              : <span key={i}>{label(d)}</span>)}
          </span>
          <b>{summary(v, cricket)}</b>
        </li>
      ))}
    </ol>
  )
}

/** The whole match, round by round, with what each player was left with. */
export function MatchRounds({ t, cricket }: { t: Table; cricket: boolean }) {
  const count = Math.max(...t.players.map((p) => p.visits.filter((v) => v.darts.length > 0).length))
  if (count === 0) return <p className="note">Ainda ninguém lançou.</p>
  return (
    <>
      {Array.from({ length: count }, (_, round) => (
        <section key={round} className="round-block">
          <h3>Ronda {round + 1}</h3>
          <ol className="rounds">
            {t.players.map((p) => {
              const v = p.visits[round]
              if (!v || v.darts.length === 0) return null
              return (
                <li key={p.name}>
                  <span className="who">{p.name}</span>
                  <span className="darts">{v.darts.map((d, i) => <span key={i}>{label(d)}</span>)}</span>
                  <span className="after"><b>{summary(v, cricket)}</b><small>{cricket ? `${v.score} pontos` : `ficou ${v.score}`}</small></span>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </>
  )
}
