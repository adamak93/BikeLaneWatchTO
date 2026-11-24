import { createContext } from 'react'

/** Shows a short message at the bottom of the screen. Provided by <ToastProvider>. */
export const ToastContext = createContext<(message: string) => void>(() => {})
