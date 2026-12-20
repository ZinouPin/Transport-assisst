import { useEffect, useState } from 'react'
import { Layout } from './components/Layout'
import { PrintSheet } from './components/PrintSheet'
import { TripFormModal } from './components/TripFormModal'
import { useAppData } from './lib/store'
import { Dashboard } from './pages/Dashboard'
import { DispatchBoard } from './pages/DispatchBoard'
import { FleetDrivers } from './pages/FleetDrivers'
import { IncidentsHandover } from './pages/IncidentsHandover'
import type { Page } from './types'

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export default function App() {
  const data = useAppData()
  const [page, setPage] = useState<Page>('dashboard')
  const [quickTripOpen, setQuickTripOpen] = useState(false)
  const [dispatchKey, setDispatchKey] = useState(0)
  const [dirty, setDirty] = useState(false)

  const navigate = (next: Page) => {
    setPage(next)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const openQuickTrip = () => setQuickTripOpen(true)

  // beforeunload handler: active when dirty, removed on save/discard
  const handleBeforeUnload = (event: BeforeUnloadEvent) => {
    event.preventDefault()
    event.returnValue = ''
  }

  // Press "N" outside a text field (and when no dialog is open) to log a trip.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return
      }
      if (event.key.toLowerCase() !== 'n') return

      const target = event.target instanceof HTMLElement ? event.target : null
      if (target && (target.isContentEditable || TYPING_TAGS.has(target.tagName))) {
        return
      }
      if (document.querySelector('[role="dialog"]')) return

      event.preventDefault()
      setQuickTripOpen(true)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // beforeunload protection: active when any form/modal or handover composer is dirty
  useEffect(() => {
    if (dirty) {
      window.addEventListener('beforeunload', handleBeforeUnload)
    }
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [dirty])

const handleQuickTripSaved = () => {
    setQuickTripOpen(false)
    setDispatchKey((key) => key + 1)
    setDirty(false)
    navigate('dispatch')
  }

  return (
    <>
      <Layout page={page} onNavigate={navigate} onNewTrip={openQuickTrip}>
        {page === 'dashboard' && (
          <Dashboard onNavigate={navigate} onNewTrip={openQuickTrip} />
        )}
        {page === 'dispatch' && <DispatchBoard key={dispatchKey} />}
        {page === 'fleet' && <FleetDrivers />}
        {page === 'incidents' && <IncidentsHandover />}
      </Layout>

      <PrintSheet data={data} />

      {quickTripOpen && (
        <TripFormModal
          trip={null}
          drivers={data.drivers}
          vehicles={data.vehicles}
          trips={data.trips}
          routeTemplates={data.routeTemplates}
          onClose={() => setQuickTripOpen(false)}
          onSaved={handleQuickTripSaved}
        />
      )}
    </>
  )
}
