import { useEffect, useState } from 'react'
import { Layout } from './components/Layout'
import { PrintSheet } from './components/PrintSheet'
import { QuickSearch } from './components/QuickSearch'
import { TripFormModal, type TripPrefill } from './components/TripFormModal'
import { useAppData } from './lib/store'
import { AiAssistant } from './pages/AiAssistant'
import { Dashboard } from './pages/Dashboard'
import { DispatchBoard } from './pages/DispatchBoard'
import { FleetDrivers } from './pages/FleetDrivers'
import { IncidentsHandover } from './pages/IncidentsHandover'
import { Reports } from './pages/Reports'
import type { Page } from './types'

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export default function App() {
  const data = useAppData()
  const [page, setPage] = useState<Page>('dashboard')
  const [quickTripOpen, setQuickTripOpen] = useState(false)
  const [tripPrefill, setTripPrefill] = useState<TripPrefill | null>(null)
  const [quickSearchOpen, setQuickSearchOpen] = useState(false)
  const [dispatchKey, setDispatchKey] = useState(0)
  const [dirty, setDirty] = useState(false)

  const navigate = (next: Page) => {
    setPage(next)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const openQuickTrip = () => {
    setTripPrefill(null)
    setQuickTripOpen(true)
  }

  const openPrefilledTrip = (prefill: TripPrefill) => {
    setTripPrefill(prefill)
    setQuickTripOpen(true)
  }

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

  // Ctrl+K / Cmd+K opens the global quick search from anywhere.
  useEffect(() => {
    const handleQuickSearchKey = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing) return
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      if (event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      setQuickSearchOpen((wasOpen) => {
        if (wasOpen) return false
        if (document.querySelector('[role="dialog"]')) return false
        return true
      })
    }
    window.addEventListener('keydown', handleQuickSearchKey)
    return () => window.removeEventListener('keydown', handleQuickSearchKey)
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
    setTripPrefill(null)
    setDispatchKey((key) => key + 1)
    setDirty(false)
    navigate('dispatch')
  }

  return (
    <>
      <Layout
        page={page}
        onNavigate={navigate}
        onNewTrip={openQuickTrip}
        onOpenSearch={() => setQuickSearchOpen(true)}
      >
        {page === 'dashboard' && (
          <Dashboard onNavigate={navigate} onNewTrip={openQuickTrip} />
        )}
        {page === 'dispatch' && <DispatchBoard key={dispatchKey} />}
        {page === 'fleet' && <FleetDrivers />}
        {page === 'incidents' && <IncidentsHandover />}
        {page === 'reports' && <Reports />}
        {page === 'assistant' && <AiAssistant onOpenNewTrip={openPrefilledTrip} />}
      </Layout>

      {page !== 'reports' && page !== 'assistant' && <PrintSheet data={data} />}

      {quickTripOpen && (
        <TripFormModal
          trip={null}
          drivers={data.drivers}
          vehicles={data.vehicles}
          trips={data.trips}
          sites={data.sites}
          routeTemplates={data.routeTemplates}
          prefill={tripPrefill}
          onClose={() => {
            setQuickTripOpen(false)
            setTripPrefill(null)
          }}
          onSaved={handleQuickTripSaved}
        />
      )}

      {quickSearchOpen && (
        <QuickSearch
          onClose={() => setQuickSearchOpen(false)}
          onNavigate={navigate}
        />
      )}
    </>
  )
}
