import { useEffect, useRef, useState } from 'react'
import { label, type Dart } from '../game/dart'
import './lab.css'
import { LabHeader } from './LabHeader'
import type { Throw } from './throw.worker'

const same = (a: Dart, b: Dart) => a.n === b.n && (a.mult === b.mult || a.n === 0)

/** #modelo: throws a simulated dart and shows what the model makes of it. */
export default function Reaction() {
  const worker = useRef<Worker | null>(null)
  const photo = useRef<HTMLCanvasElement>(null)
  const flat = useRef<HTMLCanvasElement>(null)
  const [busy, setBusy] = useState(true)
  const [missing, setMissing] = useState(false)
  const [last, setLast] = useState<Throw | null>(null)
  const [tally, setTally] = useState({ right: 0, all: 0 })
  const [auto, setAuto] = useState(false)

  const shoot = () => {
    setBusy(true)
    worker.current?.postMessage(null)
  }

  useEffect(() => {
    const w = new Worker(new URL('./throw.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    w.onmessage = ({ data }: MessageEvent<Throw | null>) => {
      setBusy(false)
      setMissing(!data)
      if (!data) return
      setLast(data)
      setTally((t) => ({ right: t.right + (data.said && same(data.said.dart, data.truth.dart) ? 1 : 0), all: t.all + 1 }))
    }
    w.postMessage(null)
    return () => w.terminate()
  }, [])

  useEffect(() => {
    if (!auto || busy) return
    const id = setTimeout(shoot, 1800)
    return () => clearTimeout(id)
  }, [auto, busy, last])

  useEffect(() => {
    const c = photo.current?.getContext('2d')
    if (!last || !c) return
    c.canvas.width = last.photo.width
    c.canvas.height = last.photo.height
    c.putImageData(new ImageData(new Uint8ClampedArray(last.photo.data), last.photo.width, last.photo.height), 0, 0)
    if (last.mark) ring(c, last.mark[0], last.mark[1], 22, 5)

    const f = flat.current?.getContext('2d')
    if (!f) return
    const n = last.flat.size
    const image = new ImageData(n, n)
    for (let i = 0; i < n * n; i++) {
      // Dimmed, so what stands out is where the model is looking.
      const g = last.glow.data[Math.floor(Math.floor(i / n) * last.glow.size / n) * last.glow.size + Math.floor((i % n) * last.glow.size / n)] ?? 0
      const base = [0, 1, 2].map((ch) => (last.flat.data[ch * n * n + i] ?? 0) * 255 * 0.55)
      image.data.set([base[0]! * (1 - g) + 57 * g, base[1]! * (1 - g) + 135 * g, base[2]! * (1 - g) + 229 * g, 255], i * 4)
    }
    f.canvas.width = f.canvas.height = n
    f.putImageData(image, 0, 0)
    if (last.said) ring(f, (last.said.x / 460.8 + 0.5) * n, (last.said.y / 460.8 + 0.5) * n, 8, 2)
  }, [last])

  const ok = last?.said ? same(last.said.dart, last.truth.dart) : false
  return (
    <main className="lab">
      <LabHeader now="modelo" />
      {missing && <p className="note">Ainda não há modelo. Começa um treino primeiro.</p>}
      <section className="lab-verdict" aria-live="polite">
        <div>
          <p className="quiet">O modelo diz</p>
          <strong className="lab-big">{last ? (last.said ? label(last.said.dart) : 'Nada') : '…'}</strong>
        </div>
        <div>
          <p className="quiet">Era mesmo</p>
          <strong className="lab-big">{last ? label(last.truth.dart) : '…'}</strong>
        </div>
        {last && (
          <p className={ok ? 'lab-ok' : 'lab-bad'}>
            {ok ? '✓ Certo' : '✕ Errado'}
            {last.said && <span className="quiet"> a {Math.hypot(last.said.x - last.truth.x, last.said.y - last.truth.y).toFixed(1).replace('.', ',')} mm da ponta verdadeira</span>}
          </p>
        )}
      </section>
      <div className="lab-actions">
        <button className="primary" disabled={busy} onClick={shoot}>{busy ? 'A desenhar a fotografia…' : 'Atirar um dardo'}</button>
        <button className="secondary" aria-pressed={auto} onClick={() => setAuto(!auto)}>{auto ? 'Parar' : 'Atirar sem parar'}</button>
      </div>
      <div className="lab-pictures">
        <figure>
          <canvas ref={photo} width={1280} height={960} />
          <figcaption>A fotografia simulada, com a câmara a {last?.angle ?? 0} graus. O círculo azul é onde o modelo vê a ponta.</figcaption>
        </figure>
        <figure>
          <canvas ref={flat} width={384} height={384} />
          <figcaption>O que o modelo vê: o alvo endireitado. A zona azul é para onde está a olhar.</figcaption>
        </figure>
      </div>
      <p className="note">
        {tally.all > 0 && `${tally.right} de ${tally.all} certos desde que abriste a página. `}
        {last && `O modelo demorou ${(last.ms / 1000).toFixed(1).replace('.', ',')} s neste computador. `}
        Os dardos são todos simulados. A cada três muda a garagem, a luz e a posição do telemóvel.
      </p>
    </main>
  )
}

function ring(c: CanvasRenderingContext2D, x: number, y: number, r: number, width: number) {
  for (const [colour, w] of [['#000', width * 2], ['#3987e5', width]] as const) {
    c.strokeStyle = colour
    c.lineWidth = w
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.stroke()
  }
}
