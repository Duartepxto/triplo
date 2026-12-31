import { useCallback, useEffect, useState } from 'react'
import { table, type Match } from './game/match'

const KEY = 'dardos.match'
const HISTORY = 'dardos.history'
const KEEP = 100

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Without storage the match still works in this window.
  }
}

function useStored<T>(key: string, fallback: T): [T, (v: T) => void] {
  const [value, setValue] = useState(() => read(key, fallback))
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) setValue(read(key, fallback))
    }
    addEventListener('storage', onStorage)
    return () => removeEventListener('storage', onStorage)
  }, [key, fallback])
  const save = useCallback((v: T) => {
    setValue(v)
    write(key, v)
  }, [key])
  return [value, save]
}

const NONE: Match[] = []

/**
 * The match in progress and the finished ones, shared between windows of this browser.
 * This is the one place to change when there is a server.
 */
export function useMatches() {
  const [match, saveMatch] = useStored<Match | null>(KEY, null)
  const [history, saveHistory] = useStored<Match[]>(HISTORY, NONE)

  const forget = (m: Match) => saveHistory(history.filter((x) => x.startedAt !== m.startedAt))
  const save = (m: Match | null) => {
    saveMatch(m)
    if (!m) return
    // A match enters the history when it is won, and leaves it if the winning dart is taken back.
    const others = history.filter((x) => x.startedAt !== m.startedAt)
    if (table(m).winner !== null) saveHistory([m, ...others].slice(0, KEEP))
    else if (others.length < history.length) saveHistory(others)
  }
  return { match, history, save, forget }
}

export function usePinned(): [boolean, (v: boolean) => void] {
  return useStored('dardos.keypad', false)
}

/** Who this device shows in large: a player's name, or null for whoever is throwing. */
export function useFocus(): [string | null, (v: string | null) => void] {
  return useStored<string | null>('dardos.focus', null)
}
