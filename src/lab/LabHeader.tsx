import { Back } from '../ui/icons'

export function LabHeader({ now }: { now: 'treino' | 'modelo' }) {
  return (
    <header className="lab-head">
      <a className="glass round" href="#" aria-label="Voltar ao jogo"><Back /></a>
      <nav>
        <a href="#treino" aria-current={now === 'treino' ? 'page' : undefined}>Treino</a>
        <a href="#modelo" aria-current={now === 'modelo' ? 'page' : undefined}>Modelo a reagir</a>
      </nav>
    </header>
  )
}
