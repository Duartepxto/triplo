import { useState, type CSSProperties } from 'react'
import { MISS, ringColour, spoken, type Dart, type Multiplier } from '../game/dart'
import { TARGETS, type Mode } from '../game/match'

const KINDS: [Multiplier, string][] = [[1, 'Simples'], [2, 'Duplo'], [3, 'Triplo']]
const ALL = [...Array.from({ length: 20 }, (_, i) => i + 1), 25]

export function Keypad({ mode, onDart }: { mode: Mode; onDart: (d: Dart) => void }) {
  const [mult, setMult] = useState<Multiplier>(1)
  const send = (d: Dart) => {
    onDart(d)
    setMult(1)
  }
  return (
    <div className="keypad" data-cricket={mode === 'cricket' || undefined}>
      <div className="segmented" role="group" aria-label="Tipo de dardo" style={{ '--at': mult - 1 } as CSSProperties}>
        {KINDS.map(([m, name]) => (
          <button key={m} aria-pressed={mult === m} onClick={() => setMult(m)}>{name}</button>
        ))}
      </div>
      <div className="keys">
        {(mode === 'cricket' ? TARGETS : ALL).map((n) => {
          const bull = n === 25
          const d: Dart = { n, mult }
          return (
            <button key={n} className="key" aria-label={spoken(d)} disabled={bull && mult === 3}
              data-ring={mult === 1 ? undefined : bull ? 'red' : ringColour(n)} onClick={() => send(d)}>
              {bull && mult === 2 ? 'Bull' : n}
            </button>
          )
        })}
        <button className="key out" onClick={() => send(MISS)}>Fora</button>
      </div>
    </div>
  )
}
