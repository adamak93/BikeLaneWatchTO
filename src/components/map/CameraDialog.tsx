/* A traffic camera's live image, larger. Ported from openCam() and wireCameras() in site/js/map/cameras.js.
 * The image refreshes every minute while the dialog is open, and when the visitor comes back to the tab.
 */
import { useEffect, useState } from 'react'
import type { Camera } from '../../types/camera'
import { cameraImageUrl } from '../../constants/urls'
import { fmtTime } from '../../utils/time'
import { Button } from '../ui/Button'
import { Dialog, DialogHeader } from '../ui/Dialog'

type CameraDialogProps = {
  /** The camera to show, or null when closed. */
  camera: Camera | null
  onClose: () => void
  onShowOnMap: (camera: Camera) => void
  onShare: (camera: Camera) => void
}

export function CameraDialog({ camera, onClose, onShowOnMap, onShare }: CameraDialogProps) {
  return (
    <Dialog open={!!camera} onClose={onClose}>
      {/* key: a different camera starts with a fresh image and time */}
      {camera && <CameraView key={camera.id} camera={camera} onClose={onClose} onShowOnMap={onShowOnMap} onShare={onShare} />}
    </Dialog>
  )
}

type CameraViewProps = Omit<CameraDialogProps, 'camera'> & { camera: Camera }

function CameraView({ camera, onClose, onShowOnMap, onShare }: CameraViewProps) {
  const [refreshedAt, setRefreshedAt] = useState(() => Date.now())

  useEffect(() => {
    const refresh = () => { if (!document.hidden) setRefreshedAt(Date.now()) }
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return (
    <div className="form">
      <DialogHeader title={`📷 ${camera.name}`} onClose={onClose} />
      <img className="cam-big" src={cameraImageUrl(camera.id, refreshedAt)} alt={`Traffic camera at ${camera.name}`} />
      <div className="d-actions">
        <Button size="sm" onClick={() => onShowOnMap(camera)}>Show on map</Button>
        <Button size="sm" onClick={() => onShare(camera)}>Share</Button>
        <span className="muted small">Refreshed {fmtTime(new Date(refreshedAt))}</span>
      </div>
    </div>
  )
}
