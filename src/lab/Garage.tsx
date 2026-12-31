import { useCallback, useEffect, useRef, useState } from 'react'
import { useCamera, type Proof } from '../camera/useCamera'
import { label, spoken, type Dart } from '../game/dart'
import { CameraNote, pretend, Viewfinder } from '../ui/CameraSheet'
import { useAwake } from '../ui/hooks'
import { Back } from '../ui/icons'
import { Keypad } from '../ui/Keypad'
import { Sheet } from '../ui/Sheet'
import { same, score, type Tour, type Tried } from './record'
import './lab.css'

type Draft = Omit<Tried, 'photo'> & { photo: Blob | null }
interface Round { before: Blob | null; darts: Draft[]; cleared: boolean }

const visit = () => new Date().toISOString().slice(0, 19).replace(/\D+/g, '-')
const send = async (name: string, body: Blob | string) => {
  const r = await fetch(`/guardar/${name}`, { method: 'POST', body, headers: { 'x-triplo': '1' } })
  if (!r.ok) throw new Error(String(r.status))
}

/** #garagem: throw real darts, say what was right, and keep the still pictures to learn from. */
export default function Garage() {
  useAwake()
  const camera = useCamera(true)
  const { listen, state, stream } = camera
  const [round, setRound] = useState<Round>({ before: null, darts: [], cleared: false })
  const [done, setDone] = useState<Tour[]>([])
  const [open, setOpen] = useState<number | null>(null)
  const [saving, setSaving] = useState<'no' | 'yes' | 'failed'>('no')
  const [simulated, setSimulated] = useState(false)
  const folder = useRef(visit())
  /** The latest empty board, for the round that comes next. */
  const empty = useRef<Blob | null>(null)
  const last = useRef<Blob | null>(null)

  useEffect(() => {
    listen((what, { photo, took }: Proof) => {
      last.current = photo ?? last.current
      if (what.kind === 'dart') {
        const said = { ...what.dart, x: what.x, y: what.y, doubt: what.doubt }
        // After the darts are out, the round only waits to be confirmed.
        setRound((r) => (r.cleared ? r : { ...r, darts: [...r.darts, { said, truth: what.dart, photo, took: Math.round(took) }] }))
      } else {
        empty.current = photo
        setRound((r) => (r.darts.length ? { ...r, cleared: r.cleared || what.kind === 'cleared' } : { ...r, before: photo }))
      }
    })
    return () => listen(null)
  }, [listen])

  const change = async (i: number, truth: Dart | null) => {
    setOpen(null)
    // What it did not see is what teaches the most.
    const photo = i >= round.darts.length && truth ? await camera.snap() : null
    setRound((r) => ({
      ...r,
      darts: i < r.darts.length
        ? r.darts.flatMap((d, k) => (k !== i ? [d] : !truth && !d.said ? [] : [{ ...d, truth }]))
        : truth ? [...r.darts, { said: null, truth, photo, took: 0 }] : r.darts,
    }))
  }

  const save = useCallback(async () => {
    setSaving('yes')
    const id = `ronda-${String(done.length + 1).padStart(3, '0')}`
    const video = stream?.getVideoTracks()[0]?.getSettings()
    const names = new Map<Blob, string>()
    const name = (b: Blob | null, as: string) => {
      if (!b) return null
      if (!names.has(b)) names.set(b, `${id}-${as}.png`)
      return names.get(b) ?? null
    }
    const tour: Tour = {
      simulated, device: navigator.userAgent, width: video?.width ?? 0, height: video?.height ?? 0,
      before: name(round.before, 'antes'), cleared: round.cleared,
      darts: round.darts.map((d, i) => ({ ...d, photo: name(d.photo, `dardo-${i + 1}`) })),
    }
    try {
      for (const [blob, file] of names) await send(`${folder.current}/${file}`, blob)
      await send(`${folder.current}/${id}.json`, JSON.stringify(tour, null, 2))
      setDone((d) => [...d, tour])
      setRound({ before: round.cleared ? empty.current : last.current, darts: [], cleared: false })
      setSaving('no')
    } catch {
      setSaving('failed')
    }
  }, [round, done.length, stream, simulated])

  const so = score(done)
  const slowest = Math.max(0, ...round.darts.map((d) => d.took), ...done.slice(-1).flatMap((t) => t.darts.map((d) => d.took)))
  return (
    <main className="lab garage">
      <header className="lab-head">
        <a className="glass round" href="#" aria-label="Voltar ao jogo"><Back /></a>
        <h1>Teste na garagem</h1>
      </header>

      <Viewfinder camera={camera} />
      <CameraNote camera={camera} />

      {state === 'off' ? (
        <>
          <p className="note">Atira três, confirma aqui a ronda e só depois tira os dardos. Fica guardada uma fotografia do alvo por dardo no computador, sem o que está à volta. Não é gravado vídeo.</p>
          <div className="camera-buttons">
            <button className="primary" onClick={() => { setSimulated(false); camera.start() }}>Ligar câmara</button>
            <button className="secondary" onClick={() => { setSimulated(true); camera.start() }}>Filmar o ensaio noutro ecrã</button>
            {pretend && <button className="secondary" onClick={() => { setSimulated(true); camera.start(pretend ?? undefined) }}>Usar vídeo simulado</button>}
          </div>
        </>
      ) : (
        <>
          <div className="slots garage-slots">
            {round.darts.map((d, i) => (
              <button key={i} className="slot" data-doubt={d.said?.doubt && d.truth && same(d.said, d.truth) || undefined} onClick={() => setOpen(i)}
                aria-label={`Dardo ${i + 1}: ${d.truth ? spoken(d.truth) : 'não era um dardo'}. Corrigir`}>
                <span>{d.truth ? label(d.truth) : 'Nada'}</span>
              </button>
            ))}
            {round.darts.length < 3 && <button className="slot garage-add" onClick={() => setOpen(round.darts.length)}>Não viu um</button>}
          </div>
          <button className="primary" disabled={!round.darts.length || saving === 'yes'} onClick={() => void save()}>
            {saving === 'yes' ? 'A guardar' : saving === 'failed' ? 'Tentar guardar outra vez' : 'Está certo, guardar ronda'}
          </button>
          <p className="note" role="status">
            {saving === 'failed' ? 'Não consegui guardar no computador. Confirma que ele está ligado e na mesma rede.'
              : round.cleared ? 'Os dardos já saíram do alvo. Guarda esta ronda antes de atirar outra vez.'
                : 'Toca num dardo para o corrigir.'}
          </p>
          <p className="garage-score">
            <strong>{so.right} de {so.real}</strong> certos em {done.length} {done.length === 1 ? 'ronda' : 'rondas'}
            <span className="quiet">{so.missed} não vistos, {so.invented} inventados{slowest > 0 && `, leitura até ${(slowest / 1000).toFixed(1).replace('.', ',')} s`}{simulated && ', simulado'}</span>
          </p>
          <button className="secondary" onClick={camera.stop}>Desligar câmara</button>
        </>
      )}

      {open !== null && (
        <Sheet title={open < round.darts.length ? `O que foi o dardo ${open + 1}?` : 'Que dardo faltou?'} onClose={() => setOpen(null)}>
          {open < round.darts.length && <button className="secondary confirm" onClick={() => void change(open, null)}>Não havia dardo nenhum</button>}
          <Keypad mode={501} onDart={(d) => void change(open, d)} />
        </Sheet>
      )}
    </main>
  )
}
