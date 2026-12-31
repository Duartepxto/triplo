/** A camera that films a simulated garage. To the game it is a camera like any other. */
export async function fakeCamera(): Promise<MediaStream> {
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 960
  const c = canvas.getContext('2d')
  const stream = canvas.captureStream(10)
  const worker = new Worker(new URL('./fakeCamera.worker.ts', import.meta.url), { type: 'module' })
  await new Promise<void>((ready) => {
    worker.onmessage = ({ data }: MessageEvent<{ frame?: ImageBitmap; truth?: string }>) => {
      if (data.truth) console.info(`vídeo simulado: ${data.truth}`)
      if (!data.frame) return
      if (stream.getTracks().every((t) => t.readyState === 'ended')) return worker.terminate()
      c?.drawImage(data.frame, 0, 0)
      data.frame.close()
      ready()
    }
    worker.postMessage({ kind: 'camera' })
  })
  return stream
}
