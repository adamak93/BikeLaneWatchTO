/* "Report a crew". Phones: a floating button over the map. Desktop: a full-width button in the sidebar. */
import { Button } from '../ui/Button'

export function ReportButton({ placement, onClick }: { placement: 'map' | 'sidebar'; onClick: () => void }) {
  if (placement === 'map') {
    return <button type="button" className="fab" onClick={onClick}>＋ Report crew</button>
  }
  return <Button variant="crew" block onClick={onClick}>＋ Report a crew</Button>
}
