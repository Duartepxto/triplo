import { TARGETS, type Table } from '../game/match'

/** One stroke, a cross, then a circle round it, as chalked on a board. */
function Mark({ count }: { count: number }) {
  return (
    <svg viewBox="0 0 24 24" className="mark" data-closed={count === 3 || undefined} role="img" aria-label={`${count} de 3`}>
      {count > 0 && <path pathLength={1} d="M18 6 6 18" />}
      {count > 1 && <path pathLength={1} d="M6 6 18 18" />}
      {count > 2 && <circle pathLength={1} cx="12" cy="12" r="10.5" />}
    </svg>
  )
}

export function CricketTable({ t, onPlayer }: { t: Table; onPlayer: (i: number) => void }) {
  return (
    <div className="cricket">
      <table>
        <thead>
          <tr>
            <td />
            {t.players.map((p, i) => (
              <th key={p.name} scope="col" data-current={i === t.current.player || undefined}>
                <button onClick={() => onPlayer(i)}><span>{p.name}</span><b>{p.score}</b></button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TARGETS.map((n) => (
            <tr key={n} data-dead={t.players.every((p) => p.marks[n] === 3) || undefined}>
              <th scope="row">{n === 25 ? 'Bull' : n}</th>
              {t.players.map((p, i) => (
                <td key={p.name} data-current={i === t.current.player || undefined}><Mark count={p.marks[n] ?? 0} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
