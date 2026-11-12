import { useContext } from 'react'
import { ToastContext } from '../context/toastContext'

/** A function that shows a short message at the bottom of the screen, like "Link copied". */
export const useToast = () => useContext(ToastContext)
