import { useEffect, useState } from 'react'
import { loadCameras } from '../services/cameras'
import type { Camera } from '../types/camera'

/** The City's traffic cameras (empty until cameras.json has loaded). */
export function useCameras(): Camera[] {
  const [cameras, setCameras] = useState<Camera[]>([])
  useEffect(() => {
    let current = true
    loadCameras()
      .then((list) => { if (current) setCameras(list) })
      .catch((e) => console.warn('cameras.json failed', e))
    return () => { current = false }
  }, [])
  return cameras
}
