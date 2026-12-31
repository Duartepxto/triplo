import { useEffect, useState } from 'react'
import { Chart } from './Chart'
import './lab.css'
import { LabHeader } from './LabHeader'

interface Spot { x: number; y: number; label: string }
interface Check {
  minute: number; seen: number; loss: number | null; right: number; median: number; p90: number
  /** Eight little pictures side by side: where the model was looking in each example. */
  glow: string
  found: (Spot & { sure: number })[]
}
interface Status { state: string; minutes: number; throws: number; tests: number; weights: number; size: number; mm: number; truth: Spot[]; checks: Check[] }

const RUN = '/treino/dados/corrida'
const comma = (n: number, digits = 0) => n.toFixed(digits).replace('.', ',')

/** #treino: follows a training as it happens, and lets you go back to any moment of it. */
export default function Training() {
  const [status, setStatus] = useState<Status | null>(null)
  const [chosen, setChosen] = useState<number | null>(null)

  useEffect(() => {
    let on = true
    const read = async () => {
      try {
        const r = await fetch(`${RUN}/estado.json`, { cache: 'no-store' })
        if (on && r.headers.get('content-type')?.includes('json')) setStatus((await r.json()) as Status)
      } catch { /* No training yet, or the file is being replaced. The next read gets it. */ }
    }
    void read()
    const id = setInterval(read, 3000)
    return () => {
      on = false
      clearInterval(id)
    }
  }, [])

  const newest = (status?.checks.length ?? 1) - 1
  const i = Math.min(chosen ?? newest, newest)
  const now = status?.checks[i]
  if (!status || !now) return <main className="lab"><LabHeader now="treino" /><p className="note">As imagens de treino ainda estão a ser geradas. Quando o treino começar, aparece aqui sozinho.</p></main>
  const live = status.state !== 'acabou'
  const pick = (k: number) => setChosen(k >= newest ? null : k)
  const width = status.size * status.mm

  return (
    <main className="lab">
      <LabHeader now="treino" />
      <section className="lab-top">
        <strong className="lab-hero">{comma(now.right * 100)}%</strong>
        <div>
          <p>pontuações certas em {status.tests} lançamentos simulados que o modelo nunca treinou</p>
          <p className="quiet">
            {live ? <><i className="pulse" /> A treinar: {comma(status.checks[newest]?.minute ?? 0)} de {comma(status.minutes)} min</> : `Treino acabado, ${comma(status.minutes)} min`}
            {' · '}já viu {now.seen.toLocaleString('pt-PT')} lançamentos
          </p>
        </div>
      </section>
      <div className="charts">
        <Chart title="Pontuações certas" points={status.checks.map((c) => ({ x: c.minute, y: c.right * 100 }))} top={100} show={(y) => `${comma(y)}%`} picked={i} onPick={pick} goal={{ y: 82, name: 'regras à mão: 82%' }} />
        <Chart title="Erro típico da ponta" points={status.checks.map((c) => ({ x: c.minute, y: c.median }))} top={20} show={(y) => `${comma(y, 1)} mm`} picked={i} onPick={pick} />
        <Chart title="9 em cada 10 até" points={status.checks.map((c) => ({ x: c.minute, y: c.p90 }))} top={60} show={(y) => `${comma(y, 1)} mm`} picked={i} onPick={pick} />
      </div>
      <label className="scrub">
        <span>{chosen === null ? 'Agora' : `Aos ${comma(now.minute, 1)} min`}</span>
        <input type="range" min={0} max={newest} value={i} onChange={(e) => pick(Number(e.target.value))} aria-label="Momento do treino" />
      </label>
      <h2>Os mesmos oito lançamentos</h2>
      <p className="note"><i className="key-true" /> onde a ponta está mesmo <i className="key-said" /> onde o modelo a vê. O brilho é para onde está a olhar. Arrasta a barra para o veres a aprender.</p>
      <ol className="throws">
        {status.truth.map((t, k) => {
          const f = now.found[k]
          if (!f) return null
          const blind = f.sure < 0.4
          const ok = !blind && f.label === t.label
          const place = (s: Spot) => ({ left: `${(s.x / width + 0.5) * 100}%`, top: `${(s.y / width + 0.5) * 100}%` })
          return (
            <li key={k}>
              <div className="throw">
                <img src={`${RUN}/lance${k}.jpg`} alt="" />
                <span className="glow" style={{ maskImage: `url(data:image/png;base64,${now.glow})`, maskPosition: `${(k / 7) * 100}% 0` }} />
                <i className="mark-true" style={place(t)} />
                {!blind && <i className="mark-said" style={place(f)} />}
              </div>
              <p className={ok ? 'lab-ok' : 'lab-bad'}>{ok ? '✓' : '✕'} {blind ? 'Não vê nada' : f.label}<span className="quiet"> era {t.label}</span></p>
            </li>
          )
        })}
      </ol>
      <details>
        <summary>Tabela com todos os momentos</summary>
        <table>
          <thead><tr><th>Minuto</th><th>Certas</th><th>Erro típico</th><th>9 em 10 até</th></tr></thead>
          <tbody>{status.checks.map((c) => <tr key={c.minute}><td>{comma(c.minute, 1)}</td><td>{comma(c.right * 100, 1)}%</td><td>{comma(c.median, 1)} mm</td><td>{comma(c.p90, 1)} mm</td></tr>)}</tbody>
        </table>
      </details>
    </main>
  )
}
