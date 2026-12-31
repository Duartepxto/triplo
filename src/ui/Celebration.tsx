import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { celebrate, type MomentKind, type Shown } from '../game/moments'
import type { Match } from '../game/match'

/** The colour that floods the interface, and for how long. The common ones are short. */
const LOOK: Record<MomentKind, { flood: string; ms: number; parts: number }> = {
  nine: { flood: '#8a6100', ms: 5000, parts: 9 },
  fish: { flood: '#0a4f9e', ms: 4600, parts: 3 },
  finish: { flood: '#00685c', ms: 3600, parts: 3 },
  win: { flood: '#07703f', ms: 3000, parts: 1 },
  maximum: { flood: '#c4221a', ms: 4800, parts: 40 },
  hattrick: { flood: '#111112', ms: 3000, parts: 4 },
  shanghai: { flood: '#9c3b0c', ms: 3000, parts: 3 },
  horse: { flood: '#f2f2f4', ms: 3000, parts: 3 },
  bed: { flood: '#4a2fa8', ms: 2600, parts: 3 },
  ton60: { flood: '#9c1c52', ms: 3000, parts: 3 },
  ton40: { flood: '#a84e00', ms: 2600, parts: 22 },
  ton20: { flood: '#f2b51d', ms: 2100, parts: 6 },
  ton: { flood: '#e8d5a9', ms: 1800, parts: 4 },
  breakfast: { flood: '#000000', ms: 2200, parts: 1 },
}

/** Only for darts that have just been thrown: corrections and reloads stay quiet. */
export function useMoment(match: Match): Shown | null {
  const [shown, setShown] = useState<Shown | null>(null)
  const before = useRef(match.visits)
  const timer = useRef(0)

  useEffect(() => {
    const now = celebrate(before.current, match)
    before.current = match.visits
    if (now === 'keep') return
    clearTimeout(timer.current)
    setShown(now)
    if (!now) return
    const { kind } = now.moment
    if (kind !== 'breakfast') navigator.vibrate?.(kind === 'ton' ? 40 : kind === 'maximum' ? [70, 280, 70, 280, 70, 280, 400] : [40, 60, 40, 60, 120])
    timer.current = window.setTimeout(() => setShown(null), LOOK[kind].ms)
  }, [match])
  useEffect(() => () => clearTimeout(timer.current), [])

  const kind = shown?.moment.kind
  useEffect(() => {
    if (!kind) return
    const root = document.documentElement
    // The bar of the phone's browser takes the same colour.
    const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    root.dataset.moment = kind
    root.style.setProperty('--flood', LOOK[kind].flood)
    if (bar) bar.content = LOOK[kind].flood
    return () => {
      delete root.dataset.moment
      root.style.removeProperty('--flood')
      if (bar) bar.content = '#000000'
    }
  }, [kind])
  return shown
}

/** Moving shapes behind the score. `--x` and `--y` scatter them, always in the same way. How each one looks is in celebration.css. */
export function Celebration({ kind }: { kind: MomentKind }) {
  return (
    <>
      <div className="show" data-kind={kind} aria-hidden="true">
        {Array.from({ length: LOOK[kind].parts }, (_, i) => <i key={i} style={{ '--i': i, '--x': (i * 37 % 100) / 100, '--y': (i * 61 % 100) / 100 } as CSSProperties} />)}
      </div>
      {kind === 'fish' && (
        <svg className="fish" viewBox="0 0 120 60" aria-hidden="true">
          <path d="M4 30C22 6 62 2 88 26L114 8c-5 15-5 29 0 44L88 34C62 58 22 54 4 30Z" /><circle cx="27" cy="26" r="3" />
        </svg>
      )}
    </>
  )
}
