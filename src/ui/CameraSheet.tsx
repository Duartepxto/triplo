import { useEffect, useRef, type CSSProperties } from 'react'
import type { Camera, CameraState } from '../camera/useCamera'
import { label } from '../game/dart'
import type { Advice } from '../vision/advice'
import { Sheet } from './Sheet'

export const CAMERA_SAYS: Record<CameraState, string> = {
  off: 'Câmara desligada',
  starting: 'A ligar a câmara',
  searching: 'À procura do alvo',
  ready: 'À espera do dardo',
  reading: 'A ler o dardo',
  blocked: 'Alguém à frente do alvo',
}

const ADVICE: Record<Advice, string> = {
  dark: 'Está escuro. Acende uma luz virada para o alvo.',
  cut: 'O alvo está cortado. Afasta o telemóvel ou centra o alvo.',
  far: 'O alvo está longe. Aproxima o telemóvel.',
  front: 'Está muito de frente. Põe o telemóvel um pouco mais para o lado.',
  steep: 'Está muito de lado. Põe o telemóvel mais de frente.',
}

/** What to do now, in one or two sentences. */
function nextStep({ state, advice, error, spots }: Camera): string {
  if (state === 'off') return error ? '' : 'Prende o telemóvel um pouco ao lado do alvo, com o alvo inteiro na imagem e sem dardos.'
  if (state === 'starting') return 'Se aparecer um pedido, autoriza a câmara.'
  if (state === 'searching') return advice ? ADVICE[advice] : 'Mostra o alvo inteiro, sem dardos e sem ninguém à frente.'
  if (state === 'blocked') return 'Assim que o alvo ficar à vista, continua sozinho.'
  if (state === 'reading') return 'Só um instante.'
  if (spots.some((s) => s.doubt)) return 'Não tenho a certeza do dardo com "?". Toca nele, no marcador, para confirmar.'
  if (spots.length >= 3) return 'Ronda completa. Tira os dardos do alvo para passar a vez.'
  return advice ? `Já dá para jogar, mas pode ver melhor. ${ADVICE[advice]}` : 'Tudo pronto. Atira: os dardos entram sozinhos, e tirá-los do alvo passa a vez.'
}

/** Only while developing: a film of a pretend garage instead of a real camera. */
export const pretend = import.meta.env.DEV ? async () => (await import('../lab/fakeCamera')).fakeCamera() : null

/** The live picture, with what the camera understood drawn over it. `still` stands in for the video in the gallery. */
export function Viewfinder({ camera, still, detail = false }: { camera: Camera; still?: string; detail?: boolean }) {
  const { state, stream, outline, wires, spots } = camera
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = video.current
    if (!el) return
    el.srcObject = stream
    if (stream) void el.play().catch(() => { /* It plays on the next touch. */ })
  }, [stream])
  if (!stream && !still) return state === 'starting' ? <div className="viewfinder" data-state={state}><div className="viewfinder-wait" /></div> : null
  return (
    <div className="viewfinder" data-state={state}>
      {still ? <img src={still} alt="Imagem da câmara" /> : <video ref={video} muted playsInline aria-label="Imagem da câmara" />}
      {outline ? (
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          {detail && wires.map((line, i) => <polyline key={i} points={line.map((p) => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />)}
          <polygon key={outline[0]?.join()} pathLength={1} points={outline.map((p) => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />
        </svg>
      ) : <div className="viewfinder-aim" aria-hidden="true" />}
      {outline && spots.map((s, i) => (
        <span key={i} className="viewfinder-dart" data-doubt={s.doubt || undefined} data-left={s.at[0] > 0.7 || undefined} style={{ '--row': i % 3, left: `${s.at[0] * 100}%`, top: `${s.at[1] * 100}%` } as CSSProperties}>
          <b>{label(s.dart)}{s.doubt && '?'}{detail && <small>{Math.round(s.sure * 100)}%</small>}</b>
        </span>
      ))}
      <p className="camera-state" data-state={state} aria-live="polite"><i />{state !== 'ready' || (spots.length > 0 && spots.length < 3) ? CAMERA_SAYS[state] : spots.length ? 'Ronda completa' : 'Alvo encontrado'}</p>
    </div>
  )
}

/** What is going on and what to do about it, below the picture. */
export function CameraNote({ camera }: { camera: Camera }) {
  const text = nextStep(camera)
  return (
    <>
      {camera.error && <p className="note camera-error" role="alert">{camera.error}</p>}
      {text && <p className="note camera-note" data-advice={camera.advice && text.endsWith(ADVICE[camera.advice]) ? true : undefined}>{text}</p>}
    </>
  )
}

export function CameraSheet({ camera, onClose }: { camera: Camera; onClose: () => void }) {
  const { state, error } = camera
  return (
    <Sheet title="Câmara" onClose={onClose}>
      <Viewfinder camera={camera} />
      <CameraNote camera={camera} />
      <div className="camera-buttons">
        {state === 'off' ? (
          <>
            <button className="primary" onClick={() => camera.start()}>{error ? 'Tentar outra vez' : 'Ligar câmara'}</button>
            {pretend && <button className="secondary" onClick={() => camera.start(pretend ?? undefined)}>Usar vídeo simulado</button>}
          </>
        ) : (
          <>
            <button className="primary" onClick={onClose}>Voltar ao jogo</button>
            <button className="secondary" onClick={camera.stop}>Desligar câmara</button>
          </>
        )}
      </div>
      <p className="note camera-private">O vídeo não é gravado nem sai deste aparelho.</p>
    </Sheet>
  )
}
