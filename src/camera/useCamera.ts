import { useCallback, useEffect, useRef, useState } from 'react'
import type { Advice } from '../vision/advice'
import type { Happening, Watching } from '../vision/watcher'
import type { Dart } from '../game/dart'
import type { FromWatcher, ToWatcher, View } from './watch.worker'

export type CameraState = 'off' | 'starting' | Watching
export type Seeing = Extract<Happening, { kind: 'dart' | 'cleared' }>

/** Only for the garage test: the picture it was read from, and how long the reading took. */
export interface Proof { photo: Blob | null; took: number }

/** A dart as the camera saw it, over the video, from 0 to 1 each way. */
export interface Spot { at: [number, number]; dart: Dart; doubt: boolean; sure: number }

export interface Camera {
  state: CameraState
  error: string | null
  stream: MediaStream | null
  /** The edge of the board over the video, from 0 to 1 each way. */
  outline: [number, number][] | null
  /** Every wire of the board, in the same way. */
  wires: [number, number][][]
  /** What the model saw the last time it looked. Only when asked to explain itself. */
  view: View | null
  /** How long the last reading took, in milliseconds. */
  took: number
  /** The darts seen since the board was last empty. */
  spots: Spot[]
  advice: Advice | null
  start: (source?: () => Promise<MediaStream>) => void
  stop: () => void
  /** A still of the board as it is now. Only when pictures are kept. */
  snap: () => Promise<Blob | null>
  /** Who gets told about darts. Only one at a time: the match on the screen. */
  listen: (f: ((what: Seeing | { kind: 'board' }, proof: Proof) => void) | null) => void
}

/** Sides no longer than this: more pixels only make it slower. */
const LONGEST = 1280
const EVERY = 110

const phone = async () => {
  if (!navigator.mediaDevices) throw new Error('insecure')
  return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } } })
}

function explain(e: unknown): string {
  const name = e instanceof Error ? (e.message === 'insecure' ? 'insecure' : e.name) : ''
  if (name === 'insecure') return 'O navegador só deixa usar a câmara num endereço seguro (HTTPS).'
  if (name === 'NotAllowedError') return 'A câmara está bloqueada. Autoriza-a nas definições e tenta outra vez.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Não encontrei nenhuma câmara neste aparelho.'
  if (name === 'NotReadableError') return 'A câmara está a ser usada por outra aplicação. Fecha-a e tenta outra vez.'
  return 'Não consegui ligar a câmara. Tenta outra vez.'
}

/** Turns a camera into darts. The video never leaves this device and is not kept. */
export function useCamera(keep = false, showing = false): Camera {
  const [state, setState] = useState<CameraState>('off')
  const [error, setError] = useState<string | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [outline, setOutline] = useState<Camera['outline']>(null)
  const [wires, setWires] = useState<Camera['wires']>([])
  const [view, setView] = useState<View | null>(null)
  const [took, setTook] = useState(0)
  const [spots, setSpots] = useState<Spot[]>([])
  const [advice, setAdvice] = useState<Advice | null>(null)
  /** From the moment it starts reading until the answer comes. */
  const [reading, setReading] = useState(false)
  const listener = useRef<Parameters<Camera['listen']>[0]>(null)
  const wanted = useRef<((b: Blob | null) => void) | null>(null)
  const end = useRef<(() => void) | null>(null)

  const clean = useCallback(() => {
    setOutline(null)
    setWires([])
    setView(null)
    setTook(0)
    setSpots([])
    setAdvice(null)
    setReading(false)
  }, [])

  const stop = useCallback(() => {
    end.current?.()
    end.current = null
    wanted.current?.(null)
    wanted.current = null
    setState('off')
    setStream(null)
    clean()
  }, [clean])

  const start = useCallback((source: () => Promise<MediaStream> = phone) => {
    end.current?.()
    let over = false
    let timer = 0
    let video: MediaStream | null = null
    const worker = new Worker(new URL('./watch.worker.ts', import.meta.url), { type: 'module' })
    const el = document.createElement('video')
    el.muted = true
    el.playsInline = true
    end.current = () => {
      over = true
      clearInterval(timer)
      worker.terminate()
      el.srcObject = null
      video?.getTracks().forEach((t) => t.stop())
    }
    const fail = (text: string) => {
      stop()
      setError(text)
    }
    setError(null)
    clean()
    setState('starting')

    let busy = true
    let slowest = 0
    let snapping = false
    worker.onmessage = ({ data }: MessageEvent<FromWatcher>) => {
      if (over) return
      if (data.kind === 'failed') return fail('Não consegui carregar o modelo que vê os dardos. Verifica a ligação e tenta outra vez.')
      if (data.kind === 'reading') return setReading(true)
      busy = false
      if (data.kind === 'loaded') return
      setReading(false)
      setAdvice(data.advice)
      if (data.view) {
        setView(data.view)
        setTook(data.took)
      }
      setState((s) => (s === 'starting' ? 'searching' : s))
      if (snapping) {
        snapping = false
        wanted.current?.(data.photo)
        wanted.current = null
      }
      slowest = Math.max(slowest, data.took)
      const proof = { photo: data.photo, took: slowest }
      if (data.happenings.some((h) => h.kind !== 'state')) slowest = 0
      for (const h of data.happenings) {
        if (h.kind === 'state') {
          setState(h.state)
          if (h.state === 'searching') setOutline(null)
        } else if (h.kind === 'board') {
          // The phone moved: the marks on the video are in the wrong place now.
          setSpots([])
          setOutline(h.outline.map(([x, y]) => [x / data.width, y / data.height]))
          setWires(h.wires.map((line) => line.map(([x, y]) => [x / data.width, y / data.height])))
          listener.current?.({ kind: 'board' }, proof)
        } else {
          if (h.kind === 'cleared') setSpots([])
          else setSpots((old) => [...old, { at: [h.pixel[0] / data.width, h.pixel[1] / data.height], dart: h.dart, doubt: h.doubt, sure: h.sure }])
          listener.current?.(h, proof)
        }
      }
    }
    worker.onerror = () => { if (!over) fail('Não consegui carregar o modelo que vê os dardos. Tenta outra vez.') }

    source().then(async (got) => {
      if (over) return got.getTracks().forEach((t) => t.stop())
      video = got
      got.getVideoTracks()[0]?.addEventListener('ended', () => { if (!over) fail('A câmara desligou-se.') })
      setStream(got)
      el.srcObject = got
      await el.play()
      timer = window.setInterval(async () => {
        if (busy || !el.videoWidth) return
        busy = true
        const k = Math.min(1, LONGEST / Math.max(el.videoWidth, el.videoHeight))
        try {
          const time = performance.now()
          const frame = await createImageBitmap(el, { resizeWidth: Math.round(el.videoWidth * k), resizeHeight: Math.round(el.videoHeight * k) })
          if (over) frame.close()
          else {
            snapping = wanted.current !== null
            worker.postMessage({ frame, time, keep, snap: snapping, explain: showing } satisfies ToWatcher, [frame])
          }
        } catch {
          // No picture at this very moment. The next one will do.
          busy = false
        }
      }, EVERY)
    }).catch((e: unknown) => { if (!over) fail(explain(e)) })
  }, [stop, clean, keep, showing])

  useEffect(() => () => end.current?.(), [])
  const listen = useCallback<Camera['listen']>((f) => { listener.current = f }, [])
  const snap = useCallback(() => new Promise<Blob | null>((done) => {
    wanted.current?.(null)
    wanted.current = end.current ? done : null
    if (!end.current) done(null)
  }), [])
  return { state: reading && state !== 'off' ? 'reading' : state, spots, advice, error, stream, outline, wires, view, took, start, stop, listen, snap }
}
