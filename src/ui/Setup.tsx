import { useState, type FormEvent } from 'react'
import { MODES, newMatch, table, type Match, type Mode } from '../game/match'
import { MatchRounds, Numbers } from './Rounds'
import { Sheet } from './Sheet'

const MAX = 8
const LONGEST = 50
const day = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const title = (m: Match) => (m.config.mode === 'cricket' ? 'Cricket' : String(m.config.mode))
const winnerOf = (m: Match) => m.config.players[table(m).winner ?? -1] ?? ''

export function Setup({ history, onForget, onStart }: {
  history: Match[]; onForget: (m: Match) => void; onStart: (m: Match) => void
}) {
  const [past, setPast] = useState<Match | null>(null)
  const [mode, setMode] = useState<Mode>(501)
  const [doubleOut, setDoubleOut] = useState(true)
  const [rounds, setRounds] = useState<number | null>(null)
  const [players, setPlayers] = useState<string[]>([])
  const [name, setName] = useState('')

  const typed = name.trim()
  const taken = players.some((p) => p.toLowerCase() === typed.toLowerCase())
  const everyone = typed && !taken && players.length < MAX ? [...players, typed] : players

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (everyone === players) return
    setPlayers(everyone)
    setName('')
  }

  return (
    <main className="setup">
      <h1>Novo jogo</h1>

      <div className="modes" role="group" aria-label="Jogo">
        {MODES.map((m) => (
          <button key={m} aria-pressed={m === mode} onClick={() => setMode(m)}>{m === 'cricket' ? 'Cricket' : m}</button>
        ))}
      </div>

      <div className="options">
        {mode === 'cricket' ? (
          <p className="note">Fecha do 15 ao 20 e o centro, com três marcas em cada.</p>
        ) : (
          <label className="row">
            <span>Fechar com um duplo</span>
            <input type="checkbox" role="switch" checked={doubleOut} onChange={(e) => setDoubleOut(e.target.checked)} />
          </label>
        )}
        <label className="row">
          <span>Rondas</span>
          <select value={rounds ?? ''} onChange={(e) => setRounds(Number(e.target.value) || null)}>
            <option value="">Sem limite</option>
            {Array.from({ length: LONGEST }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </label>
        {rounds !== null && (
          <p className="note">No fim ganha quem tiver {mode === 'cricket' ? 'mais pontos' : 'menos pontos por fazer'}. Com empate joga-se mais uma.</p>
        )}
      </div>

      <section>
        <h2>Jogadores</h2>
        {players.length > 0 && (
          <ol className="roster">
            {players.map((p, i) => (
              <li key={p}>
                <span className="seat">{i + 1}</span>
                <span className="name">{p}</span>
                <button className="text-button" aria-label={`Tirar ${p}`} onClick={() => setPlayers(players.filter((x) => x !== p))}>Tirar</button>
              </li>
            ))}
          </ol>
        )}
        {players.length < MAX && (
          <form className="add" onSubmit={add}>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome" aria-label="Nome do jogador"
              maxLength={16} autoComplete="off" autoCapitalize="words" enterKeyHint="done" />
            <button className="secondary" disabled={everyone === players}>Juntar</button>
          </form>
        )}
        {typed && taken && <p className="note" role="status">Já há um jogador com esse nome.</p>}
      </section>

      <button className="primary" disabled={everyone.length === 0} onClick={() => onStart(newMatch({ mode, doubleOut, rounds, players: everyone }))}>
        Começar
      </button>
      {/* Only what the camera sees, with no score to go bust. While developing, it also keeps count. */}
      <nav className="extras">
        <a className="text-button" href={import.meta.env.DEV ? '#garagem' : '#visao'}>Testar só a câmara</a>
        <a className="text-button" href="#animacoes">Ver animações</a>
      </nav>

      {history.length > 0 && (
        <section>
          <h2>Jogos anteriores</h2>
          <ol className="past">
            {history.map((m) => (
              <li key={m.startedAt}>
                <button onClick={() => setPast(m)}>
                  <b>{title(m)}</b>
                  <span className="name">Ganhou {winnerOf(m)}</span>
                  <span className="last">{day.format(m.startedAt)}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      {past && (
        <Sheet title={`${title(past)}, ganhou ${winnerOf(past)}`} onClose={() => setPast(null)}>
          {table(past).players.map((p) => (
            <section key={p.name} className="round-block">
              <h3>{p.name}</h3>
              <Numbers player={p} cricket={past.config.mode === 'cricket'} />
            </section>
          ))}
          <MatchRounds t={table(past)} cricket={past.config.mode === 'cricket'} />
          <button className="text-button wide" onClick={() => { onForget(past); setPast(null) }}>Apagar este jogo</button>
        </Sheet>
      )}
    </main>
  )
}
