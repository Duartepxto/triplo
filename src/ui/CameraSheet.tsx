import { useEffect, useRef } from 'react'
import type { Camera, CameraState } from '../camera/useCamera'
import { Sheet } from './Sheet'

export const CAMERA_SAYS: Record<CameraState, string> = {
  off: 'Câmara desligada',
  starting: 'A ligar a câmara',
  searching: 'À procura do alvo',
  ready: 'À espera do dardo',
  blocked: 'Alguém à frente do alvo',
}

/** Only while developing: a film of a pretend garage instead of a real camera. */
export const pretend = import.meta.env.DEV ? async () => (await import('../lab/fakeCamera')).fakeCamera() : null

/** The live picture, with the edge of the board drawn over it once it is found. */
export function Viewfinder({ camera: { state, stream, outline } }: { camera: Camera }) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = video.current
    if (!el) return
    el.srcObject = stream
    if (stream) void el.play().catch(() => { /* It plays on the next touch. */ })
  }, [stream])
  if (!stream) return null
  return (
    <div className="viewfinder">
      <video ref={video} muted playsInline aria-label="Imagem da câmara" />
      {outline && (
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={outline.map((p) => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <p className="camera-state" data-state={state} aria-live="polite"><i />{state === 'ready' ? 'Alvo encontrado' : CAMERA_SAYS[state]}</p>
    </div>
  )
}

export function CameraSheet({ camera, onClose }: { camera: Camera; onClose: () => void }) {
  const { state, error } = camera
  return (
    <Sheet title="Câmara" onClose={onClose}>
      <Viewfinder camera={camera} />
      {error && <p className="note camera-error" role="alert">{error}</p>}
      <p className="note">
        {state === 'ready' ? 'Podes fechar e atirar. Deixa o telemóvel quieto; os dardos entram sozinhos e tirá-los do alvo passa a vez.'
          : 'Prende o telemóvel um pouco de lado, com o alvo inteiro na imagem. Começa com o alvo sem dardos.'}
        {' '}O vídeo fica neste aparelho e não é gravado.
      </p>
      <div className="camera-buttons">
        {state === 'off' ? (
          <>
            <button className="primary" onClick={() => camera.start()}>Ligar câmara</button>
            {pretend && <button className="secondary" onClick={() => camera.start(pretend)}>Usar vídeo simulado</button>}
          </>
        ) : (
          <>
            <button className="primary" onClick={onClose}>Voltar ao jogo</button>
            <button className="secondary" onClick={camera.stop}>Desligar câmara</button>
          </>
        )}
      </div>
    </Sheet>
  )
}
