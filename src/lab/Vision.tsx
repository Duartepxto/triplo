import { useEffect, useRef, useState } from 'react'
import { useCamera } from '../camera/useCamera'
import { spoken } from '../game/dart'
import { CameraNote, pretend, Viewfinder } from '../ui/CameraSheet'
import { useAwake } from '../ui/hooks'
import { Back } from '../ui/icons'
import './lab.css'

const from = (deviceId: string) => () =>
  navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 960 } } })

/** #visao: the camera live with what the model recognises on top, and beside it what the model itself sees. */
export default function Vision() {
  useAwake()
  const camera = useCamera(false, true)
  const { state, error, stream, spots, view, took } = camera
  const [simulated, setSimulated] = useState(false)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const canvas = useRef<HTMLCanvasElement>(null)

  // The names of the cameras are only given once one was allowed.
  useEffect(() => {
    if (stream) void navigator.mediaDevices?.enumerateDevices().then((all) => setDevices(all.filter((d) => d.kind === 'videoinput' && d.deviceId)))
  }, [stream])
  useEffect(() => { if (view) canvas.current?.getContext('2d')?.putImageData(view.image, 0, 0) }, [view])

  const film = (source?: Parameters<typeof camera.start>[0], pretending = false) => {
    setSimulated(pretending)
    camera.start(source)
  }
  const using = stream?.getVideoTracks()[0]?.getSettings().deviceId ?? ''
  return (
    <main className="vision">
      <header className="lab-head">
        <a className="glass round" href="#" aria-label="Voltar ao jogo"><Back /></a>
        <h1>Visão</h1>
        {simulated && state !== 'off' && <span className="vision-tag">Vídeo simulado</span>}
        <div className="vision-buttons">
          {state !== 'off' && !simulated && devices.length > 1 && (
            <select aria-label="Câmara" value={using} onChange={(e) => film(from(e.target.value))}>
              {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Câmara ${i + 1}`}</option>)}
            </select>
          )}
          {state !== 'off' && <button className="secondary" onClick={camera.stop}>Desligar câmara</button>}
        </div>
      </header>

      <section className="vision-live">
        {state === 'off' ? (
          <div className="vision-off">
            <p>Liga a câmara e aponta-a ao alvo, sem dardos. O que o modelo reconhecer aparece por cima da imagem.</p>
            {error && <CameraNote camera={camera} />}
            <button className="primary" onClick={() => film()}>{error ? 'Tentar outra vez' : 'Ligar câmara'}</button>
            {pretend && <button className="secondary" onClick={() => film(pretend ?? undefined, true)}>Usar vídeo simulado</button>}
          </div>
        ) : <Viewfinder camera={camera} detail />}
      </section>

      <aside className="vision-side">
        <figure>
          <div className="vision-flat">
            <canvas ref={canvas} width={384} height={384} hidden={!view} role="img" aria-label="O alvo visto de frente" />
            {view?.at && <i style={{ left: `${view.at[0] * 100}%`, top: `${view.at[1] * 100}%` }} />}
          </div>
          <figcaption>O que o modelo vê: o alvo endireitado. A zona azul é onde encontrou o último dardo.</figcaption>
        </figure>
        <ol className="vision-darts" aria-live="polite">
          {[0, 1, 2].map((i) => {
            const s = spots[i]
            return (
              <li key={i} data-doubt={s?.doubt || undefined}>
                <span>{s ? spoken(s.dart) : <span className="quiet">Dardo {i + 1}</span>}</span>
                {s && <span className="quiet">{Math.round(s.sure * 100)}% de certeza</span>}
              </li>
            )
          })}
        </ol>
        {state !== 'off' && <CameraNote camera={{ ...camera, spots: spots.map((s) => ({ ...s, doubt: false })) }} />}
        <p className="note">{took > 0 && `Última leitura em ${(took / 1000).toFixed(2).replace('.', ',')} s. `}Nada é gravado nem sai deste aparelho.</p>
      </aside>
    </main>
  )
}
