import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bus,
  CalendarClock,
  ClipboardList,
  CornerDownLeft,
  LayoutDashboard,
  MapPin,
  Receipt,
  Search,
  Sparkles,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState, type KeyboardEvent } from 'react'
import { formatCurrency } from '../lib/analytics'
import { formatDate } from '../lib/date'
import { incidentRef } from '../lib/insights'
import { useAppData } from '../lib/store'
import type { Page } from '../types'
import { cx } from '../lib/cx'
import { Modal } from './ui'

interface SearchResult {
  key: string
  group: string
  label: string
  meta: string
  page: Page
  pageLabel: string
  icon: LucideIcon
}

const PAGE_ITEMS: Array<{
  page: Page
  label: string
  meta: string
  icon: LucideIcon
}> = [
  {
    page: 'dashboard',
    label: 'Dashboard',
    meta: 'Today at a glance, alerts and routine checklist',
    icon: LayoutDashboard,
  },
  {
    page: 'dispatch',
    label: 'Dispatch Board',
    meta: 'Trips, statuses and dispatch messages',
    icon: CalendarClock,
  },
  {
    page: 'fleet',
    label: 'Fleet & Drivers',
    meta: 'Vehicles, drivers, fuel, maintenance, expenses and sites',
    icon: Bus,
  },
  {
    page: 'incidents',
    label: 'Incidents & Handover',
    meta: 'Incident log and shift handover',
    icon: ClipboardList,
  },
  {
    page: 'reports',
    label: 'Analytics & Reports',
    meta: 'Monthly KPIs, charts, CSV export and print',
    icon: BarChart3,
  },
  {
    page: 'assistant',
    label: 'AI Assistant',
    meta: 'Grounded Gemini helper: briefings, risk checks and trip extraction',
    icon: Sparkles,
  },
]

const MAX_RESULTS = 24

function matches(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle)
}

export function QuickSearch({
  onClose,
  onNavigate,
}: {
  onClose: () => void
  onNavigate: (page: Page) => void
}) {
  const data = useAppData()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const vehiclesById = useMemo(
    () => new Map(data.vehicles.map((vehicle) => [vehicle.id, vehicle])),
    [data.vehicles],
  )
  const tripsById = useMemo(
    () => new Map(data.trips.map((trip) => [trip.id, trip])),
    [data.trips],
  )

  const needle = query.trim().toLowerCase()

  const results = useMemo<SearchResult[]>(() => {
    if (!needle) {
      return PAGE_ITEMS.map((item) => ({
        key: `page-${item.page}`,
        group: 'Pages',
        label: item.label,
        meta: item.meta,
        page: item.page,
        pageLabel: 'Go to page',
        icon: item.icon,
      }))
    }

    const collected: SearchResult[] = []

    for (const trip of data.trips) {
      if (
        !matches(
          `${trip.code} ${trip.from} ${trip.to} ${trip.notes} ${trip.date} ${trip.status}`,
          needle,
        )
      ) {
        continue
      }
      collected.push({
        key: `trip-${trip.id}`,
        group: 'Trips',
        label: `${trip.code} · ${trip.from} → ${trip.to}`,
        meta: `${formatDate(trip.date)} · ${trip.time} · ${trip.status}`,
        page: 'dispatch',
        pageLabel: 'Open Dispatch Board',
        icon: CalendarClock,
      })
    }

    for (const vehicle of data.vehicles) {
      if (
        !matches(
          `${vehicle.plate} ${vehicle.model} ${vehicle.type} ${vehicle.status}`,
          needle,
        )
      ) {
        continue
      }
      collected.push({
        key: `vehicle-${vehicle.id}`,
        group: 'Vehicles',
        label: `${vehicle.plate} · ${vehicle.type}`,
        meta: `${vehicle.model || 'No model'} · ${vehicle.status}`,
        page: 'fleet',
        pageLabel: 'Open Fleet & Drivers',
        icon: Bus,
      })
    }

    for (const driver of data.drivers) {
      if (!matches(`${driver.name} ${driver.phone} ${driver.status}`, needle)) {
        continue
      }
      collected.push({
        key: `driver-${driver.id}`,
        group: 'Drivers',
        label: driver.name,
        meta: `${driver.phone || 'No phone'} · ${driver.status}`,
        page: 'fleet',
        pageLabel: 'Open Fleet & Drivers',
        icon: UserRound,
      })
    }

    for (const site of data.sites) {
      if (
        !matches(
          `${site.name} ${site.address} ${site.contactName} ${site.contactPhone} ${site.instructions} ${site.notes}`,
          needle,
        )
      ) {
        continue
      }
      collected.push({
        key: `site-${site.id}`,
        group: 'Sites',
        label: site.name,
        meta:
          [site.address, site.contactName, site.contactPhone]
            .filter(Boolean)
            .join(' · ') || 'Saved site / customer',
        page: 'fleet',
        pageLabel: 'Open Fleet & Drivers → Sites',
        icon: MapPin,
      })
    }

    for (const incident of data.incidents) {
      if (
        !matches(
          `${incidentRef(incident)} ${incident.title} ${incident.category} ${incident.severity} ${incident.status} ${incident.description}`,
          needle,
        )
      ) {
        continue
      }
      collected.push({
        key: `incident-${incident.id}`,
        group: 'Incidents',
        label: `${incidentRef(incident)} · ${incident.title}`,
        meta: `${incident.category} · ${incident.severity} · ${incident.status}`,
        page: 'incidents',
        pageLabel: 'Open Incidents & Handover',
        icon: ClipboardList,
      })
    }

    for (const expense of data.expenses) {
      const vehicle = vehiclesById.get(expense.vehicleId)
      const trip = tripsById.get(expense.tripId)
      if (
        !matches(
          `${expense.category} ${expense.reference} ${expense.notes} ${expense.date} ${expense.amount.toFixed(2)} ${vehicle?.plate ?? ''} ${trip?.code ?? ''}`,
          needle,
        )
      ) {
        continue
      }
      collected.push({
        key: `expense-${expense.id}`,
        group: 'Expenses',
        label: `${expense.category} · ${formatCurrency(expense.amount)}`,
        meta: [
          formatDate(expense.date),
          vehicle?.plate,
          expense.reference || expense.notes,
        ]
          .filter(Boolean)
          .join(' · '),
        page: 'fleet',
        pageLabel: 'Open Fleet & Drivers → Expenses',
        icon: Receipt,
      })
    }

    return collected.slice(0, MAX_RESULTS)
  }, [needle, data, vehiclesById, tripsById])

  const safeIndex =
    results.length === 0 ? -1 : Math.min(activeIndex, results.length - 1)

  const selectResult = (result: SearchResult) => {
    onClose()
    onNavigate(result.page)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown') {
      if (results.length === 0) return
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      if (results.length === 0) return
      event.preventDefault()
      setActiveIndex(
        (index) => (index - 1 + results.length) % results.length,
      )
    } else if (event.key === 'Enter') {
      if (safeIndex < 0) return
      event.preventDefault()
      const result = results[safeIndex]
      if (result) selectResult(result)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="Quick search"
      description="Jump to trips, vehicles, drivers, sites, incidents, expenses or any page."
    >
      <div onKeyDown={handleKeyDown}>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            placeholder="Search trips, plates, drivers, sites, incidents, expenses…"
            aria-label="Quick search"
            autoComplete="off"
            spellCheck={false}
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm text-slate-900 shadow-xs transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-hidden"
          />
        </div>

        {results.length === 0 ? (
          <p className="px-1 py-8 text-center text-sm text-slate-500">
            No matches for{' '}
            <span className="font-semibold text-slate-700">
              “{query.trim()}”
            </span>
            . Try a Trip ID, plate, driver or site name.
          </p>
        ) : (
          <ul
            aria-label="Search results"
            className="mt-3 max-h-[50dvh] space-y-0.5 overflow-y-auto pr-1"
          >
            {results.map((result, index) => {
              const active = index === safeIndex
              const Icon = result.icon
              return (
                <li key={result.key}>
                  <button
                    type="button"
                    onClick={() => selectResult(result)}
                    onMouseEnter={() => setActiveIndex(index)}
                    aria-current={active ? 'true' : undefined}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                      active
                        ? 'bg-brand-50 text-brand-900'
                        : 'text-slate-700 hover:bg-slate-50',
                    )}
                  >
                    <span
                      className={cx(
                        'flex size-8 shrink-0 items-center justify-center rounded-lg',
                        active
                          ? 'bg-brand-100 text-brand-700'
                          : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {result.label}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {result.group} · {result.meta}
                      </span>
                    </span>
                    <span
                      className={cx(
                        'hidden shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold sm:inline-block',
                        active
                          ? 'bg-white text-brand-700'
                          : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      {result.pageLabel}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <kbd className="inline-flex size-5 items-center justify-center rounded border border-slate-200 bg-slate-50">
              <ArrowUp className="size-3" aria-hidden="true" />
            </kbd>
            <kbd className="inline-flex size-5 items-center justify-center rounded border border-slate-200 bg-slate-50">
              <ArrowDown className="size-3" aria-hidden="true" />
            </kbd>
            navigate
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="inline-flex h-5 items-center justify-center rounded border border-slate-200 bg-slate-50 px-1.5">
              <CornerDownLeft className="size-3" aria-hidden="true" />
            </kbd>
            open
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="inline-flex h-5 items-center justify-center rounded border border-slate-200 bg-slate-50 px-1.5">
              Esc
            </kbd>
            close
          </span>
          {query.trim() && results.length > 0 && (
            <span className="ml-auto">
              {results.length} result{results.length === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </div>
    </Modal>
  )
}
