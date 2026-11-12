/* Lets any component show a toast ("Link copied") with useToast(). Renders the one <Toast> for the page. */
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { Toast } from '../components/ui/Toast'
import { ToastContext } from './toastContext'

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState({ message: '', visible: false })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const show = useCallback((message: string) => {
    setToast({ message, visible: true })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast((t) => ({ ...t, visible: false })), 2200)
  }, [])

  return (
    <ToastContext value={show}>
      {children}
      <Toast message={toast.message} visible={toast.visible} />
    </ToastContext>
  )
}
