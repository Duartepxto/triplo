import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Camera } from '../camera/useCamera'
import { label, MISS, spoken, type Dart } from '../game/dart'
import { correct, newMatch, nextPlayer, table, takeDarts, throwDart, undo, type Match, type Table, type Visit } from '../game/match'
import type { Moment } from '../game/moments'
import { useFocus, usePinned } from '../store'
import { INSTALLED } from '../name'
import { Board } from './Board'
import { CAMERA_SAYS, CameraSheet } from './CameraSheet'
import { Celebration, useMoment } from './Celebration'
import { CricketTable } from './Cricket'
import { useAwake, useRolling } from './hooks'
import { Back, CameraIcon, Chevron, Close, Friends, History } from './icons'
import { Keypad } from './Keypad'
import { MatchRounds, Numbers, PlayerRounds, summary } from './Rounds'
import { Sheet } from './Sheet'

type Open =
  | { kind: 'dart'; visit: number; dart: number }
  | { kind: 'player'; player: number }
  | { kind: 'rounds' | 'end' | 'focus' | 'camera' }
  | null

/** With `onChange` null this is what friends see: the same match, with nothing to press that changes it. */
export function Play({ match, onChange, camera = null }: { match: Match; onChange: ((m: Match | null) => void) | null; camera?: Camera | null }) {
  const [open, setOpen] = useState<Open>(null)
  const [pinned, setPinned] = usePinned()
  const [focus, setFocus] = useFocus()
  const t = table(match)
  const shown = useMoment(match)
  const moment = shown?.moment ?? null
  useAwake()

  // What the camera was not sure about, as `visit-dart`, until someone touches it.
  const [doubts, setDoubts] = useState<ReadonlySet<string>>(new Set())
  const latest = useRef({ match, onChange })
  latest.current = { match, onChange }
  const listen = camera?.listen
  useEffect(() => {
    if (!listen) return
    listen((what) => {
      const { match: m, onChange: change } = latest.current
      if (!change || what.kind === 'board') return
      const now = table(m).current
      const next = what.kind === 'cleared' ? takeDarts(m) : throwDart(m, { ...what.dart, at: [Math.round(what.x), Math.round(what.y)] })
      if (next === m) return
      if (what.kind === 'dart') {
        const id = `${now.index}-${now.darts.length}`
        setDoubts((old) => {
          const all = new Set(old)
          if (what.doubt) all.add(id)
          else all.delete(id)
          return all
        })
      }
      // Two things can be seen before the screen is drawn again.
      latest.current = { match: next, onChange: change }
      change(next)
    })
    return () => listen(null)
  }, [listen])
  const filming = camera !== null && camera.state !== 'off'

  const { mode, players: names } = match.config
  const cricket = mode === 'cricket'
  const { current, winner, route } = t
  const player = t.players[current.player]
  const following = t.players[(current.player + 1) % t.players.length]
  if (!player || !following) return null

  // A big throw or a win always belongs to whoever threw it.
  const large = (shown ? t.players[shown.player] : winner === null ? t.players.find((p) => p.name === focus) : t.players[winner]) || player
  const round = Math.floor(current.index / t.players.length) + 1
  const { rounds } = match.config

  const rematch = () => {
    const [first, ...rest] = names
    if (first && onChange) onChange(newMatch({ ...match.config, players: [...rest, first] }))
  }
  const sure = (id: string) => setDoubts((old) => new Set([...old].filter((x) => x !== id)))
  const back = current.darts.length ? 'Anular último dardo' : 'Voltar ao jogador anterior'
  const editing = open?.kind === 'dart' ? match.visits[open.visit]?.[open.dart] : undefined
  const shownPlayer = open?.kind === 'player' ? t.players[open.player] : undefined
  const enter = (d: Dart) => {
    if (!onChange || open?.kind !== 'dart') return
    onChange(editing ? correct(match, open.visit, open.dart, d) : throwDart(match, d))
    sure(`${open.visit}-${open.dart}`)
    setOpen(null)
  }

  return (
    <>
      {moment && <Celebration key={moment.kind} kind={moment.kind} />}
      <main className="play" data-pad={(onChange && pinned) || undefined} data-cricket={cricket || undefined} data-over={current.over || undefined}
        data-crowd={names.length > 4 || undefined}
        style={{ '--rows': names.length > 4 ? Math.ceil(names.length / 2) : names.length } as CSSProperties}>
        <header className="top">
          {onChange && (
            <button className="glass round" disabled={match.visits.length === 1 && current.darts.length === 0}
              aria-label={back} title={back} onClick={() => onChange(undo(match))}><Back /></button>
          )}
          <span className="game">{cricket ? 'Cricket' : mode}<small>{rounds && round > rounds ? 'Desempate' : `Ronda ${round}${rounds ? `/${rounds}` : ''}`}</small></span>
          <nav className="glass">
            <button aria-label="Rondas do jogo" title="Rondas do jogo" onClick={() => setOpen({ kind: 'rounds' })}><History /></button>
            {onChange && (
              <>
                {camera && <button aria-label="Câmara" title="Câmara" data-on={filming || undefined} onClick={() => setOpen({ kind: 'camera' })}><CameraIcon /></button>}
                {!INSTALLED && <a href="#ver" target="_blank" rel="noreferrer" aria-label="Vista dos amigos" title="Vista dos amigos"><Friends /></a>}
                <button aria-label="Terminar jogo" title="Terminar jogo" onClick={() => setOpen({ kind: 'end' })}><Close /></button>
              </>
            )}
          </nav>
        </header>

        <div className="stage"><Board darts={current.darts} aim={route?.[0] ?? null} /></div>

        <section className="turn">
          <Hero name={large.name} score={large.score} thrower={large === player ? null : player.name}
            onName={names.length > 1 ? () => setOpen({ kind: 'focus' }) : null} visit={current} ended={winner === null ? null : names.length > 1 || current.won ? 'Ganhou' : 'Fim das rondas'} canFinish={route !== null} moment={moment} cricket={cricket} />

          <div className="slots">
            {[0, 1, 2].map((i) => {
              const d = current.darts[i]
              const hint = d ? undefined : route?.[i - current.darts.length]
              const text = d ? label(d) : hint ? label(hint) : ''
              const name = d ? `Dardo ${i + 1}: ${spoken(d)}` : hint ? `Dardo ${i + 1}, para fechar: ${spoken(hint)}` : `Dardo ${i + 1} por lançar`
              const doubt = d && doubts.has(`${current.index}-${i}`)
              const props = { className: 'slot', 'data-doubt': doubt || undefined, 'data-state': d ? 'thrown' : hint ? 'hint' : 'empty', style: { '--i': i } as CSSProperties }
              const next = i === current.darts.length && !current.over
              return onChange && (d || next) ? (
                <button key={i} {...props} aria-label={`${name}. ${doubt ? 'A câmara não tem a certeza. Confirmar ou corrigir' : d ? 'Corrigir' : 'Meter à mão'}`}
                  onClick={() => setOpen({ kind: 'dart', visit: current.index, dart: i })}><span key={text}>{text}</span></button>
              ) : (
                <div key={i} {...props} role="img" aria-label={name}><span key={text}>{text}</span></div>
              )
            })}
          </div>

          {onChange && (
            <div className="controls">
              {winner !== null ? <button className="primary" onClick={rematch}>Jogar outra vez</button>
                : current.over ? (
                  <button className="primary" onClick={() => onChange(nextPlayer(match))}>
                    {filming ? 'Tira os dardos, ou toca para passar' : t.players.length > 1 ? `Passar a ${following.name}` : 'Próxima ronda'}
                  </button>
                ) : pinned ? (
                  <>
                    <Keypad mode={mode} onDart={(d) => onChange(throwDart(match, d))} />
                    <button className="text-button wide" onClick={() => setPinned(false)}>Esconder teclado</button>
                  </>
                ) : filming ? (
                  <button className="secondary wide camera-state" data-state={camera.state} onClick={() => setOpen({ kind: 'camera' })}><i />{camera.state === 'ready' ? `À espera do ${current.darts.length + 1}.º dardo` : CAMERA_SAYS[camera.state]}</button>
                ) : camera?.error ? (
                  <button className="secondary wide camera-state" data-state="failed" onClick={() => setOpen({ kind: 'camera' })}><i />A câmara parou. Ver porquê</button>
                ) : (
                  <div className="pair">
                    <button className="secondary" onClick={() => setPinned(true)}>Meter à mão</button>
                    <button className="secondary" onClick={() => onChange(throwDart(match, MISS))}>Fora</button>
                  </div>
                )}
            </div>
          )}
          {winner !== null && <button className="text-button wide" onClick={() => setOpen({ kind: 'rounds' })}>Ver o jogo inteiro</button>}
        </section>

        {cricket
          ? <CricketTable t={t} onPlayer={(i) => setOpen({ kind: 'player', player: i })} />
          : <Standings t={t} onPlayer={(i) => setOpen({ kind: 'player', player: i })} />}
      </main>

      {open?.kind === 'dart' && onChange && (
        <Sheet title={editing ? `Corrigir ${spoken(editing)}` : `Dardo ${open.dart + 1}`} onClose={() => setOpen(null)}>
          {editing && doubts.has(`${open.visit}-${open.dart}`) && (
            <button className="primary confirm" onClick={() => { sure(`${open.visit}-${open.dart}`); setOpen(null) }}>Está certo</button>
          )}
          <Keypad mode={mode} onDart={enter} />
        </Sheet>
      )}

      {open?.kind === 'player' && shownPlayer && (
        <Sheet title={shownPlayer.name} onClose={() => setOpen(null)}>
          <Numbers player={shownPlayer} cricket={cricket} />
          <PlayerRounds player={shownPlayer} cricket={cricket}
            onDart={onChange && ((visit, dart) => setOpen({ kind: 'dart', visit, dart }))} />
        </Sheet>
      )}

      {open?.kind === 'focus' && (
        <Sheet title="Quem aparece em grande" onClose={() => setOpen(null)}>
          <div className="choices" role="group" aria-label="Quem aparece em grande">
            {[null, ...names].map((n) => (
              <button key={n ?? ''} aria-pressed={n === (names.includes(focus ?? '') ? focus : null)} onClick={() => { setFocus(n); setOpen(null) }}>
                {n ?? 'Quem está a jogar'}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {open?.kind === 'camera' && camera && <CameraSheet camera={camera} onClose={() => setOpen(null)} />}

      {open?.kind === 'rounds' && (
        <Sheet title="Rondas" onClose={() => setOpen(null)}><MatchRounds t={t} cricket={cricket} /></Sheet>
      )}

      {open?.kind === 'end' && onChange && (
        <Sheet title={winner === null ? 'Terminar este jogo?' : 'Sair deste jogo?'} onClose={() => setOpen(null)}>
          <p className="note">{winner === null ? 'O jogo não chegou ao fim e não fica no histórico.' : 'O jogo fica guardado no histórico.'}</p>
          <button className={winner === null ? 'primary danger' : 'primary'} onClick={() => onChange(null)}>{winner === null ? 'Terminar jogo' : 'Sair'}</button>
        </Sheet>
      )}
    </>
  )
}

function Hero({ name, score, thrower, onName, visit, ended, canFinish, moment, cricket }: {
  name: string; score: number; thrower: string | null; onName: (() => void) | null; visit: Visit; ended: string | null; canFinish: boolean; moment: Moment | null; cricket: boolean
}) {
  const rolling = useRolling(score)
  const thrown = visit.darts.length > 0
  const status = ended ? ended
    : thrower ? `${thrower}: ${thrown ? summary(visit, cricket) : 'a jogar'}`
    : cricket || visit.bust ? (thrown ? summary(visit, cricket) : 'A jogar')
    // The big number counts down, and is easy to take for what was just made.
    : thrown ? `por fazer, ${visit.points} nesta ronda` : 'por fazer'
  return (
    <div className="hero" data-bust={(visit.bust && !ended) || undefined}>
      <h1>{onName ? <button onClick={onName} aria-label={`${name}. Escolher quem aparece em grande`}><span>{name}</span><Chevron /></button> : name}</h1>
      <p className="score" key={moment?.kind ?? `score-${name}-${visit.bust}`} data-moment-score={moment ? true : undefined}>{moment ? moment.big : rolling}</p>
      <p className="status" aria-live="polite">
        {moment ? <strong>{moment.title}</strong> : <>{status}{canFinish && <span className="finish">Dá para fechar</span>}</>}
      </p>
    </div>
  )
}

function Standings({ t, onPlayer }: { t: Table; onPlayer: (i: number) => void }) {
  return (
    <ol className="standings">
      {t.players.map((p, i) => {
        const last = p.visits.filter((v) => v.darts.length > 0 && v !== t.current).at(-1)
        return (
          <li key={p.name}>
            <button data-current={i === t.current.player || undefined} onClick={() => onPlayer(i)}>
              <span className="name">{p.name}</span>
              <span className="last">{last ? last.darts.map(label).join('  ') : ''}</span>
              <b>{p.score}</b>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
