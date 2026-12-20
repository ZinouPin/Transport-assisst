import {
  Bus,
  Check,
  CircleCheck,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  NotebookPen,
  Pencil,
  Plus,
  Route,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useUnsavedChanges } from '../lib/useUnsavedChanges'
import { Field, FormAlert, Input, Select, Textarea } from '../components/Form'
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
import { cx } from '../lib/cx'
import { downloadCsv, type CsvColumn } from '../lib/csv'
import { copyTextToClipboard } from '../lib/clipboard'
import { buildHandoverSummary } from '../lib/handover'
import {
  daysUntil,
  formatDate,
  formatDateTime,
  formatLongDate,
  formatRelativeDateTime,
  nowDateTime,
  todayISO,
} from '../lib/date'
import {
  INCIDENT_STATUS_TONE,
  SEVERITY_RANK,
  SEVERITY_TONE,
  SHIFT_TONE,
  indexById,
  incidentRef,
  pluralize,
  sortTrips,
} from '../lib/insights'
import {
  addHandover,
  addIncident,
  deleteHandover,
  deleteIncident,
  setIncidentStatus,
  updateIncident,
  useAppData,
  type IncidentInput,
} from '../lib/store'
import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  SHIFTS,
  type HandoverNote,
  type Incident,
  type IncidentCategory,
  type IncidentSeverity,
  type IncidentStatus,
  type Shift,
  type Trip,
  type Vehicle,
} from '../types'

type IncidentsTab = 'incidents' | 'handover'
type StatusFilter = IncidentStatus | 'all'
type SeverityFilter = IncidentSeverity | 'all'

const SEVERITY_BORDER: Record<IncidentSeverity, string> = {
  Low: 'border-l-slate-300',
  Medium: 'border-l-amber-400',
  High: 'border-l-red-500',
  Critical: 'border-l-red-600',
}

function handoverDateLabel(isoDate: string): string {
  const diff = daysUntil(isoDate)
  if (diff === 0) return `Today · ${formatDate(isoDate)}`
  if (diff === -1) return `Yesterday · ${formatDate(isoDate)}`
  if (diff === 1) return `Tomorrow · ${formatDate(isoDate)}`
  return formatLongDate(isoDate)
}

function defaultShift(): Shift {
  const hour = new Date().getHours()
  if (hour < 12) return 'Morning'
  if (hour < 18) return 'Afternoon'
  return 'Night'
}

function incidentCsvColumns(
  tripsById: Map<string, Trip>,
  vehiclesById: Map<string, Vehicle>,
): CsvColumn<Incident>[] {
  return [
    { header: 'Incident ID', value: (incident) => incidentRef(incident) },
    { header: 'Title', value: (incident) => incident.title },
    { header: 'Category', value: (incident) => incident.category },
    { header: 'Severity', value: (incident) => incident.severity },
    { header: 'Status', value: (incident) => incident.status },
    {
      header: 'Reported At',
      value: (incident) => incident.reportedAt.replace('T', ' '),
    },
    {
      header: 'Resolved At',
      value: (incident) => incident.resolvedAt?.replace('T', ' ') ?? '',
    },
    {
      header: 'Trip ID',
      value: (incident) => tripsById.get(incident.tripId)?.code ?? '',
    },
    {
      header: 'Vehicle',
      value: (incident) => vehiclesById.get(incident.vehicleId)?.plate ?? '',
    },
    { header: 'Description', value: (incident) => incident.description },
  ]
}

export function IncidentsHandover() {
  const data = useAppData()
  const [tab, setTab] = useState<IncidentsTab>('incidents')

  const tripsById = useMemo(() => indexById(data.trips), [data.trips])
  const vehiclesById = useMemo(() => indexById(data.vehicles), [data.vehicles])

  const openCount = data.incidents.filter(
    (incident) => incident.status === 'Open',
  ).length
  const investigatingCount = data.incidents.filter(
    (incident) => incident.status === 'Investigating',
  ).length

  return (
    <>
      <PageHeader
        title="Incidents & Handover"
        description="Log delays, breakdowns and other disruptions, and keep daily shift notes in one place."
      />

      <div
        role="tablist"
        aria-label="Incidents and handover"
        className="mb-5 inline-flex w-fit rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'incidents'}
          onClick={() => setTab('incidents')}
          className={cx(
            'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors',
            tab === 'incidents'
              ? 'bg-brand-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
          )}
        >
          Incident log
          <span
            className={cx(
              'inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums',
              tab === 'incidents'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-600',
            )}
          >
            {data.incidents.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'handover'}
          onClick={() => setTab('handover')}
          className={cx(
            'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors',
            tab === 'handover'
              ? 'bg-brand-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
          )}
        >
          Shift handover
          <span
            className={cx(
              'inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums',
              tab === 'handover'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-600',
            )}
          >
            {data.handovers.length}
          </span>
        </button>
      </div>

      {tab === 'incidents' ? (
        <IncidentLog
          tripsById={tripsById}
          vehiclesById={vehiclesById}
          openCount={openCount}
          investigatingCount={investigatingCount}
        />
      ) : (
        <HandoverBoard />
      )}
    </>
  )
}

/* ================================================================ Incidents */

function IncidentLog({
  tripsById,
  vehiclesById,
  openCount,
  investigatingCount,
}: {
  tripsById: Map<string, Trip>
  vehiclesById: Map<string, Vehicle>
  openCount: number
  investigatingCount: number
}) {
  const data = useAppData()

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all')
  const [formState, setFormState] = useState<{ incident: Incident | null } | null>(
    null,
  )
  const [deletingIncident, setDeletingIncident] = useState<Incident | null>(null)
  const [exportedCount, setExportedCount] = useState<number | null>(null)

  useEffect(() => {
    if (exportedCount === null) return
    const timer = window.setTimeout(() => setExportedCount(null), 2600)
    return () => window.clearTimeout(timer)
  }, [exportedCount])

  const today = todayISO()
  const hasActiveFilters =
    query.trim() !== '' || statusFilter !== 'all' || severityFilter !== 'all'

  const visibleIncidents = useMemo(() => {
    const needle = query.trim().toLowerCase()

    const filtered = data.incidents.filter((incident) => {
      if (statusFilter !== 'all' && incident.status !== statusFilter) {
        return false
      }
      if (severityFilter !== 'all' && incident.severity !== severityFilter) {
        return false
      }
      if (!needle) return true

      const trip = tripsById.get(incident.tripId)
      const vehicle = vehiclesById.get(incident.vehicleId)
      const haystack = [
        incidentRef(incident),
        incident.title,
        incident.description,
        incident.category,
        incident.severity,
        incident.status,
        trip?.code ?? '',
        vehicle?.plate ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(needle)
    })

    return filtered.toSorted(
      (a, b) =>
        Number(a.status === 'Resolved') - Number(b.status === 'Resolved') ||
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        b.reportedAt.localeCompare(a.reportedAt),
    )
  }, [
    data.incidents,
    tripsById,
    vehiclesById,
    query,
    statusFilter,
    severityFilter,
  ])

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('all')
    setSeverityFilter('all')
  }

  const handleExport = () => {
    downloadCsv(
      `incident-log-${today}`,
      incidentCsvColumns(tripsById, vehiclesById),
      visibleIncidents,
    )
    setExportedCount(visibleIncidents.length)
  }

  const confirmDelete = () => {
    if (!deletingIncident) return
    deleteIncident(deletingIncident.id)
    setDeletingIncident(null)
  }

  return (
    <div role="tabpanel" aria-label="Incident log">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-500">
          <span className="font-semibold text-slate-800">{openCount} open</span>
          {' · '}
          <span className="font-semibold text-slate-800">
            {investigatingCount} investigating
          </span>
          {' · '}
          {pluralize(
            data.incidents.length - openCount - investigatingCount,
            'resolved',
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleExport}
            disabled={visibleIncidents.length === 0}
            title={`Download the ${visibleIncidents.length} incident${visibleIncidents.length === 1 ? '' : 's'} currently shown as a CSV file`}
          >
            {exportedCount !== null ? (
              <>
                <Check className="size-4 text-emerald-600" aria-hidden="true" />
                Exported {pluralize(exportedCount, 'incident')}
              </>
            ) : (
              <>
                <Download className="size-4" aria-hidden="true" />
                Export CSV
              </>
            )}
          </Button>
          <Button onClick={() => setFormState({ incident: null })}>
            <Plus className="size-4" aria-hidden="true" />
            Log incident
          </Button>
        </div>
      </div>

      {/* Filters */}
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
              placeholder="Search title, description, trip, vehicle…"
              aria-label="Search incidents"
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
            aria-label="Filter by resolution status"
          >
            <option value="all">All statuses</option>
            {INCIDENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </Select>

          <Select
            value={severityFilter}
            onChange={(event) =>
              setSeverityFilter(event.target.value as SeverityFilter)
            }
            aria-label="Filter by severity"
          >
            <option value="all">All severities</option>
            {INCIDENT_SEVERITIES.map((severity) => (
              <option key={severity} value={severity}>
                {severity}
              </option>
            ))}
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

      <p className="mb-3 px-1 text-xs text-slate-500">
        Showing{' '}
        <span className="font-semibold text-slate-700 tabular-nums">
          {visibleIncidents.length}
        </span>{' '}
        of{' '}
        <span className="font-semibold text-slate-700 tabular-nums">
          {data.incidents.length}
        </span>{' '}
        incidents · unresolved and most severe first
      </p>

      {visibleIncidents.length === 0 ? (
        <Card>
          {data.incidents.length === 0 ? (
            <EmptyState
              icon={<Route className="size-5" aria-hidden="true" />}
              title="No incidents logged"
              description="Log delays, breakdowns, accidents or route changes here so the whole team can see what happened and how it was resolved."
              action={
                <Button onClick={() => setFormState({ incident: null })}>
                  <Plus className="size-4" aria-hidden="true" />
                  Log incident
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Search className="size-5" aria-hidden="true" />}
              title="No incidents match your filters"
              description="Try a different search term, status or severity."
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
        <ol className="space-y-3">
          {visibleIncidents.map((incident) => (
            <IncidentCard
              key={incident.id}
              incident={incident}
              trip={tripsById.get(incident.tripId)}
              vehicle={vehiclesById.get(incident.vehicleId)}
              onEdit={() => setFormState({ incident })}
              onDelete={() => setDeletingIncident(incident)}
            />
          ))}
        </ol>
      )}

      {formState && (
        <IncidentFormModal
          incident={formState.incident}
          trips={data.trips}
          vehicles={data.vehicles}
          onClose={() => setFormState(null)}
        />
      )}

      <ConfirmDialog
        open={deletingIncident !== null}
        title={`Delete ${deletingIncident ? incidentRef(deletingIncident) : 'incident'}?`}
        message={
          deletingIncident
            ? `"${deletingIncident.title}" will be permanently removed from the incident log. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete incident"
        onConfirm={confirmDelete}
        onCancel={() => setDeletingIncident(null)}
      />
    </div>
  )
}

function IncidentCard({
  incident,
  trip,
  vehicle,
  onEdit,
  onDelete,
}: {
  incident: Incident
  trip: Trip | undefined
  vehicle: Vehicle | undefined
  onEdit: () => void
  onDelete: () => void
}) {
  const ref = incidentRef(incident)
  const isResolved = incident.status === 'Resolved'

  return (
    <li>
      <article
        className={cx(
          'rounded-2xl border border-l-4 border-slate-200/80 bg-white p-4 shadow-card sm:p-5',
          isResolved ? 'border-l-emerald-300' : SEVERITY_BORDER[incident.severity],
        )}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold tracking-wide text-slate-400">
                {ref}
              </span>
              <Badge tone={SEVERITY_TONE[incident.severity]}>
                {incident.severity}
              </Badge>
              <Badge tone="slate">{incident.category}</Badge>
            </div>
            <h3 className="mt-1.5 text-base font-bold tracking-tight text-slate-900">
              {incident.title}
            </h3>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <InlineStatusSelect
              value={incident.status}
              options={INCIDENT_STATUSES}
              tones={INCIDENT_STATUS_TONE}
              ariaLabel={`Change resolution status for ${ref}`}
              onChange={(status) => setIncidentStatus(incident.id, status)}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${ref}`}
              title="Edit incident"
              onClick={onEdit}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${ref}`}
              title="Delete incident"
              className="text-slate-500 hover:bg-red-50 hover:text-red-600"
              onClick={onDelete}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {incident.description}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5 text-slate-400" aria-hidden="true" />
            Reported {formatDateTime(incident.reportedAt)}
            <span className="text-slate-400">
              ({formatRelativeDateTime(incident.reportedAt)})
            </span>
          </span>
          {incident.resolvedAt && (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <CircleCheck className="size-3.5" aria-hidden="true" />
              Resolved {formatDateTime(incident.resolvedAt)}
            </span>
          )}
          {trip && (
            <span className="inline-flex items-center gap-1.5">
              <Route className="size-3.5 text-slate-400" aria-hidden="true" />
              {trip.code} · {trip.from} → {trip.to}
            </span>
          )}
          {vehicle && (
            <span className="inline-flex items-center gap-1.5">
              <Bus className="size-3.5 text-slate-400" aria-hidden="true" />
              {vehicle.plate}
              {vehicle.model ? ` · ${vehicle.model}` : ''}
            </span>
          )}
        </div>
      </article>
    </li>
  )
}

type IncidentFormErrors = Partial<
  Record<'title' | 'description' | 'reportedAt' | 'general', string>
>

function IncidentFormModal({
  incident,
  trips,
  vehicles,
  onClose,
}: {
  incident: Incident | null
  trips: readonly Trip[]
  vehicles: readonly Vehicle[]
  onClose: () => void
}) {
  const isEdit = incident !== null

  // Initial form values (snapshot at open)
  const initialForm = useMemo(() => ({
    title: incident?.title ?? '',
    category: incident?.category ?? 'Delay',
    severity: incident?.severity ?? 'Medium',
    status: incident?.status ?? 'Open',
    tripId: incident?.tripId ?? '',
    vehicleId: incident?.vehicleId ?? '',
    description: incident?.description ?? '',
    reportedAt: incident?.reportedAt ?? nowDateTime(),
  }), [incident])

  const [form, setForm] = useState<IncidentInput>(() => ({
    title: incident?.title ?? '',
    category: incident?.category ?? 'Delay',
    severity: incident?.severity ?? 'Medium',
    status: incident?.status ?? 'Open',
    tripId: incident?.tripId ?? '',
    vehicleId: incident?.vehicleId ?? '',
    description: incident?.description ?? '',
    reportedAt: incident?.reportedAt ?? nowDateTime(),
  }))
  const [errors, setErrors] = useState<IncidentFormErrors>({})

  const sortedTrips = useMemo(() => sortTrips(trips), [trips])
  const sortedVehicles = useMemo(
    () =>
      vehicles.toSorted(
        (a, b) =>
          a.type.localeCompare(b.type) || a.plate.localeCompare(b.plate),
      ),
    [vehicles],
  )

  const setField = <K extends keyof IncidentInput>(
    key: K,
    value: IncidentInput[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => {
      if (key in previous) {
        const next = { ...previous }
        delete next[key as keyof IncidentFormErrors]
        return next
      }
      return previous
    })
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: IncidentFormErrors = {}
    const title = form.title.trim()
    const description = form.description.trim()

    if (!title) nextErrors.title = 'A short title is required.'
    if (!description) {
      nextErrors.description = 'Describe what happened and what was done.'
    }
    if (!form.reportedAt) {
      nextErrors.reportedAt = 'Reported date and time is required.'
    } else if (Number.isNaN(new Date(form.reportedAt).getTime())) {
      nextErrors.reportedAt = 'Enter a valid date and time.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors({
        ...nextErrors,
        general: 'Please fix the highlighted fields and try again.',
      })
      return
    }

    const payload: IncidentInput = { ...form, title, description }

    if (incident) updateIncident(incident.id, payload)
    else addIncident(payload)
    onClose()
    // Reset dirty state after successful save
    reset()
  }

  // Unsaved changes tracking
  const { isDirty, confirmDiscard, reset } = useUnsavedChanges(
    initialForm,
    form,
  )

  const handleClose = () => {
    if (isDirty) {
      confirmDiscard(
        () => {
          reset()
          onClose()
        },
        () => onClose(),
      )
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={handleClose}
      size="lg"
      title={
        isEdit
          ? `Edit ${incidentRef(incident)}`
          : 'Log incident'
      }
      description={
        isEdit
          ? 'Update the details, severity or resolution status of this incident.'
          : 'Record a delay, breakdown or other disruption. Resolution time is added automatically when you mark it Resolved.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" form="incident-form">
            {isEdit ? (
              <>
                <Check className="size-4" aria-hidden="true" />
                Save changes
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden="true" />
                Log incident
              </>
            )}
          </Button>
        </>
      }
    >
      <form id="incident-form" noValidate onSubmit={handleSubmit}>
        {errors.general && <FormAlert message={errors.general} />}

        <div className="grid gap-4 sm:grid-cols-6">
          <Field
            label="Title"
            htmlFor="incident-title"
            required
            error={errors.title}
            className="sm:col-span-6"
          >
            <Input
              id="incident-title"
              value={form.title}
              onChange={(event) => setField('title', event.target.value)}
              placeholder="e.g. Signal failure at Harbor Bridge"
              autoComplete="off"
              aria-invalid={errors.title ? true : undefined}
            />
          </Field>

          <Field
            label="Category"
            htmlFor="incident-category"
            className="sm:col-span-2"
          >
            <Select
              id="incident-category"
              value={form.category}
              onChange={(event) =>
                setField('category', event.target.value as IncidentCategory)
              }
            >
              {INCIDENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Severity"
            htmlFor="incident-severity"
            className="sm:col-span-2"
          >
            <Select
              id="incident-severity"
              value={form.severity}
              onChange={(event) =>
                setField('severity', event.target.value as IncidentSeverity)
              }
            >
              {INCIDENT_SEVERITIES.map((severity) => (
                <option key={severity} value={severity}>
                  {severity}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Resolution status"
            htmlFor="incident-status"
            className="sm:col-span-2"
          >
            <Select
              id="incident-status"
              value={form.status}
              onChange={(event) =>
                setField('status', event.target.value as IncidentStatus)
              }
            >
              {INCIDENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Related trip"
            htmlFor="incident-trip"
            hint="Optional"
            className="sm:col-span-3"
          >
            <Select
              id="incident-trip"
              value={form.tripId}
              onChange={(event) => setField('tripId', event.target.value)}
            >
              <option value="">None</option>
              {sortedTrips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.code} · {trip.from} → {trip.to}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Related vehicle"
            htmlFor="incident-vehicle"
            hint="Optional"
            className="sm:col-span-3"
          >
            <Select
              id="incident-vehicle"
              value={form.vehicleId}
              onChange={(event) => setField('vehicleId', event.target.value)}
            >
              <option value="">None</option>
              {sortedVehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.plate} · {vehicle.model || vehicle.type}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Reported at"
            htmlFor="incident-reported"
            required
            error={errors.reportedAt}
            className="sm:col-span-3"
          >
            <Input
              id="incident-reported"
              type="datetime-local"
              value={form.reportedAt}
              onChange={(event) => setField('reportedAt', event.target.value)}
              aria-invalid={errors.reportedAt ? true : undefined}
            />
          </Field>

          {form.status === 'Resolved' && (
            <div className="flex items-end sm:col-span-3">
              <p className="flex w-full items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-800">
                <CircleCheck
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {incident?.resolvedAt
                    ? `Currently recorded as resolved on ${formatDateTime(incident.resolvedAt)}.`
                    : 'The resolution time is recorded automatically when you save.'}
                </span>
              </p>
            </div>
          )}

          <Field
            label="Description"
            htmlFor="incident-description"
            required
            error={errors.description}
            hint="What happened, who was affected and what action was taken."
            className="sm:col-span-6"
          >
            <Textarea
              id="incident-description"
              value={form.description}
              onChange={(event) => setField('description', event.target.value)}
              placeholder="e.g. Bridge approach reduced to one lane; driver advised to reroute via Dock Road."
              rows={4}
              aria-invalid={errors.description ? true : undefined}
            />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

/* ================================================================= Handover */

function HandoverBoard() {
  const data = useAppData()
  const [deletingNote, setDeletingNote] = useState<HandoverNote | null>(null)
  const [copied, setCopied] = useState(false)
  const [manualSummary, setManualSummary] = useState<string | null>(null)
  const manualRef = useRef<HTMLTextAreaElement>(null)

  const notes = useMemo(
    () =>
      data.handovers.toSorted(
        (a, b) =>
          b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      ),
    [data.handovers],
  )

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2400)
    return () => window.clearTimeout(timer)
  }, [copied])

  useEffect(() => {
    if (manualSummary === null) return
    const textarea = manualRef.current
    if (!textarea) return
    const frame = window.requestAnimationFrame(() => {
      textarea.focus()
      textarea.select()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [manualSummary])

  useEffect(() => {
    const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      localStorage.setItem(
        'transport-assistant:handover-draft:v1',
        event.target.value,
      )
    }
    textareaRef.current?.addEventListener('input', handleChange)
    return () => {
      textareaRef.current?.removeEventListener('input', handleChange)
    }
  }, [])

  const confirmDelete = () => {
    if (!deletingNote) return
    deleteHandover(deletingNote.id)
    setDeletingNote(null)
  }

  const handleCopySummary = async () => {
    const summary = buildHandoverSummary(data)
    const ok = await copyTextToClipboard(summary)
    if (ok) {
      setCopied(true)
    } else {
      // Clipboard API blocked or unavailable: let the user copy manually.
      setManualSummary(summary)
    }
  }

  return (
    <div
      role="tabpanel"
      aria-label="Shift handover"
      className="grid gap-6 xl:grid-cols-5"
    >
      <div className="xl:col-span-3">
        <div className="mb-3 flex flex-wrap items-center gap-2 px-1">
          <p className="text-xs text-slate-500">
            <span className="font-semibold text-slate-700 tabular-nums">
              {pluralize(notes.length, 'handover note')}
            </span>{' '}
            · newest first
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void handleCopySummary()
            }}
            className={cx(
              'ml-auto',
              copied &&
                'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-700',
            )}
            title="Build a plain-text shift report ready to paste into WhatsApp or email"
          >
            {copied ? (
              <ClipboardCheck className="size-4" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {copied ? 'Copied!' : 'Copy handover summary'}
          </Button>
          <span role="status" aria-live="polite" className="sr-only">
            {copied ? 'Handover summary copied to clipboard.' : ''}
          </span>
        </div>

        {notes.length === 0 ? (
          <Card>
            <EmptyState
              icon={<NotebookPen className="size-5" aria-hidden="true" />}
              title="No handover notes yet"
              description="Use the form to record what the next shift needs to know — open issues, vehicle status, reminders."
            />
          </Card>
        ) : (
          <ol className="space-y-3">
            {notes.map((note) => (
              <li key={note.id}>
                <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={SHIFT_TONE[note.shift]} dot>
                          {note.shift} shift
                        </Badge>
                        <span className="text-sm font-bold text-slate-900">
                          {handoverDateLabel(note.date)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-slate-500">
                        {note.author}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete handover note by ${note.author} on ${formatDate(note.date)}`}
                      title="Delete note"
                      className="text-slate-400 hover:bg-red-50 hover:text-red-600"
                      onClick={() => setDeletingNote(note)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-slate-700">
                    {note.notes}
                  </p>
                  <p className="mt-3 border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                    Recorded {formatDateTime(note.createdAt)}
                  </p>
                </article>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="xl:col-span-2">
        <HandoverForm />
      </div>

      <ConfirmDialog
        open={deletingNote !== null}
        title="Delete handover note?"
        message={
          deletingNote
            ? `The ${deletingNote.shift.toLowerCase()} shift note for ${formatDate(deletingNote.date)} by ${deletingNote.author} will be permanently removed.`
            : ''
        }
        confirmLabel="Delete note"
        onConfirm={confirmDelete}
        onCancel={() => setDeletingNote(null)}
      />

      <Modal
        open={manualSummary !== null}
        onClose={() => setManualSummary(null)}
        size="lg"
        title="Copy handover summary"
        description="Clipboard access isn't available here. The summary is selected below — press Ctrl+C (or Cmd+C) to copy it."
        footer={
          <Button
            onClick={() => {
              const textarea = manualRef.current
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
          ref={manualRef}
          readOnly
          value={manualSummary ?? ''}
          rows={16}
          aria-label="Plain-text handover summary"
          className="font-mono text-xs leading-relaxed"
        />
      </Modal>
    </div>
  )
}

type HandoverFormErrors = Partial<Record<'author' | 'notes', string>>

function HandoverForm() {
  const [date, setDate] = useState(todayISO())
  const [shift, setShift] = useState<Shift>(defaultShift)
  const [author, setAuthor] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<HandoverFormErrors>({})
  const [saved, setSaved] = useState(false)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: HandoverFormErrors = {}
    const cleanAuthor = author.trim()
    const cleanNotes = notes.trim()

    if (!cleanAuthor) nextErrors.author = 'Add your name or role.'
    if (!cleanNotes) nextErrors.notes = 'Write at least a short summary.'
    if (!date) nextErrors.notes = nextErrors.notes ?? 'Pick a date for the note.'

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setSaved(false)
      return
    }

    addHandover({
      date,
      shift,
      author: cleanAuthor,
      notes: cleanNotes,
    })
    setErrors({})
    setNotes('')
    setSaved(true)
  }

  return (
    <Card className="p-5 xl:sticky xl:top-6">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <NotebookPen className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-tight text-slate-900">
            New handover note
          </h2>
          <p className="text-xs text-slate-500">
            Capture what the next shift needs to know.
          </p>
        </div>
      </div>

      <form className="mt-5 space-y-4" noValidate onSubmit={handleSubmit}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" htmlFor="handover-date" required>
            <Input
              id="handover-date"
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value)
                setSaved(false)
              }}
            />
          </Field>
          <Field label="Shift" htmlFor="handover-shift" required>
            <Select
              id="handover-shift"
              value={shift}
              onChange={(event) => {
                setShift(event.target.value as Shift)
                setSaved(false)
              }}
            >
              {SHIFTS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          label="Author"
          htmlFor="handover-author"
          required
          error={errors.author}
        >
          <Input
            id="handover-author"
            value={author}
            onChange={(event) => {
              setAuthor(event.target.value)
              setSaved(false)
              if (errors.author) {
                setErrors((previous) => ({ ...previous, author: undefined }))
              }
            }}
            placeholder="e.g. Nadia Hassan — Shift Supervisor"
            autoComplete="off"
            aria-invalid={errors.author ? true : undefined}
          />
        </Field>

        <Field
          label="Handover notes"
          htmlFor="handover-notes"
          required
          error={errors.notes}
          hint="Open issues, vehicle status, staffing, reminders for the next shift."
        >
          <Textarea
            id="handover-notes"
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value)
              setSaved(false)
              if (errors.notes) {
                setErrors((previous) => ({ ...previous, notes: undefined }))
              }
            }}
            placeholder={'e.g.\nCOA-202 left on time for the airport run.\nBUS-103 still in the workshop — parts due Thursday.\nVAN-402 insurance expires in 9 days — chase fleet admin.'}
            rows={7}
            aria-invalid={errors.notes ? true : undefined}
          />
        </Field>

        <div className="flex flex-col gap-3">
          <Button type="submit" className="w-full">
            <Plus className="size-4" aria-hidden="true" />
            Add handover note
          </Button>
          {saved && (
            <p
              role="status"
              className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700"
            >
              <CircleCheck className="size-4" aria-hidden="true" />
              Handover note saved to today&apos;s log.
            </p>
          )}
        </div>
      </form>
    </Card>
  )
}
