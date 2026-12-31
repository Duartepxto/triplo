import { useEffect, useRef, useState } from 'react'
import { useAwake } from '../ui/hooks'
import './lab.css'

/** #ecra: a pretend board that fills the screen of the laptop, to be filmed with the phone. */
export default function Screen() {
  useAwake()
  const canvas = useRef<HTMLCanvasElement>(null)
  const worker = useRef<Worker | null>(null)
  const [going, setGoing] = useState(false)
  const [thrown, setThrown] = useState<string[]>([])
  const [rounds, setRounds] = useState(0)

  useEffect(() => {
    const w = new Worker(new URL('./fakeCamera.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    let done = false
    w.onmessage = ({ data }: MessageEvent<{ frame?: ImageBitmap; truth?: string }>) => {
      if (data.truth === 'retirados') {
        done = true
        setRounds((n) => n + 1)
      } else if (data.truth) {
        const dart = data.truth
        setThrown((t) => (done ? [dart] : [...t, dart]))
        done = false
      }
      if (!data.frame) return
      canvas.current?.getContext('2d')?.drawImage(data.frame, 0, 0)
      data.frame.close()
    }
    w.postMessage({ kind: 'screen' })
    return () => w.terminate()
  }, [])

  const begin = () => {
    setGoing(true)
    worker.current?.postMessage({ kind: 'go' })
    void document.documentElement.requestFullscreen?.().catch(() => { /* It works in a window too. */ })
  }
  return (
    <main className="screen">
      <canvas ref={canvas} width={1280} height={960} aria-label="Alvo simulado" />
      <aside>
        {going ? (
          <>
            <p className="quiet">O que foi atirado{rounds > 0 && ` · ${rounds} ${rounds === 1 ? 'ronda feita' : 'rondas feitas'}`}</p>
            <ol>{[0, 1, 2].map((i) => <li key={i}>{thrown[i] ?? '–'}</li>)}</ol>
          </>
        ) : (
          <>
            <h1>Ensaio sem dardos</h1>
            <p className="quiet">Aponta o telemóvel de frente para este alvo, com o ecrã no brilho máximo. Quando ele disser "Alvo encontrado", começa.</p>
            <button className="primary" onClick={begin}>Começar a atirar</button>
          </>
        )}
      </aside>
    </main>
  )
}
