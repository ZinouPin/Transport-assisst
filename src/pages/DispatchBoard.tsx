import {
  Bookmark,
  Check,
  CircleCheck,
  Copy,
  Download,
  FileDown,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CsvImportModal } from '../components/CsvImportModal'
import { Input, Select, Textarea } from '../components/Form'
import { RouteTemplatesModal } from '../components/RouteTemplatesModal'
import { TripFormModal } from '../components/TripFormModal'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  InlineStatusSelect,
  Modal,
  PageHeader,
} from '../components/ui'
import { copyTextToClipboard } from '../lib/clipboard'
import { cx } from '../lib/cx'
import {
  downloadCsv,
  downloadCsvTemplate,
  type CsvColumn,
} from '../lib/csv'
import {
  parseTripCsv,
  TRIP_IMPORT_HEADERS,
  TRIP_TEMPLATE_FILENAME,
  type TripCsvRow,
} from '../lib/csvImport'
import { daysUntil, formatDate, todayISO } from '../lib/date'
import { TRIP_STATUS_TONE, indexById, pluralize, sortTrips } from '../lib/insights'
import { countTripDocuments } from '../lib/tripDocs'
import {
  buildDispatchMessage,
  completedWithMissingPaperwork,
  getOverdueTrips,
} from '../lib/trips'
import {
  deleteTrip,
  importTrips,
  setTripStatus,
  useAppData,
} from '../lib/store'
import {
  TRIP_STATUSES,
  type Driver,
  type Trip,
  type TripStatus,
  type Vehicle,
} from '../types'

type StatusFilter = TripStatus | 'all'
type DateFilter = 'all' | 'today' | 'upcoming' | 'past'

function tripDateLabel(isoDate: string): string {
  const days = daysUntil(isoDate)
  if (days === 0) return `Today · ${formatDate(isoDate)}`
  if (days === 1) return `Tomorrow · ${formatDate(isoDate)}`
  if (days === -1) return `Yesterday · ${formatDate(isoDate)}`
  return formatDate(isoDate)
}

function tripCsvColumns(
  driversById: Map<string, Driver>,
  vehiclesById: Map<string, Vehicle>,
): CsvColumn<Trip>[] {
  return [
    { header: 'Trip ID', value: (trip) => trip.code },
    { header: 'Date', value: (trip) => trip.date },
    { header: 'Time', value: (trip) => trip.time },
    { header: 'From', value: (trip) => trip.from },
    { header: 'To', value: (trip) => trip.to },
    {
      header: 'Driver',
      value: (trip) => driversById.get(trip.driverId)?.name ?? 'Unassigned',
    },
    {
      header: 'Vehicle',
      value: (trip) => {
        const vehicle = vehiclesById.get(trip.vehicleId)
        return vehicle ? `${vehicle.plate} (${vehicle.type})` : 'Unassigned'
      },
    },
    { header: 'Status', value: (trip) => trip.status },
    { header: 'Notes', value: (trip) => trip.notes },
  ]
}

export function DispatchBoard() {
  const data = useAppData()
  const driversById = useMemo(() => indexById(data.drivers), [data.drivers])
  const vehiclesById = useMemo(() => indexById(data.vehicles), [data.vehicles])

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [overdueOnly, setOverdueOnly] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null)
  const [deletingTrip, setDeletingTrip] = useState<Trip | null>(null)
  const [exportedCount, setExportedCount] = useState<number | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importNotice, setImportNotice] = useState<string | null>(null)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [copiedTripId, setCopiedTripId] = useState<string | null>(null)
  const [copyFallback, setCopyFallback] = useState<{
    code: string
    text: string
  } | null>(null)
  const manualCopyRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (exportedCount === null) return
    const timer = window.setTimeout(() => setExportedCount(null), 2600)
    return () => window.clearTimeout(timer)
  }, [exportedCount])

  useEffect(() => {
    if (importNotice === null) return
    const timer = window.setTimeout(() => setImportNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [importNotice])

  useEffect(() => {
    if (copiedTripId === null) return
    const timer = window.setTimeout(() => setCopiedTripId(null), 2200)
    return () => window.clearTimeout(timer)
  }, [copiedTripId])

  useEffect(() => {
    if (copyFallback === null) return
    const textarea = manualCopyRef.current
    if (!textarea) return
    const frame = window.requestAnimationFrame(() => {
      textarea.focus()
      textarea.select()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [copyFallback])

  const today = todayISO()
  const overdueTrips = useMemo(() => getOverdueTrips(data.trips), [data.trips])
  const overdueIds = useMemo(
    () => new Set(overdueTrips.map((trip) => trip.id)),
    [overdueTrips],
  )
  const hasActiveFilters =
    query.trim() !== '' ||
    statusFilter !== 'all' ||
    dateFilter !== 'all' ||
    overdueOnly

  const visibleTrips = useMemo(() => {
    const needle = query.trim().toLowerCase()

    const filtered = data.trips.filter((trip) => {
      if (statusFilter !== 'all' && trip.status !== statusFilter) return false
      if (dateFilter === 'today' && trip.date !== today) return false
      if (dateFilter === 'upcoming' && trip.date <= today) return false
      if (dateFilter === 'past' && trip.date >= today) return false
      if (overdueOnly && !overdueIds.has(trip.id)) return false
      if (!needle) return true

      const driverName = driversById.get(trip.driverId)?.name ?? ''
      const vehicle = vehiclesById.get(trip.vehicleId)
      const haystack = [
        trip.code,
        trip.from,
        trip.to,
        trip.notes,
        trip.status,
        driverName,
        vehicle?.plate ?? '',
        vehicle?.model ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(needle)
    })

    return sortTrips(filtered)
  }, [
    data.trips,
    driversById,
    vehiclesById,
    query,
    statusFilter,
    dateFilter,
    overdueOnly,
    overdueIds,
    today,
  ])

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('all')
    setDateFilter('all')
    setOverdueOnly(false)
  }

  const handleCopyMessage = async (trip: Trip) => {
    const message = buildDispatchMessage(
      trip,
      driversById.get(trip.driverId),
      vehiclesById.get(trip.vehicleId),
      data.sites.find((site) => site.id === trip.siteId),
    )
    const ok = await copyTextToClipboard(message)
    if (ok) {
      setCopiedTripId(trip.code)
    } else {
      setCopyFallback({ code: trip.code, text: message })
    }
  }

  const openAdd = () => {
    setEditingTrip(null)
    setFormOpen(true)
  }

  const openEdit = (trip: Trip) => {
    setEditingTrip(trip)
    setFormOpen(true)
  }

  const closeForm = () => {
    setFormOpen(false)
    setEditingTrip(null)
  }

  const handleSaved = (wasNew: boolean) => {
    if (wasNew) clearFilters()
    closeForm()
  }

  const handleExport = () => {
    downloadCsv(
      `dispatch-board-${today}`,
      tripCsvColumns(driversById, vehiclesById),
      visibleTrips,
    )
    setExportedCount(visibleTrips.length)
  }

  const handleImportTrips = (rows: TripCsvRow[]) => {
    const added = importTrips(rows)
    clearFilters()
    setImportOpen(false)
    setImportNotice(
      added.length > 0
        ? `Imported ${pluralize(added.length, 'trip')} from CSV.`
        : 'No trips were imported.',
    )
  }

  const confirmDelete = () => {
    if (!deletingTrip) return
    deleteTrip(deletingTrip.id)
    setDeletingTrip(null)
  }

  return (
    <>
      <PageHeader
        title="Dispatch Board"
        description="Plan, assign and track every trip. Status changes and edits are saved instantly."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setTemplatesOpen(true)}
              title="Manage saved route templates"
            >
              <Bookmark className="size-4" aria-hidden="true" />
              Route templates
            </Button>
            <Button
              variant="secondary"
              onClick={() => window.print()}
              title="Print today's dispatch sheet or save it as a PDF"
            >
              <Printer className="size-4" aria-hidden="true" />
              Print sheet
            </Button>
            <Button
              variant="secondary"
              onClick={handleExport}
              disabled={visibleTrips.length === 0}
              title={`Download the ${visibleTrips.length} trip${visibleTrips.length === 1 ? '' : 's'} currently shown as a CSV file`}
            >
              {exportedCount !== null ? (
                <>
                  <Check className="size-4 text-emerald-600" aria-hidden="true" />
                  Exported {pluralize(exportedCount, 'trip')}
                </>
              ) : (
                <>
                  <Download className="size-4" aria-hidden="true" />
                  Export CSV
                </>
              )}
            </Button>
            <Button
              variant="secondary"
              onClick={() => setImportOpen(true)}
              title="Import trips from a CSV file with a preview before saving"
            >
              <Upload className="size-4" aria-hidden="true" />
              Import CSV
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                downloadCsvTemplate(
                  TRIP_TEMPLATE_FILENAME,
                  TRIP_IMPORT_HEADERS,
                )
              }
              title="Download a blank CSV template with the right column headers"
            >
              <FileDown className="size-4" aria-hidden="true" />
              CSV template
            </Button>
            <Button onClick={openAdd}>
              <Plus className="size-4" aria-hidden="true" />
              Add trip
            </Button>
          </>
        }
      />

      {importNotice && (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800"
        >
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
          {importNotice}
        </p>
      )}

      {/* ------------------------------------------------------------ Filters */}
      <Card className="mb-5 p-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_11rem_11rem_auto] md:items-center">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search trip ID, route, driver, vehicle or notes"
              aria-label="Search trips"
              className="pr-9 pl-9"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <Select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            {TRIP_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </Select>

          <Select
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value as DateFilter)}
            aria-label="Filter by date"
          >
            <option value="all">All dates</option>
            <option value="today">Today</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </Select>

          <Button
            variant="ghost"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
            className={cx(!hasActiveFilters && 'invisible')}
          >
            <X className="size-4" aria-hidden="true" />
            Clear
          </Button>
        </div>
      </Card>

      {/* -------------------------------------------------------------- Results */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
        <p className="text-xs text-slate-500">
          Showing{' '}
          <span className="font-semibold text-slate-700 tabular-nums">
            {visibleTrips.length}
          </span>{' '}
          of{' '}
          <span className="font-semibold text-slate-700 tabular-nums">
            {data.trips.length}
          </span>{' '}
          trips
          {overdueTrips.length > 0 && (
            <>
              {' '}
              ·{' '}
              <span className="font-semibold text-red-700 tabular-nums">
                {overdueTrips.length} overdue
              </span>
            </>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={overdueOnly ? 'primary' : 'secondary'}
            size="sm"
            aria-pressed={overdueOnly}
            aria-label="Show overdue trips only"
            onClick={() => setOverdueOnly((value) => !value)}
            className={cx(
              !overdueOnly &&
                overdueTrips.length > 0 &&
                'border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800',
            )}
          >
            Overdue
            <span
              className={cx(
                'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums',
                overdueOnly
                  ? 'bg-white/20 text-white'
                  : 'bg-red-50 text-red-700',
              )}
            >
              {overdueTrips.length}
            </span>
          </Button>
          <p className="hidden text-xs text-slate-400 sm:block">
            Status changes save automatically
          </p>
        </div>
      </div>

      {visibleTrips.length === 0 ? (
        <Card>
          {data.trips.length === 0 ? (
            <EmptyState
              icon={<Plus className="size-5" aria-hidden="true" />}
              title="No trips on the board yet"
              description="Create your first trip to start planning routes, drivers and vehicles."
              action={
                <Button onClick={openAdd}>
                  <Plus className="size-4" aria-hidden="true" />
                  Add trip
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Search className="size-5" aria-hidden="true" />}
              title="No trips match your filters"
              description="Try a different search term or widen the status and date filters."
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  <X className="size-4" aria-hidden="true" />
                  Clear filters
                </Button>
              }
            />
          )}
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden overflow-hidden xl:block">
            <div className="scroll-slim overflow-x-auto">
              <table className="w-full min-w-[68rem] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    <th scope="col" className="px-5 py-3">
                      Trip ID &amp; notes
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Date &amp; time
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Route
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Driver
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Vehicle
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Status
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Docs
                    </th>
                    <th scope="col" className="px-5 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleTrips.map((trip) => {
                    const driver = driversById.get(trip.driverId)
                    const vehicle = vehiclesById.get(trip.vehicleId)
                    const overdue = overdueIds.has(trip.id)
                    const docCount = countTripDocuments(trip.documents)
                    const missingDocs = completedWithMissingPaperwork(trip)
                    const copied = copiedTripId === trip.code
                    return (
                      <tr
                        key={trip.id}
                        className="align-top transition-colors hover:bg-slate-50/70"
                        data-overdue={overdue ? 'true' : undefined}
                      >
                        <td className="px-5 py-3.5">
                          <p className="flex items-center gap-1.5 text-sm font-bold whitespace-nowrap text-brand-700">
                            {trip.code}
                            {overdue && <Badge tone="red">Overdue</Badge>}
                          </p>
                          <p
                            className="mt-1 line-clamp-2 max-w-[13rem] text-xs leading-relaxed text-slate-500"
                            title={trip.notes || undefined}
                          >
                            {trip.notes || (
                              <span className="text-slate-400 italic">
                                No notes
                              </span>
                            )}
                          </p>
                          {copied && (
                            <p
                              role="status"
                              className="mt-1 text-[11px] font-semibold text-emerald-700"
                            >
                              Copied!
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <p className="text-sm font-semibold tabular-nums text-slate-900">
                            {trip.time}
                            {trip.endTime ? `–${trip.endTime}` : ''}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {tripDateLabel(trip.date)}
                          </p>
                          {overdue && (
                            <Badge tone="red" className="mt-1.5">
                              Overdue
                            </Badge>
                          )}
                        </td>
                        <td className="px-3 py-3.5">
                          <RouteRail from={trip.from} to={trip.to} />
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          {driver ? (
                            <p className="text-sm font-medium text-slate-900">
                              {driver.name}
                            </p>
                          ) : (
                            <span className="text-sm text-slate-400 italic">
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5">
                          {vehicle ? (
                            <>
                              <p className="text-sm font-medium whitespace-nowrap text-slate-900">
                                {vehicle.plate}
                              </p>
                              <p className="mt-1 max-w-[10rem] truncate text-xs text-slate-500">
                                {vehicle.model}
                              </p>
                            </>
                          ) : (
                            <span className="text-sm text-slate-400 italic">
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5">
                          <InlineStatusSelect
                            value={trip.status}
                            options={TRIP_STATUSES}
                            tones={TRIP_STATUS_TONE}
                            ariaLabel={`Change status for ${trip.code}`}
                            onChange={(status) =>
                              setTripStatus(trip.id, status)
                            }
                          />
                        </td>
                        <td className="px-3 py-3.5">
                          <Badge
                            tone={
                              docCount === 4
                                ? 'green'
                                : docCount === 0
                                  ? 'slate'
                                  : 'blue'
                            }
                          >
                            {docCount}/4 docs
                          </Badge>
                          {missingDocs && (
                            <p className="mt-1.5 max-w-[8rem] text-[11px] leading-snug font-medium text-amber-700">
                              Paperwork missing
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Copy message for ${trip.code}`}
                              title={copied ? 'Copied!' : 'Copy dispatch message'}
                              className={cx(
                                copied && 'text-emerald-700 hover:bg-emerald-50',
                              )}
                              onClick={() => {
                                void handleCopyMessage(trip)
                              }}
                            >
                              {copied ? (
                                <Check className="size-4" aria-hidden="true" />
                              ) : (
                                <Copy className="size-4" aria-hidden="true" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Edit ${trip.code}`}
                              title="Edit trip"
                              onClick={() => openEdit(trip)}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Delete ${trip.code}`}
                              title="Delete trip"
                              className="text-slate-500 hover:bg-red-50 hover:text-red-600"
                              onClick={() => setDeletingTrip(trip)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile & tablet cards */}
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden">
            {visibleTrips.map((trip) => {
              const driver = driversById.get(trip.driverId)
              const vehicle = vehiclesById.get(trip.vehicleId)
              const overdue = overdueIds.has(trip.id)
              const docCount = countTripDocuments(trip.documents)
              const missingDocs = completedWithMissingPaperwork(trip)
              const copied = copiedTripId === trip.code
              return (
                <li
                  key={trip.id}
                  data-overdue={overdue ? 'true' : undefined}
                  className={cx(
                    'flex flex-col rounded-2xl border bg-white p-4 shadow-card',
                    overdue ? 'border-red-200' : 'border-slate-200/80',
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-brand-700">
                        {trip.code}
                        {overdue && <Badge tone="red">Overdue</Badge>}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-semibold tabular-nums text-slate-800">
                          {trip.time}
                          {trip.endTime ? `–${trip.endTime}` : ''}
                        </span>{' '}
                        · {tripDateLabel(trip.date)}
                      </p>
                    </div>
                    <InlineStatusSelect
                      value={trip.status}
                      options={TRIP_STATUSES}
                      tones={TRIP_STATUS_TONE}
                      ariaLabel={`Change status for ${trip.code}`}
                      onChange={(status) => setTripStatus(trip.id, status)}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <Badge
                      tone={
                        docCount === 4
                          ? 'green'
                          : docCount === 0
                            ? 'slate'
                            : 'blue'
                      }
                    >
                      {docCount}/4 docs
                    </Badge>
                    {missingDocs && (
                      <span className="text-[11px] font-medium text-amber-700">
                        Paperwork missing
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex-1">
                    <RouteRail from={trip.from} to={trip.to} />
                    <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                      <div className="min-w-0">
                        <dt className="font-semibold tracking-wide text-slate-400 uppercase">
                          Driver
                        </dt>
                        <dd className="mt-1 truncate font-medium text-slate-800">
                          {driver ? (
                            driver.name
                          ) : (
                            <span className="font-normal text-slate-400 italic">
                              Unassigned
                            </span>
                          )}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="font-semibold tracking-wide text-slate-400 uppercase">
                          Vehicle
                        </dt>
                        <dd className="mt-1 truncate font-medium text-slate-800">
                          {vehicle ? (
                            <>
                              {vehicle.plate}{' '}
                              <span className="font-normal text-slate-500">
                                · {vehicle.model}
                              </span>
                            </>
                          ) : (
                            <span className="font-normal text-slate-400 italic">
                              Unassigned
                            </span>
                          )}
                        </dd>
                      </div>
                    </dl>
                    {trip.notes && (
                      <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                        {trip.notes}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-end gap-1 border-t border-slate-100 pt-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        void handleCopyMessage(trip)
                      }}
                      aria-label={`Copy message for ${trip.code}`}
                      className={cx(
                        copied && 'text-emerald-700 hover:bg-emerald-50',
                      )}
                    >
                      {copied ? (
                        <Check className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="size-3.5" aria-hidden="true" />
                      )}
                      {copied ? 'Copied!' : 'Copy message'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(trip)}
                      aria-label={`Edit ${trip.code}`}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      onClick={() => setDeletingTrip(trip)}
                      aria-label={`Delete ${trip.code}`}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Delete
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {/* ---------------------------------------------------------------- Modals */}
      {formOpen && (
        <TripFormModal
          trip={editingTrip}
          drivers={data.drivers}
          vehicles={data.vehicles}
          trips={data.trips}
          sites={data.sites}
          routeTemplates={data.routeTemplates}
          onClose={closeForm}
          onSaved={handleSaved}
        />
      )}

      {templatesOpen && (
        <RouteTemplatesModal
          templates={data.routeTemplates}
          onClose={() => setTemplatesOpen(false)}
        />
      )}

      <Modal
        open={copyFallback !== null}
        onClose={() => setCopyFallback(null)}
        size="lg"
        title="Copy dispatch message"
        description="Clipboard access isn't available here. The message is selected below — press Ctrl+C (or Cmd+C) to copy it."
        footer={
          <Button
            onClick={() => {
              const textarea = manualCopyRef.current
              if (!textarea) return
              textarea.focus()
              textarea.select()
            }}
          >
            <Copy className="size-4" aria-hidden="true" />
            Select all
          </Button>
        }
      >
        <Textarea
          ref={manualCopyRef}
          readOnly
          value={copyFallback?.text ?? ''}
          rows={12}
          aria-label={`Plain-text dispatch message for ${copyFallback?.code ?? 'trip'}`}
          className="font-mono text-xs leading-relaxed"
        />
      </Modal>

      {importOpen && (
        <CsvImportModal<TripCsvRow>
          title="Import trips from CSV"
          description="Preview the rows first — only valid trips are added when you confirm. Blank Trip IDs are assigned automatically."
          entityLabel="trip"
          templateFileName={TRIP_TEMPLATE_FILENAME}
          templateHeaders={TRIP_IMPORT_HEADERS}
          parse={(text) => parseTripCsv(text, data)}
          onConfirm={handleImportTrips}
          onClose={() => setImportOpen(false)}
        />
      )}

      <ConfirmDialog
        open={deletingTrip !== null}
        title={`Delete ${deletingTrip?.code ?? 'trip'}?`}
        message={
          deletingTrip
            ? `"${deletingTrip.from} → ${deletingTrip.to}" on ${formatDate(deletingTrip.date)} at ${deletingTrip.time} will be removed from the Dispatch Board. Linked incidents will be kept but unlinked. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete trip"
        onConfirm={confirmDelete}
        onCancel={() => setDeletingTrip(null)}
      />
    </>
  )
}

/* --------------------------------------------------------------- Subcomponents */

function RouteRail({ from, to }: { from: string; to: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className="mt-1.5 flex shrink-0 flex-col items-center gap-1"
      >
        <span className="size-1.5 rounded-full bg-brand-500" />
        <span className="h-4 w-px bg-slate-300" />
        <span className="size-1.5 rounded-full border-[1.5px] border-slate-400 bg-white" />
      </span>
      <div className="min-w-0 text-sm leading-snug">
        <p className="font-medium text-slate-900">{from}</p>
        <p className="text-slate-500">{to}</p>
      </div>
    </div>
  )
}
