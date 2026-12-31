import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { momentOf, type Moment, type MomentKind } from '../game/moments'
import type { Config, Table } from '../game/match'

/** The colour that floods the interface, and for how long. The common ones are short. */
const LOOK: Record<MomentKind, { flood: string; ms: number; parts: number }> = {
  nine: { flood: '#8a6100', ms: 5000, parts: 9 },
  fish: { flood: '#0a4f9e', ms: 4600, parts: 3 },
  finish: { flood: '#00685c', ms: 3600, parts: 3 },
  win: { flood: '#07703f', ms: 3000, parts: 1 },
  maximum: { flood: '#c4221a', ms: 3200, parts: 3 },
  hattrick: { flood: '#111112', ms: 3000, parts: 4 },
  shanghai: { flood: '#9c3b0c', ms: 3000, parts: 3 },
  horse: { flood: '#f2f2f4', ms: 3000, parts: 3 },
  bed: { flood: '#4a2fa8', ms: 2600, parts: 3 },
  ton40: { flood: '#a84e00', ms: 2200, parts: 1 },
  ton: { flood: '#e8d5a9', ms: 1700, parts: 1 },
  breakfast: { flood: '#000000', ms: 2200, parts: 1 },
}

/** Only for a dart that has just been thrown: corrections and reloads stay quiet. */
export function useMoment(t: Table, config: Config): Moment | null {
  const [moment, setMoment] = useState<Moment | null>(null)
  const count = t.players.reduce((n, p) => n + p.visits.reduce((m, v) => m + v.darts.length, 0), 0)
  const before = useRef(count)
  const found = momentOf(t, config)
  const key = found ? `${found.kind} ${found.big}` : ''
  const latest = useRef(found)
  latest.current = found

  useEffect(() => {
    const thrown = count === before.current + 1
    before.current = count
    const now = thrown ? latest.current : null
    setMoment(now)
    if (!now) return
    if (now.kind !== 'breakfast') navigator.vibrate?.(now.kind === 'ton' ? 40 : [40, 60, 40, 60, 120])
    const timer = setTimeout(() => setMoment(null), LOOK[now.kind].ms)
    return () => clearTimeout(timer)
  }, [count, key])

  const kind = moment?.kind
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
  return moment
}

/** Moving shapes behind the score. How each one looks is in celebration.css. */
export function Celebration({ kind }: { kind: MomentKind }) {
  return (
    <>
      <div className="show" data-kind={kind} aria-hidden="true">
        {Array.from({ length: LOOK[kind].parts }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}
      </div>
      {kind === 'fish' && (
        <svg className="fish" viewBox="0 0 120 60" aria-hidden="true">
          <path d="M4 30C22 6 62 2 88 26L114 8c-5 15-5 29 0 44L88 34C62 58 22 54 4 30Z" /><circle cx="27" cy="26" r="3" />
        </svg>
      )}
    </>
  )
}
