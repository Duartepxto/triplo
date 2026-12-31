import { useEffect, useState } from 'react'
import type { Camera, CameraState } from '../camera/useCamera'
import { CAMERA_SAYS, CameraNote, Viewfinder } from '../ui/CameraSheet'
import { Back } from '../ui/icons'
import type { Stills } from './stills.worker'
import './lab.css'

type Pose = { title: string; when: string; state: CameraState; picture?: keyof Stills; darts?: number; doubt?: boolean; advice?: Camera['advice']; error?: string }
const POSES: Pose[] = [
  { title: 'A ligar', when: 'Logo depois de tocares em "Ligar câmara".', state: 'starting' },
  { title: 'À procura', when: 'Ainda não encontrou o alvo.', state: 'searching', picture: 'far' },
  { title: 'Tudo bem', when: 'Encontrou o alvo e podes atirar.', state: 'ready', picture: 'empty', darts: 0 },
  { title: 'A ler', when: 'Viu algo novo e está a perceber o quê.', state: 'reading', picture: 'good', darts: 2 },
  { title: 'Ronda completa', when: 'Cada dardo fica marcado onde a câmara o viu.', state: 'ready', picture: 'good', darts: 3 },
  { title: 'Com dúvida', when: 'Contou o dardo, mas pede que confirmes.', state: 'ready', picture: 'good', darts: 3, doubt: true },
  { title: 'Tapado', when: 'Alguém está a tirar os dardos ou a passar.', state: 'blocked', picture: 'arm', darts: 3 },
  { title: 'Escuro', when: 'Falta luz e não encontra o alvo.', state: 'searching', picture: 'dark', advice: 'dark' },
  { title: 'Longe', when: 'Encontrou o alvo, mas vê-o pequeno.', state: 'ready', picture: 'far', darts: 0, advice: 'far' },
  { title: 'Câmara bloqueada', when: 'O navegador não deu autorização.', state: 'off', error: 'A câmara está bloqueada. Autoriza-a nas definições do navegador e tenta outra vez.' },
]
const nothing = () => {}

/** #camara: every screen of the camera side by side, with simulated pictures. */
export default function CameraGallery() {
  const [stills, setStills] = useState<Stills | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    const w = new Worker(new URL('./stills.worker.ts', import.meta.url), { type: 'module' })
    let made: string[] = []
    w.onmessage = ({ data }: MessageEvent<Stills>) => {
      const list = Object.entries(data).map(([k, s]) => [k, URL.createObjectURL(s.image)] as const)
      made = list.map(([, u]) => u)
      setUrls(Object.fromEntries(list))
      setStills(data)
      w.terminate()
    }
    return () => {
      w.terminate()
      made.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [])

  return (
    <main className="lab">
      <header className="lab-head"><a className="glass round" href="#" aria-label="Voltar ao jogo"><Back /></a><h1>Estados da câmara</h1></header>
      <p className="note">Imagens simuladas.{!stills && ' A desenhar.'}</p>
      <div className="poses">
        {POSES.map((p) => {
          const still = p.picture && stills?.[p.picture]
          const camera: Camera = {
            state: p.state, error: p.error ?? null, stream: null, wires: [], view: null, took: 0, advice: p.advice ?? null,
            outline: still && p.state !== 'searching' ? still.outline : null,
            spots: still ? still.spots.slice(0, p.darts ?? 0).map((s, i) => ({ ...s, sure: 1, doubt: !!p.doubt && i === 2 })) : [],
            start: nothing, stop: nothing, listen: nothing, snap: async () => null,
          }
          return (
            <section key={p.title} className="pose">
              <h2>{p.title}</h2>
              <p className="note">{p.when}</p>
              {(still || !p.picture) && <Viewfinder camera={camera} still={p.picture && urls[p.picture]} />}
              <CameraNote camera={camera} />
              <div className={p.state === 'ready' && p.darts === 3 ? 'primary camera-state pose-pass' : 'secondary camera-state'} data-state={p.error ? 'failed' : p.state}><i />{p.error ? 'A câmara parou. Ver porquê' : p.state === 'ready' ? (p.darts === 3 ? 'Tira os dardos, ou toca para passar' : `À espera do ${(p.darts ?? 0) + 1}.º dardo`) : CAMERA_SAYS[p.state]}</div>
            </section>
          )
        })}
      </div>
    </main>
  )
}
