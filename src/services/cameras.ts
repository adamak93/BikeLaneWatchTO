/* City of Toronto traffic cameras. public/cameras.json is a snapshot of the list (tools/update-cameras.py);
 * the images load live from the City. */
import type { Camera } from '../types/camera'

export async function loadCameras(): Promise<Camera[]> {
  const r = await fetch('/cameras.json')
  if (!r.ok) throw new Error(`cameras.json: HTTP ${r.status}`)
  const d = (await r.json()) as { cameras: [number, number, number, string][] }
  return d.cameras.map(([id, lat, lng, name]) => ({ id, lat, lng, name }))
}
