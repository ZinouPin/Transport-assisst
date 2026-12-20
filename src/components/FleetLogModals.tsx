import { Check, Plus, TriangleAlert } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useUnsavedChanges } from '../lib/useUnsavedChanges'
import { formatNumber, enrichFuelLogs } from '../lib/fuel'
import { parseISODate, todayISO } from '../lib/date'
import {
  addFuelLog,
  addMaintenanceItem,
  updateFuelLog,
  updateMaintenanceItem,
  type FuelLogInput,
  type MaintenanceItemInput,
} from '../lib/store'
import {
  MAINTENANCE_SERVICE_TYPES,
  MAINTENANCE_STATUSES,
  type FuelLog,
  type MaintenanceItem,
  type MaintenanceServiceType as MaintenanceServiceType_,
  type MaintenanceStatus as MaintenanceStatus_,
  type Vehicle,
} from '../types'
import { ConfirmDialog, Field, FormAlert, Input, Select, Textarea } from './ui'
import { Modal, Button } from './ui'

/* ------------------------------------------------------------- Fuel modal */

type FuelErrors = Partial<
  Record<'date' | 'vehicleId' | 'odometer' | 'liters' | 'totalCost' | 'general', string>
>

export function FuelLogFormModal({
  log,
  vehicles,
  fuelLogs,
  onClose,
}: {
  log: FuelLog | null
  vehicles: readonly Vehicle[]
  fuelLogs: readonly FuelLog[]
  onClose: () => void
}) {
  const isEdit = log !== null

  // Initial form values (snapshot at open)
  const initialForm = useMemo(() => ({
    date: log?.date ?? todayISO(),
    vehicleId: log?.vehicleId ?? vehicles[0]?.id ?? '',
    odometer: log ? String(log.odometer) : '',
    liters: log ? String(log.liters) : '',
    totalCost: log ? String(log.totalCost) : '',
    stationNotes: log?.stationNotes ?? '',
  }), [log, vehicles])

  const [date, setDate] = useState(log?.date ?? todayISO())
  const [vehicleId, setVehicleId] = useState(
    log?.vehicleId ?? vehicles[0]?.id ?? '',
  )
  const [odometer, setOdometer] = useState(
    log ? String(log.odometer) : '',
  )
  const [liters, setLiters] = useState(log ? String(log.liters) : '')
  const [totalCost, setTotalCost] = useState(
    log ? String(log.totalCost) : '',
  )
  const [stationNotes, setStationNotes] = useState(log?.stationNotes ?? '')
  const [errors, setErrors] = useState<FuelErrors>({})

  const sortedVehicles = useMemo(
    () => vehicles.toSorted((a, b) => a.plate.localeCompare(b.plate)),
    [vehicles],
  )

  const parsedOdometer = Number(odometer)
  const parsedLiters = Number(liters)
  const parsedCost = Number(totalCost)

  const preview = useMemo(() => {
    if (
      !vehicleId ||
      !odometer.trim() ||
      !liters.trim() ||
      !Number.isFinite(parsedOdometer) ||
      parsedOdometer < 0 ||
      !Number.isFinite(parsedLiters) ||
      parsedLiters <= 0
    ) {
      return null
    }
    const others = fuelLogs.filter(
      (entry) => entry.vehicleId === vehicleId && entry.id !== log?.id,
    )
    const previous = others
      .filter((entry) => entry.odometer < parsedOdometer)
      .toSorted((a, b) => b.odometer - a.odometer)[0]
    const distance = previous ? parsedOdometer - previous.odometer : null
    const lPer100 =
      distance && distance > 0 ? (parsedLiters / distance) * 100 : null
    const existingMeasured = enrichFuelLogs(others)
      .filter((entry) => entry.lPer100Km !== null)
      .map((entry) => entry.lPer100Km as number)
    const average =
      existingMeasured.length > 0
        ? existingMeasured.reduce((sum, value) => sum + value, 0) /
          existingMeasured.length
        : null
    const high =
      lPer100 !== null && average !== null && lPer100 > average * 1.25
    return {
      distance,
      lPer100,
      costPerKm:
        distance && distance > 0 && Number.isFinite(parsedCost)
          ? parsedCost / distance
          : null,
      average,
      high,
    }
  }, [
    vehicleId,
    odometer,
    liters,
    parsedOdometer,
    parsedLiters,
    parsedCost,
    fuelLogs,
    log?.id,
  ])

  const clearError = (key: keyof FuelErrors) => {
    setErrors((previous) => {
      if (!(key in previous)) return previous
      const next = { ...previous }
      delete next[key]
      return next
    })
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: FuelErrors = {}
    const odometerValue = Number(odometer)
    const litersValue = Number(liters)
    const costValue = Number(totalCost)

    if (!date) nextErrors.date = 'Date is required.'
    else if (!parseISODate(date)) nextErrors.date = 'Enter a valid date.'
    if (!vehicleId || !vehicles.some((vehicle) => vehicle.id === vehicleId)) {
      nextErrors.vehicleId = 'Choose a vehicle.'
    }
    if (!odometer.trim() || !Number.isFinite(odometerValue)) {
      nextErrors.odometer = 'Odometer reading is required.'
    } else if (odometerValue < 0) {
      nextErrors.odometer = 'Odometer must be zero or more.'
    }
    if (!liters.trim() || !Number.isFinite(litersValue)) {
      nextErrors.liters = 'Liters is required.'
    } else if (litersValue <= 0) {
      nextErrors.liters = 'Liters must be greater than zero.'
    }
    if (!totalCost.trim() || !Number.isFinite(costValue)) {
      nextErrors.totalCost = 'Total cost is required.'
    } else if (costValue < 0) {
      nextErrors.totalCost = 'Total cost cannot be negative.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors({
        ...nextErrors,
        general: 'Please fix the highlighted fields and try again.',
      })
      return
    }

    const payload: FuelLogInput = {
      date,
      vehicleId,
      odometer: odometerValue,
      liters: litersValue,
      totalCost: costValue,
      stationNotes: stationNotes.trim(),
    }
    if (log) updateFuelLog(log.id, payload)
    else addFuelLog(payload)
    onClose()
    // Reset dirty state after successful save
    reset()
  }

  // Unsaved changes tracking
  const { isDirty, confirmDiscard, reset } = useUnsavedChanges(
    initialForm,
    {
      date,
      vehicleId,
      odometer,
      liters,
      totalCost,
      stationNotes,
    },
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
    <>
      <Modal
        open
        onClose={handleClose}
        title={isEdit ? 'Edit fuel log' : 'Add fuel log'}
        description={
          isEdit
            ? 'Update this refuel record — consumption is recalculated automatically.'
            : 'Record a refuel to track mileage, L/100 km and cost per km.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" form="fuel-form">
              {isEdit ? (
                <>
                  <Check className="size-4" aria-hidden="true" />
                  Save changes
                </>
              ) : (
                <>
                  <Plus className="size-4" aria-hidden="true" />
                  Add fuel log
                </>
              )}
            </Button>
          </>
        }
      >
        <form id="fuel-form" noValidate onSubmit={handleSubmit}>
          {errors.general && <FormAlert message={errors.general} />}
          <div className="grid gap-4 sm:grid-cols-6">
            <Field
              label="Date"
              htmlFor="fuel-date"
              required
              error={errors.date}
              className="sm:col-span-3"
            >
              <Input
                id="fuel-date"
                type="date"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value)
                  clearError('date')
                }}
                aria-invalid={errors.date ? true : undefined}
              />
            </Field>

            <Field
              label="Vehicle"
              htmlFor="fuel-vehicle"
              required
              error={errors.vehicleId}
              hint={
                sortedVehicles.length === 0
                  ? 'Add a vehicle first under the Vehicles tab.'
                  : undefined
              }
            >
              <Select
                id="fuel-vehicle"
                value={vehicleId}
                onChange={(event) => setVehicleId(event.target.value)}
              >
                <option value="">Choose a vehicle…</option>
                {sortedVehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.plate} · {vehicle.model || vehicle.type}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Odometer (km)"
              htmlFor="fuel-odometer"
              required
              error={errors.odometer}
              className="sm:col-span-2"
            >
              <Input
                id="fuel-odometer"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={odometer}
                onChange={(event) => {
                  setOdometer(event.target.value)
                  clearError('odometer')
                }}
                placeholder="e.g. 48520"
                aria-invalid={errors.odometer ? true : undefined}
              />
            </Field>

            <Field
              label="Liters"
              htmlFor="fuel-liters"
              required
              error={errors.liters}
              className="sm:col-span-2"
            >
              <Input
                id="fuel-liters"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={liters}
                onChange={(event) => {
                  setLiters(event.target.value)
                  clearError('liters')
                }}
                placeholder="e.g. 88"
                aria-invalid={errors.liters ? true : undefined}
              />
            </Field>

            <Field
              label="Total cost"
              htmlFor="fuel-cost"
              required
              error={errors.totalCost}
              className="sm:col-span-2"
            >
              <Input
                id="fuel-cost"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={totalCost}
                onChange={(event) => {
                  setTotalCost(event.target.value)
                  clearError('totalCost')
                }}
                placeholder="e.g. 160.40"
                aria-invalid={errors.totalCost ? true : undefined}
              />
            </Field>

            <Field
              label="Station / notes"
              htmlFor="fuel-station"
              hint="Optional — station name, fuel card, receipt reference…"
              className="sm:col-span-6"
            >
              <Textarea
                id="fuel-station"
                value={stationNotes}
                onChange={(event) => setStationNotes(event.target.value)}
                rows={2}
                placeholder="e.g. Depot North — Shell"
              />
            </Field>
          </div>

          {preview && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Live calculation</p>
              <p className="mt-1">
                {preview.distance !== null
                  ? `Distance since previous refuel: ${formatNumber(preview.distance, 0)} km`
                  : 'No earlier odometer reading for this vehicle yet — distance cannot be measured.'}
                {preview.lPer100 !== null &&
                  ` · ${formatNumber(preview.lPer100, 2)} L/100 km`}
                {preview.costPerKm !== null &&
                  ` · ${preview.costPerKm.toFixed(2)} per km`}
              </p>
              {preview.high && (
                <p className="mt-2 flex items-start gap-1.5 font-medium text-amber-800">
                  <TriangleAlert
                    className="mt-0.5 size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Unusually high consumption — more than 25% above this
                    vehicle's average of{' '}
                    {preview.average !== null
                      ? formatNumber(preview.average, 1)
                      : '—'}{' '}
                    L/100 km.
                  </span>
                </p>
              )}
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={preview?.high}
        title="High consumption warning"
        message={
          preview?.high
            ? 'This entry is more than 25% above this vehicle\'s average L/100 km. Save anyway?'
            : ''
        }
        confirmLabel="Save anyway"
        cancelLabel="Go back"
        tone="primary"
        onConfirm={() => {
          // Save despite high consumption warning
        }}
        onCancel={() => {}}
      />
    </>
  )
}

/* ------------------------------------------------------ Maintenance modal */

type MaintenanceErrors = Partial<
  Record<'vehicleId' | 'dueDate' | 'dueOdometer' | 'general', string>
>

export function MaintenanceFormModal({
  item,
  vehicles,
  onClose,
}: {
  item: MaintenanceItem | null
  vehicles: readonly Vehicle[]
  onClose: () => void
}) {
  const isEdit = item !== null

  // Initial form values (snapshot at open)
  const initialForm = useMemo(() => ({
    vehicleId: item?.vehicleId ?? vehicles[0]?.id ?? '',
    serviceType: item?.serviceType ?? 'Oil change',
    dueDate: item?.dueDate ?? '',
    dueOdometer: item?.dueOdometer !== undefined ? String(item.dueOdometer) : '',
    status: item?.status ?? 'Upcoming',
    notes: item?.notes ?? '',
  }), [item, vehicles])

  const [vehicleId, setVehicleId] = useState(
    item?.vehicleId ?? vehicles[0]?.id ?? '',
  )
  const [serviceType, setServiceType] = useState<MaintenanceServiceType>(
    item?.serviceType ?? 'Oil change',
  )
  const [dueDate, setDueDate] = useState(item?.dueDate ?? '')
  const [dueOdometer, setDueOdometer] = useState(
    item?.dueOdometer !== undefined ? String(item.dueOdometer) : '',
  )
  const [status, setStatus] = useState<MaintenanceStatus>(
    item?.status ?? 'Upcoming',
  )
  const [notes, setNotes] = useState(item?.notes ?? '')
  const [errors, setErrors] = useState<MaintenanceErrors>({})

  const sortedVehicles = useMemo(
    () => vehicles.toSorted((a, b) => a.plate.localeCompare(b.plate)),
    [vehicles],
  )

  const clearError = (key: keyof MaintenanceErrors) => {
    setErrors((previous) => {
      if (!(key in previous)) return previous
      const next = { ...previous }
      delete next[key]
      return next
    })
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: MaintenanceErrors = {}

    if (!vehicleId || !vehicles.some((vehicle) => vehicle.id === vehicleId)) {
      nextErrors.vehicleId = 'Choose a vehicle.'
    }
    if (dueDate && !parseISODate(dueDate)) {
      nextErrors.dueDate = 'Enter a valid date.'
    }
    let dueOdometerValue: number | undefined
    if (dueOdometer.trim()) {
      dueOdometerValue = Number(dueOdometer)
      if (!Number.isFinite(dueOdometerValue)) {
        nextErrors.dueOdometer = 'Enter a number of kilometres.'
      } else if (dueOdometerValue < 0) {
        nextErrors.dueOdometer = 'Due odometer must be zero or more.'
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors({
        ...nextErrors,
        general: 'Please fix the highlighted fields and try again.',
      })
      return
    }

    const payload: MaintenanceItemInput = {
      vehicleId,
      serviceType,
      dueDate,
      dueOdometer: dueOdometerValue,
      status,
      notes: notes.trim(),
    }
    if (item) updateMaintenanceItem(item.id, payload)
    else addMaintenanceItem(payload)
    onClose()
    // Reset dirty state after successful save
    reset()
  }

  // Unsaved changes tracking
  const { isDirty, confirmDiscard, reset } = useUnsavedChanges(
    initialForm,
    {
      vehicleId,
      serviceType,
      dueDate,
      dueOdometer,
      status,
      notes,
    },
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
    <>
      <Modal
        open
        onClose={handleClose}
        title={isEdit ? 'Edit maintenance item' : 'Add maintenance item'}
        description={
          isEdit
            ? 'Update the due date, odometer threshold, status or notes.'
            : 'Track upcoming service so overdue and due-soon work is flagged automatically.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" form="maintenance-form">
              {isEdit ? (
                <>
                  <Check className="size-4" aria-hidden="true" />
                  Save changes
                </>
              ) : (
                <>
                  <Plus className="size-4" aria-hidden="true" />
                  Add maintenance
                </>
              )}
            </Button>
          </>
        }
      >
        <form id="maintenance-form" noValidate onSubmit={handleSubmit}>
          {errors.general && <FormAlert message={errors.general} />}
          <div className="grid gap-4 sm:grid-cols-6">
            <Field
              label="Vehicle"
              htmlFor="maintenance-vehicle"
              required
              error={errors.vehicleId}
            >
              <Select
                id="maintenance-vehicle"
                value={vehicleId}
                onChange={(event) => setVehicleId(event.target.value)}
              >
                <option value="">Choose a vehicle…</option>
                {sortedVehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.plate} · {vehicle.model || vehicle.type}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Service type"
              htmlFor="maintenance-service-type"
              required
            >
              <Select
                id="maintenance-service-type"
                value={serviceType}
                onChange={(event) => setServiceType(event.target.value)}
              >
                {MAINTENANCE_SERVICE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Due date"
              htmlFor="maintenance-due-date"
              error={errors.dueDate}
              hint="Optional"
              className="sm:col-span-2"
            >
              <Input
                id="maintenance-due-date"
                type="date"
                value={dueDate}
                onChange={(event) => {
                  setDueDate(event.target.value)
                  clearError('dueDate')
                }}
                aria-invalid={errors.dueDate ? true : undefined}
              />
            </Field>

            <Field
              label="Due odometer (km)"
              htmlFor="maintenance-due-odometer"
              error={errors.dueOdometer}
              hint="Optional"
              className="sm:col-span-2"
            >
              <Input
                id="maintenance-due-odometer"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={dueOdometer}
                onChange={(event) => {
                  setDueOdometer(event.target.value)
                  clearError('dueOdometer')
                }}
                placeholder="e.g. 26200"
                aria-invalid={errors.dueOdometer ? true : undefined}
              />
            </Field>

            <Field
              label="Status"
              htmlFor="maintenance-status"
              required
              hint="Overdue / due soon also auto-calculated"
              className="sm:col-span-2"
            >
              <Select
                id="maintenance-status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                {MAINTENANCE_STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Notes"
              htmlFor="maintenance-notes"
              hint="Optional — workshop ticket, parts, reminder…"
              className="sm:col-span-6"
            >
              <Textarea
                id="maintenance-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                placeholder="Anything the fleet team should know about this service"
              />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={false}
        title="Discard changes?"
        message="You have unsaved changes. Discard them?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        tone="secondary"
        onConfirm={() => {
          reset()
        }}
        onCancel={() => {}}
      />
    </>
  )
}
