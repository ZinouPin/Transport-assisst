import { BookmarkPlus, Check, Plus, TriangleAlert } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useUnsavedChanges } from '../lib/useUnsavedChanges'
import {
  addTrip,
  updateTrip,
  addRouteTemplate,
  type RouteTemplateInput,
  type TripInput,
} from '../lib/store'
import { parseISODate, todayISO } from '../lib/date'
import { TRIP_STATUS_TONE } from '../lib/insights'
import {
  emptyTripDocuments,
  normalizeTripDocuments,
} from '../lib/tripDocs'
import {
  findAssignmentConflicts,
  isValidTime,
  timeToMinutes,
} from '../lib/trips'
import {
  TRIP_DOCUMENTS,
  TRIP_STATUSES,
  type Driver,
  type RouteTemplate,
  type Site,
  type Trip,
  type TripStatus,
  type Vehicle,
} from '../types'
import { Field, FormAlert, Input, Select, Textarea } from './Form'
import { Badge, Button, ConfirmDialog, Modal } from './ui'

type TripFormErrors = Partial<
  Record<'from' | 'to' | 'date' | 'time' | 'endTime' | 'general', string>
>

/** Optional pre-fill for a brand-new trip (e.g. extracted by the AI Assistant). */
export interface TripPrefill {
  date?: string
  time?: string
  endTime?: string
  from?: string
  to?: string
  driverId?: string
  vehicleId?: string
  siteId?: string
  notes?: string
}

export interface TripFormModalProps {
  /** null = create a new trip */
  trip: Trip | null
  drivers: readonly Driver[]
  vehicles: readonly Vehicle[]
  trips: readonly Trip[]
  sites: readonly Site[]
  routeTemplates: readonly RouteTemplate[]
  /** Optional initial values used only when creating a new trip (never auto-saved). */
  prefill?: TripPrefill | null
  onClose: () => void
  onSaved: (wasNew: boolean) => void
}

export function TripFormModal({
  trip,
  drivers,
  vehicles,
  trips,
  sites,
  routeTemplates,
  prefill = null,
  onClose,
  onSaved,
}: TripFormModalProps) {
  const isEdit = trip !== null

  // Initial form values (snapshot at open)
  const initialForm = useMemo(() => {
    const prefillDate =
      prefill?.date && parseISODate(prefill.date) ? prefill.date : null
    const prefillTime =
      prefill?.time && isValidTime(prefill.time) ? prefill.time : null
    const prefillEndTime =
      prefill?.endTime && isValidTime(prefill.endTime) ? prefill.endTime : ''
    const prefillDriverId =
      prefill?.driverId &&
      drivers.some((driver) => driver.id === prefill.driverId)
        ? prefill.driverId
        : ''
    const prefillVehicleId =
      prefill?.vehicleId &&
      vehicles.some((vehicle) => vehicle.id === prefill.vehicleId)
        ? prefill.vehicleId
        : ''
    const prefillSiteId =
      prefill?.siteId && sites.some((site) => site.id === prefill.siteId)
        ? prefill.siteId
        : ''
    return {
      date: trip?.date ?? prefillDate ?? todayISO(),
      time: trip?.time ?? prefillTime ?? '08:00',
      endTime: trip?.endTime ?? prefillEndTime,
      from: trip?.from ?? (prefill?.from ?? '').trim(),
      to: trip?.to ?? (prefill?.to ?? '').trim(),
      driverId: trip
        ? drivers.some((driver) => driver.id === trip.driverId)
          ? trip.driverId
          : ''
        : prefillDriverId,
      vehicleId: trip
        ? vehicles.some((vehicle) => vehicle.id === trip.vehicleId)
          ? trip.vehicleId
          : ''
        : prefillVehicleId,
      status: trip?.status ?? 'Scheduled',
      notes: trip?.notes ?? (prefill?.notes ?? '').trim(),
      siteId: trip
        ? trip.siteId && sites.some((site) => site.id === trip.siteId)
          ? trip.siteId
          : ''
        : prefillSiteId,
      documents: trip?.documents
        ? normalizeTripDocuments(trip.documents)
        : emptyTripDocuments(),
    }
  }, [trip, prefill, drivers, vehicles, sites])

  const [form, setForm] = useState<TripInput>(() => ({
    ...initialForm,
  }))
  const [errors, setErrors] = useState<TripFormErrors>({})
  const [pendingOverride, setPendingOverride] = useState<TripInput | null>(null)

  const [templateId, setTemplateId] = useState('')
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false)
  const [templateName, setTemplateName] = useState('')
  const [templateError, setTemplateError] = useState<string | null>(null)
  const [templateNotice, setTemplateNotice] = useState<string | null>(null)

  const sortedDrivers = useMemo(
    () => drivers.toSorted((a, b) => a.name.localeCompare(b.name)),
    [drivers],
  )
  const sortedVehicles = useMemo(
    () =>
      vehicles.toSorted(
        (a, b) =>
          a.type.localeCompare(b.type) || a.plate.localeCompare(b.plate),
      ),
    [vehicles],
  )
  const sortedSites = useMemo(
    () => sites.toSorted((a, b) => a.name.localeCompare(b.name)),
    [sites],
  )

  const conflicts = useMemo(
    () =>
      findAssignmentConflicts(
        {
          id: trip?.id,
          date: form.date,
          time: form.time,
          endTime: form.endTime,
          driverId: form.driverId,
          vehicleId: form.vehicleId,
        },
        trips,
      ),
    [form.date, form.time, form.endTime, form.driverId, form.vehicleId, trip?.id, trips],
  )

  const missingDocs = TRIP_DOCUMENTS.filter(
    (doc) => !(form.documents?.[doc] ?? false),
  )

  const setField = <K extends keyof TripInput>(
    key: K,
    value: TripInput[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setPendingOverride(null)
    setErrors((previous) => {
      if (key in previous) {
        const next = { ...previous }
        delete next[key as keyof TripFormErrors]
        return next
      }
      return previous
    })
  }

  const toggleDocument = (doc: (typeof TRIP_DOCUMENTS)[number]) => {
    const current = form.documents ?? emptyTripDocuments()
    setField('documents', { ...current, [doc]: !current[doc] })
  }

  const applyTemplate = (id: string) => {
    setTemplateId(id)
    const template = routeTemplates.find((item) => item.id === id)
    if (!template) return
    setForm((previous) => {
      const matchingVehicle = vehicles.find(
        (vehicle) => vehicle.type === template.vehicleType,
      )
      return {
        ...previous,
        from: template.from,
        to: template.to,
        time: template.startTime || previous.time,
        endTime: template.endTime || '',
        notes: template.notes,
        vehicleId:
          !previous.vehicleId && matchingVehicle
            ? matchingVehicle.id
            : previous.vehicleId,
      } as TripInput
    })
    setPendingOverride(null)
    setErrors((previous) => {
      const next = { ...previous }
      delete next.from
      delete next.to
      delete next.time
      delete next.endTime
      return next
    })
    setTemplateNotice(`Applied route template "${template.name}".`)
  }

  const applySite = (id: string) => {
    if (!id) {
      setField('siteId', '')
      return
    }
    const site = sites.find((item) => item.id === id)
    if (!site) return
    const contact = [site.contactName, site.contactPhone]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' · ')
    const detailLines = [
      site.address.trim() ? `Address: ${site.address.trim()}` : '',
      contact ? `Contact: ${contact}` : '',
      site.instructions.trim()
        ? `Gate/Delivery: ${site.instructions.trim()}`
        : '',
    ].filter(Boolean)
    const addition = detailLines.join('\n')
    setForm((previous) => {
      const baseNotes = previous.notes.trim()
      const notes =
        addition && !baseNotes.includes(addition)
          ? [baseNotes, addition].filter(Boolean).join('\n')
          : previous.notes
      return {
        ...previous,
        siteId: site.id,
        to: site.name,
        notes,
      }
    })
    setPendingOverride(null)
    setErrors((previous) => {
      if (!('to' in previous)) return previous
      const next = { ...previous }
      delete next.to
      return next
    })
  }

  const persist = (payload: TripInput) => {
    if (trip) {
      updateTrip(trip.id, payload)
      onSaved(false)
    } else {
      addTrip(payload)
      onSaved(true)
    }
  }

  // Unsaved changes tracking
  const { isDirty, confirmDiscard, reset } = useUnsavedChanges(
    initialForm,
    form,
  )

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: TripFormErrors = {}
    const from = form.from.trim()
    const to = form.to.trim()

    if (!from) nextErrors.from = 'Origin is required.'
    if (!to) nextErrors.to = 'Destination is required.'
    else if (from && from.toLowerCase() === to.toLowerCase()) {
      nextErrors.to = 'Destination must be different from the origin.'
    }
    if (!form.date) nextErrors.date = 'Date is required.'
    else if (!parseISODate(form.date)) nextErrors.date = 'Enter a valid date.'
    if (!form.time) nextErrors.time = 'Departure time is required.'
    else if (!isValidTime(form.time)) nextErrors.time = 'Use HH:MM.'
    const endTime = (form.endTime ?? '').trim()
    if (endTime) {
      const startMinutes = timeToMinutes(form.time)
      const endMinutes = timeToMinutes(endTime)
      if (!isValidTime(endTime)) {
        nextErrors.endTime = 'Use a 24-hour time (HH:MM).'
      } else if (
        startMinutes !== null &&
        endMinutes !== null &&
        endMinutes <= startMinutes
      ) {
        nextErrors.endTime = 'End time must be after the departure time.'
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors({
        ...nextErrors,
        general: 'Please fix the highlighted fields and try again.',
      })
      return
    }

    const payload: TripInput = {
      ...form,
      from,
      to,
      time: form.time,
      endTime,
      notes: form.notes.trim(),
      siteId: form.siteId ?? '',
      documents: normalizeTripDocuments(form.documents),
    }

    if (conflicts.length > 0) {
      setPendingOverride(payload)
      return
    }
    persist(payload)
    // Reset dirty state after successful save
    reset()
  }

  // Save current route as a route template
  const handleSaveTemplate = () => {
    const { from, to, date, time, endTime, vehicleId } = form
    const vehicle = vehicles.find((v) => v.id === vehicleId)
    const templateInput: RouteTemplateInput = {
      name: `${from} to ${to}`,
      from,
      to,
      startTime: time,
      endTime: endTime ?? '',
      vehicleType: vehicle?.type ?? 'City Bus',
      notes: `Trip on ${date}${time ? ` at ${time}` : ''}`,
    }
    addRouteTemplate(templateInput)
  }

  // Confirm discard when modal close, only if form is dirty
  const handleClose = () => {
    if (isDirty) {
      confirmDiscard(
        () => {
          reset()
          onClose()
        },
        () => {},
      )
      return
    }
    // Clean close - no unsaved changes
    onClose()
  }

  return (
    <>
      <Modal
        open
        onClose={handleClose}
        size="lg"
        title={isEdit ? `Edit ${trip.code}` : 'Add trip'}
        description={
          isEdit
            ? 'Update the schedule, route, assignments or notes for this trip.'
            : 'Schedule a new trip. The Trip ID is assigned automatically.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" form="trip-form">
              {isEdit ? (
                <>
                  <Check className="size-4" aria-hidden="true" />
                  Save changes
                </>
              ) : (
                <>
                  <Plus className="size-4" aria-hidden="true" />
                  Add trip
                </>
              )}
            </Button>
          </>
        }
      >
        <form id="trip-form" noValidate onSubmit={handleSubmit}>
          {errors.general && <FormAlert message={errors.general} />}

          {conflicts.length > 0 && (
            <div
              role="alert"
              data-testid="assignment-conflict"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm text-amber-900"
            >
              <TriangleAlert
                className="mt-0.5 size-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold">Assignment conflict</p>
                <ul className="mt-1 space-y-0.5 text-xs leading-relaxed">
                  {conflicts.map(({ trip: other, kind }) => (
                    <li key={other.id}>
                      {kind === 'both'
                        ? 'Driver and vehicle'
                        : kind === 'driver'
                          ? 'Driver'
                          : 'Vehicle'} already assigned to{' '}
                      <span className="font-semibold">{other.code}</span> at{' '}
                      <span className="font-semibold tabular-nums">
                        {other.time}
                        {other.endTime ? `–${other.endTime}` : ''}
                      </span>{' '}
                      ({other.from} → {other.to}).
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-amber-800">
                  This does not block saving — confirm to override.
                </p>
              </div>
            </div>
          )}

          {form.status === 'Completed' && missingDocs.length > 0 && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-xs text-amber-900"
            >
              <TriangleAlert
                className="mt-0.5 size-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <span>
                Completed trip is missing paperwork:{' '}
                <span className="font-semibold">{missingDocs.join(', ')}</span>.
              </span>
            </div>
          )}

          {!isEdit && routeTemplates.length > 0 && (
            <div className="mb-4 rounded-xl border border-brand-100 bg-brand-50/50 p-3">
              <Field
                label="From template"
                htmlFor="trip-template"
                hint="Pick a saved route to prefill the form in one click."
              >
                <Select
                  id="trip-template"
                  aria-label="From template"
                  value={templateId}
                  onChange={(event) => applyTemplate(event.target.value)}
                >
                  <option value="">Choose a route template…</option>
                  {routeTemplates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name} · {template.from} → {template.to}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-6">
            {sortedSites.length > 0 && (
              <Field
                label="Site / customer"
                htmlFor="trip-site"
                hint="Optional — sets the destination and adds site contact and gate instructions to notes."
                className="sm:col-span-6"
              >
                <Select
                  id="trip-site"
                  value={form.siteId ?? ''}
                  onChange={(event) => applySite(event.target.value)}
                >
                  <option value="">No saved site</option>
                  {sortedSites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                      {site.address ? ` · ${site.address}` : ''}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            <Field
              label="From"
              htmlFor="trip-from"
              required
              error={errors.from}
              className="sm:col-span-3"
            >
              <Input
                id="trip-from"
                value={form.from}
                onChange={(event) => setField('from', event.target.value)}
                placeholder="e.g. Central Station"
                autoComplete="off"
                aria-invalid={errors.from ? true : undefined}
              />
            </Field>

            <Field
              label="To"
              htmlFor="trip-to"
              required
              error={errors.to}
              className="sm:col-span-3"
            >
              <Input
                id="trip-to"
                value={form.to}
                onChange={(event) => setField('to', event.target.value)}
                placeholder="e.g. Airport Terminal 2"
                autoComplete="off"
                aria-invalid={errors.to ? true : undefined}
              />
            </Field>

            <Field
              label="Date"
              htmlFor="trip-date"
              required
              error={errors.date}
              className="sm:col-span-2"
            >
              <Input
                id="trip-date"
                type="date"
                value={form.date}
                onChange={(event) => setField('date', event.target.value)}
                aria-invalid={errors.date ? true : undefined}
              />
            </Field>

            <Field
              label="Departure time"
              htmlFor="trip-time"
              required
              error={errors.time}
              className="sm:col-span-2"
            >
              <Input
                id="trip-time"
                type="time"
                value={form.time}
                onChange={(event) => setField('time', event.target.value)}
                aria-invalid={errors.time ? true : undefined}
              />
            </Field>

            <Field
              label="End time"
              htmlFor="trip-end-time"
              error={errors.endTime}
              hint="Optional — 2 h default"
              className="sm:col-span-2"
            >
              <Input
                id="trip-end-time"
                type="time"
                value={form.endTime ?? ''}
                onChange={(event) => setField('endTime', event.target.value)}
                aria-invalid={errors.endTime ? true : undefined}
              />
            </Field>

            <Field label="Status" htmlFor="trip-status" className="sm:col-span-2">
              <Select
                id="trip-status"
                value={form.status}
                onChange={(event) =>
                  setField('status', event.target.value as TripStatus)
                }
              >
                {TRIP_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Driver"
              htmlFor="trip-driver"
              hint={
                sortedDrivers.length === 0
                  ? 'No drivers yet — add one under Fleet & Drivers.'
                  : undefined
              }
              className="sm:col-span-2"
            >
              <Select
                id="trip-driver"
                value={form.driverId}
                onChange={(event) => setField('driverId', event.target.value)}
              >
                <option value="">Unassigned</option>
                {sortedDrivers.map((driver) => (
                  <option key={driver.id} value={driver.id}>
                    {driver.name} · {driver.status}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Vehicle"
              htmlFor="trip-vehicle"
              hint={
                sortedVehicles.length === 0
                  ? 'No vehicles yet — add one under Fleet & Drivers.'
                  : undefined
              }
              className="sm:col-span-2"
            >
              <Select
                id="trip-vehicle"
                value={form.vehicleId}
                onChange={(event) => setField('vehicleId', event.target.value)}
              >
                <option value="">Unassigned</option>
                {sortedVehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.plate} · {vehicle.model} ({vehicle.type})
                  </option>
                ))}
              </Select>
            </Field>

            <fieldset className="sm:col-span-6">
              <legend className="mb-2 text-sm font-semibold text-slate-700">
                Paperwork &amp; POD
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {TRIP_DOCUMENTS.map((doc) => {
                  const checked = form.documents?.[doc] ?? false
                  return (
                    <label
                      key={doc}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDocument(doc)}
                        className="size-4 shrink-0 rounded accent-brand-600"
                      />
                      {doc}
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <Field
              label="Notes"
              htmlFor="trip-notes"
              hint="Optional — passenger counts, access needs, reminders…"
              className="sm:col-span-6"
            >
              <Textarea
                id="trip-notes"
                value={form.notes}
                onChange={(event) => setField('notes', event.target.value)}
                placeholder="Anything the driver or next shift should know about this trip"
                rows={3}
              />
            </Field>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            {!saveTemplateOpen ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setTemplateName('')
                    setTemplateError(null)
                    setTemplateNotice(null)
                    setSaveTemplateOpen(true)
                  }}
                >
                  <BookmarkPlus className="size-4" aria-hidden="true" />
                  Save as template
                </Button>
                <span className="text-xs text-slate-500">
                  Reuse this route, time and vehicle type next time.
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field
                  label="Template name"
                  htmlFor="trip-template-name"
                  error={templateError ?? undefined}
                  className="min-w-0 flex-1"
                >
                  <Input
                    id="trip-template-name"
                    value={templateName}
                    onChange={(event) => {
                      setTemplateName(event.target.value)
                      setTemplateError(null)
                    }}
                    placeholder="e.g. Early Airport Express"
                    autoComplete="off"
                  />
                </Field>
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={handleSaveTemplate}>
                    Save template
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSaveTemplateOpen(false)
                      setTemplateError(null)
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            {templateNotice && (
              <p role="status" className="mt-2 text-xs font-medium text-emerald-700">
                {templateNotice}
              </p>
            )}
          </div>

          {isEdit && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Badge tone={TRIP_STATUS_TONE[form.status]} dot>
                {form.status}
              </Badge>
              <span>
                Trip {trip.code} · status changes from the board are saved
                immediately.
              </span>
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={pendingOverride !== null}
        title="Assignment conflict"
        message={
          conflicts.length > 0
            ? conflicts
                .map(({ trip: other, kind }) => {
                  const label =
                    kind === 'both'
                      ? 'Driver and vehicle'
                      : kind === 'driver'
                        ? 'Driver'
                        : 'Vehicle'
                  return `${label} is also assigned to ${other.code} at ${other.time}${other.endTime ? `–${other.endTime}` : ''}`
                })
                .join('. ')
            : ''
        }
        confirmLabel="Save anyway"
        cancelLabel="Go back"
        tone="primary"
        onConfirm={() => {
          if (pendingOverride) persist(pendingOverride)
          setPendingOverride(null)
          // Reset dirty state after overriding conflict
          reset()
        }}
        onCancel={() => setPendingOverride(null)}
      />
    </>
  )
}