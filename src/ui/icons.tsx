import type { ReactNode } from 'react'

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">{children}</svg>
)

export const Back = () => <Icon><path d="M9 14 4.5 9.5 9 5" /><path d="M5 9.5h9a5.25 5.25 0 0 1 0 10.5h-3" /></Icon>
export const Close = () => <Icon><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></Icon>
export const Friends = () => (
  <Icon>
    <circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 19.5c.4-3.6 3-5.5 6.500-5.500s6.100 1.900 6.500 5.500" />
    <path d="M15.500 5.300a3.500 3.500 0 0 1 0 6.400M18 14.500c2 .800 3.200 2.500 3.500 5" />
  </Icon>
)
export const History = () => <Icon><circle cx="12" cy="12" r="8.5" /><path d="M12 7.500V12l3 2" /></Icon>
export const CameraIcon = () => <Icon><path d="M4.500 7.500h3l1.500-2.500h6l1.500 2.500h3a1.500 1.500 0 0 1 1.500 1.500v8.500a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500V9a1.500 1.500 0 0 1 1.500-1.500Z" /><circle cx="12" cy="13" r="3.500" /></Icon>
export const Chevron = () => <Icon><path d="M7 10l5 5 5-5" /></Icon>
