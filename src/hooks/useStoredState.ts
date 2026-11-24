import { useCallback, useState } from 'react'
import { store } from '../utils/storage'

/** useState that's remembered in this browser (localStorage), for the visitor's own preferences. */
export function useStoredState<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => store.get(key, initial))
  const set = useCallback((next: T) => {
    setValue(next)
    store.set(key, next)
  }, [key])
  return [value, set]
}
