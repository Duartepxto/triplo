import { lazy, Suspense, useEffect, useState } from 'react'
import { useCamera } from './camera/useCamera'
import { useMatches } from './store'
import { Play } from './ui/Play'
import { Setup } from './ui/Setup'

/** Every animation, one button each. Only while developing. */
const Gallery = import.meta.env.DEV ? lazy(() => import('./ui/Gallery')) : null
/** Watching the model learn, and trying it. Also only while developing. */
const Training = import.meta.env.DEV ? lazy(() => import('./lab/Training')) : null
const Reaction = import.meta.env.DEV ? lazy(() => import('./lab/Reaction')) : null
/** Throwing real darts and keeping what the camera saw. */
const CameraGallery = import.meta.env.DEV ? lazy(() => import('./lab/CameraGallery')) : null
/** A pretend board on this screen, for the phone to film. */
const Screen = import.meta.env.DEV ? lazy(() => import('./lab/Screen')) : null
/** The camera live, with everything the model recognises. */
const Vision = lazy(() => import('./lab/Vision'))
const Garage = import.meta.env.DEV ? lazy(() => import('./lab/Garage')) : null

export function App() {
  const { match, history, save, forget } = useMatches()
  const camera = useCamera()
  const { stop } = camera
  const [hash, setHash] = useState(location.hash)

  useEffect(() => {
    const onHash = () => setHash(location.hash)
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  // Out of the match, the camera goes off too.
  useEffect(() => { if (!match) stop() }, [match, stop])

  if (Gallery && hash === '#animacoes') return <Suspense><Gallery /></Suspense>
  if (Training && hash === '#treino') return <Suspense><Training /></Suspense>
  if (Reaction && hash === '#modelo') return <Suspense><Reaction /></Suspense>
  if (hash === '#visao') return <Suspense><Vision /></Suspense>
  if (Garage && hash === '#garagem') return <Suspense><Garage /></Suspense>
  if (CameraGallery && hash === '#camara') return <Suspense><CameraGallery /></Suspense>
  if (Screen && hash === '#ecra') return <Suspense><Screen /></Suspense>
  const watch = hash === '#ver'
  if (match) return <Play key={match.startedAt} match={match} onChange={watch ? null : save} camera={watch ? null : camera} />
  if (watch) {
    return (
      <main className="empty">
        <h1>Ainda não há jogo</h1>
        <p>Quando começar, aparece aqui.</p>
      </main>
    )
  }
  return <Setup history={history} onForget={forget} onStart={save} />
}
