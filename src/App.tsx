/* The site's pages. Each tab has its own path, so it can be shared and works with back and forward.
 *   /            Get involved (the landing page)     /#<section>
 *   /map         the map                             /map/<id>   a report or stretch of work
 *   /info        Rights & info                       /info#<section>
 *   /cam/<id>    a traffic camera, over the map
 * The map routes render nothing here: AppLayout keeps the map mounted on every tab and shows it on these paths.
 */
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { AppLayout } from './components/layout/AppLayout'
import { EventsProvider } from './context/EventsProvider'
import { ToastProvider } from "./context/ToastProvider"
import { InfoPage } from './pages/InfoPage'
import { InvolvedPage } from './pages/InvolvedPage'
import { withSearch } from './utils/paths'

export default function App() {
  return (
    <ToastProvider>
      <EventsProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<InvolvedPage />} />
            <Route path="info" element={<InfoPage />} />
            <Route path="map" element={null} />
            <Route path="map/:id" element={null} />
            <Route path="cam/:id" element={null} />
            <Route path="*" element={<ToLanding />} />
          </Route>
        </Routes>
      </EventsProvider>
    </ToastProvider>
  )
}

/** Any other path goes to the landing page, keeping ?demo and any #section. */
function ToLanding() {
  const { search, hash } = useLocation()
  return <Navigate to={withSearch(`/${hash}`, search)} replace />
}
