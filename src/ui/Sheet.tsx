import { useEffect, useRef, type ReactNode } from 'react'
import { Close } from './icons'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === ref.current) onClose() }}>
      <div className="sheet-body">
        <header>
          <h2>{title}</h2>
          <button className="glass round" aria-label="Fechar" onClick={onClose}><Close /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
