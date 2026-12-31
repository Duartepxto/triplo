import { useState } from 'react'

interface Props {
  title: string
  points: { x: number; y: number }[]
  /** Top of the scale. The bottom is always zero. */
  top: number
  show: (y: number) => string
  picked: number
  onPick: (i: number) => void
  goal?: { y: number; name: string }
}

const W = 320
const H = 150
const L = 6
const B = 18

/** One measure over the minutes of training. Moving over it picks a moment for the whole page. */
export function Chart({ title, points, top, show, picked, onPick, goal }: Props) {
  const [over, setOver] = useState(false)
  const end = Math.max(1, points.at(-1)?.x ?? 1)
  const px = (x: number) => L + (x / end) * (W - 2 * L)
  const py = (y: number) => 16 + (1 - Math.min(1, y / top)) * (H - 16 - B)
  const at = points[picked]
  return (
    <figure className="chart">
      <figcaption>{title}<strong>{at ? show(at.y) : '…'}</strong></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${at ? show(at.y) : 'sem dados'}`}
        onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const x = ((((e.clientX - box.left) / box.width) * W - L) / (W - 2 * L)) * end
          let best = 0
          points.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs((points[best]?.x ?? 0) - x)) best = i })
          onPick(best)
        }}>
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line x1={L} x2={W - L} y1={py(k * top)} y2={py(k * top)} className="grid" />
            <text x={W - L} y={py(k * top) - 3} textAnchor="end">{show(k * top)}</text>
          </g>
        ))}
        {goal && (
          <g>
            <line x1={L} x2={W - L} y1={py(goal.y)} y2={py(goal.y)} className="goal" />
            <text x={L} y={py(goal.y) - 4}>{goal.name}</text>
          </g>
        )}
        <polyline points={points.map((p) => `${px(p.x)},${py(p.y)}`).join(' ')} className="line" />
        {at && over && <line x1={px(at.x)} x2={px(at.x)} y1={8} y2={H - B} className="cross" />}
        {at && <circle cx={px(at.x)} cy={py(at.y)} r={4.5} className="dot" />}
        <text x={L} y={H - 4}>0 min</text>
        <text x={W - L} y={H - 4} textAnchor="end">{end.toFixed(0)} min</text>
      </svg>
    </figure>
  )
}
