import { memo } from 'react'
import { R } from '../game/board'
import { NAME } from '../name'
import { BOARD_ORDER, ringColour, spoken, type Dart } from '../game/dart'

const point = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
}
const wedge = (i: number, a: number, b: number) => {
  const from = i * 18 - 9
  const to = from + 18
  return `M${point(a, from)}L${point(b, from)}A${b} ${b} 0 0 1 ${point(b, to)}L${point(a, to)}A${a} ${a} 0 0 0 ${point(a, from)}Z`
}

const circle = (r: number) => `M0 ${-r}A${r} ${r} 0 1 1 0 ${r}A${r} ${r} 0 1 1 0 ${-r}Z`
const ring = (a: number, b: number) => circle(a) + circle(b)

/** Where the dart scored. The exact spot is a small dot on top, when the camera saw it. */
function Bed({ dart, className }: { dart: Dart; className: string }) {
  if (dart.n === 0) return null
  if (dart.n === 25) {
    return dart.mult === 2 ? (
      <circle r={R.bull} className={className} data-ring="red" />
    ) : (
<path d={ring(R.bull, R.outer)} fillRule="evenodd" className={className} data-ring="green" />
    )
  }
  const i = BOARD_ORDER.findIndex((n) => n === dart.n)
  const parts: [number, number][] =
    dart.mult === 3 ? [[R.trebleIn, R.trebleOut]]
    : dart.mult === 2 ? [[R.doubleIn, R.doubleOut]]
    : [[R.outer, R.trebleIn], [R.trebleOut, R.doubleIn]]
  return (
    <path
      d={parts.map(([a, b]) => wedge(i, a, b)).join('')}
      className={className}
      data-ring={dart.mult > 1 ? ringColour(dart.n) : i % 2 ? 'cream' : 'black'}
    />
  )
}

const WIRES = [R.bull, R.outer, R.trebleIn, R.trebleOut, R.doubleIn, R.doubleOut]
const SPOKES = BOARD_ORDER.map((_, i) => `M${point(R.outer, i * 18 + 9)}L${point(R.doubleOut + 5, i * 18 + 9)}`).join('')

const Wires = () => (
  <>
    {WIRES.map((r) => <circle key={r} r={r} />)}
    <path d={SPOKES} />
  </>
)

/** Everything that never changes: sisal, steel and the name on the surround. */
const Face = memo(function Face() {
  return (
    <>
      <circle r={R.rim} fill="url(#surround)" />
      <circle r={R.rim - 1.5} className="rim" />
      <path id="brand-arc" d="M-150 -146A209.3 209.3 0 0 1 150 -146" fill="none" />
      <text className="brand"><textPath href="#brand-arc" startOffset="50%">{NAME.toUpperCase()}</textPath></text>
      {BOARD_ORDER.map((n, i) => (
        <g key={n} className={i % 2 ? 'cream' : 'black'}>
          <path d={wedge(i, R.outer, R.trebleIn) + wedge(i, R.trebleOut, R.doubleIn)} className="single" />
          <path d={wedge(i, R.trebleIn, R.trebleOut) + wedge(i, R.doubleIn, R.doubleOut)} className="ring" />
        </g>
      ))}
      <circle r={R.outer} className="outer" />
      <circle r={R.bull} className="bull" />
      <circle r={R.doubleOut} fill="url(#light)" />
    </>
  )
})

export function Board({ darts, aim }: { darts: Dart[]; aim: Dart | null }) {
  const hits = darts.filter((d) => d.n > 0)
  const lit = new Set([...hits.map((d) => d.n), ...(aim ? [aim.n] : [])])
  return (
    <svg className="board" viewBox="-226 -226 452 452" role="img"
      aria-label={darts.length ? `Alvo: ${darts.map(spoken).join(', ')}` : 'Alvo'}>
      <defs>
        <radialGradient id="surround">
          <stop offset=".75" stopColor="#0b0b0c" />
          <stop offset=".93" stopColor="#1b1b1d" />
          <stop offset="1" stopColor="#101011" />
        </radialGradient>
        <radialGradient id="light" cx=".42" cy=".3" r=".8">
          <stop offset="0" stopColor="#fff" stopOpacity=".1" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".32" />
        </radialGradient>
        <linearGradient id="steel" gradientUnits="userSpaceOnUse" x1="-120" y1="-190" x2="120" y2="190">
          <stop offset="0" stopColor="#f4f5f7" />
          <stop offset=".5" stopColor="#a3a7ad" />
          <stop offset="1" stopColor="#d3d6da" />
        </linearGradient>
      </defs>
      <Face />
      <circle r={R.doubleOut} className="veil" data-on={hits.length > 0 || undefined} />
      {hits.map((d, i) => <Bed key={i} dart={d} className="edge" />)}
      {hits.map((d, i) => <Bed key={i} dart={d} className="hit" />)}
      <g className="wire-shadow" transform="translate(.7 1.1)"><Wires /></g>
      <g className="wire"><Wires /></g>
      {darts.map((d, i) => d.at && <circle key={i} cx={d.at[0]} cy={d.at[1]} r={5} className="spot" />)}
      {aim && <Bed dart={aim} className="aim" />}
      {BOARD_ORDER.map((n, i) => {
        const [x, y] = point(189, i * 18).split(' ')
        return <text key={n} x={x} y={y} className={lit.has(n) ? 'number on' : 'number'}>{n}</text>
      })}
    </svg>
  )
}
