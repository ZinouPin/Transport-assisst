import {
  ArrowRight,
  CalendarClock,
  ChevronRight,
  CircleCheck,
  ClockAlert,
  IdCard,
  ListChecks,
  Navigation,
  Plus,
  Printer,
  ShieldCheck,
  Siren,
  Trash2,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Input } from '../components/Form'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  PageHeader,
} from '../components/ui'
import { cx } from '../lib/cx'
import {
  formatDate,
  formatLongDate,
  formatRelativeDateTime,
  todayISO,
} from '../lib/date'
import {
  INCIDENT_STATUS_TONE,
  SEVERITY_TONE,
  TRIP_STATUS_TONE,
  countTripsByStatus,
  getDocumentAlerts,
  getUnresolvedIncidents,
  indexById,
  pluralize,
  sortTrips,
  type DocumentAlert,
} from '../lib/insights'
import {
  getMaintenanceAlerts,
  type MaintenanceAlert,
} from '../lib/maintenance'
import {
  addRoutineTask,
  deleteRoutineTask,
  toggleRoutineTask,
  useAppData,
} from '../lib/store'
import { completedWithMissingPaperwork, getOverdueTrips } from '../lib/trips'
import type {
  Incident,
  Page,
  RoutineTask,
  Trip,
  TripStatus,
  Vehicle,
} from '../types'

interface DashboardProps {
  onNavigate: (page: Page) => void
  onNewTrip: () => void
}

export function Dashboard({ onNavigate, onNewTrip }: DashboardProps) {
  const data = useAppData()
  const [today, setToday] = useState(todayISO)

  // Refresh the local date periodically so the daily routine checklist resets
  // automatically when the calendar date rolls over.
  useEffect(() => {
    const timer = window.setInterval(() => setToday(todayISO()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const todaysTrips = sortTrips(data.trips.filter((trip) => trip.date === today))
  const counts = countTripsByStatus(todaysTrips)
  const driversById = indexById(data.drivers)
  const vehiclesById = indexById(data.vehicles)

  const documentAlerts = getDocumentAlerts(data)
  const openIncidents = getUnresolvedIncidents(data.incidents)
  const overdueTrips = getOverdueTrips(data.trips)
  const maintenanceAlerts = getMaintenanceAlerts(data, today)
  const alertCount =
    documentAlerts.length +
    openIncidents.length +
    overdueTrips.length +
    maintenanceAlerts.length

  const routineTasks = data.routineTasks
  const checkedToday = (data.routineChecksByDate[today] ?? []).filter((id) =>
    routineTasks.some((task) => task.id === id),
  )
  const routineDone = checkedToday.length
  const routineTotal = routineTasks.length
  const routinePercent =
    routineTotal > 0 ? Math.round((routineDone / routineTotal) * 100) : 0
  const [newTask, setNewTask] = useState('')
  const [routineError, setRoutineError] = useState<string | null>(null)
  const [deletingTask, setDeletingTask] = useState<RoutineTask | null>(null)

  const stats: Array<{
    status: TripStatus
    icon: LucideIcon
    tileClass: string
    valueClass: string
    hint: string
  }> = [
    {
      status: 'Scheduled',
      icon: CalendarClock,
      tileClass: 'bg-blue-50 text-blue-600',
      valueClass: 'text-slate-900',
      hint: 'Departures planned for today',
    },
    {
      status: 'In Transit',
      icon: Navigation,
      tileClass: 'bg-violet-50 text-violet-600',
      valueClass: 'text-slate-900',
      hint: 'Vehicles currently on the road',
    },
    {
      status: 'Delayed',
      icon: TriangleAlert,
      tileClass: 'bg-amber-50 text-amber-600',
      valueClass: counts.Delayed > 0 ? 'text-amber-600' : 'text-slate-900',
      hint: 'Trips running behind schedule',
    },
    {
      status: 'Completed',
      icon: CircleCheck,
      tileClass: 'bg-emerald-50 text-emerald-600',
      valueClass: 'text-slate-900',
      hint: 'Trips finished today',
    },
  ]

  const handleAddTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const label = newTask.trim()
    if (!label) {
      setRoutineError('Enter a task description first.')
      return
    }
    addRoutineTask(label)
    setNewTask('')
    setRoutineError(null)
  }

  const confirmDeleteTask = () => {
    if (!deletingTask) return
    deleteRoutineTask(deletingTask.id)
    setDeletingTask(null)
  }

  return (
    <>
      <PageHeader
        title="Operations dashboard"
        description={`${formatLongDate(today)} · Today at a glance for Northline Transit.`}
        actions={
          <>
            <Button
              onClick={onNewTrip}
              title="Log a new trip right now (keyboard shortcut: N)"
            >
              <Plus className="size-4" aria-hidden="true" />
              New trip
              <kbd className="ml-0.5 hidden rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] leading-none font-bold sm:inline">
                N
              </kbd>
            </Button>
            <Button
              variant="secondary"
              onClick={() => window.print()}
              title="Print today's dispatch sheet or save it as a PDF"
            >
              <Printer className="size-4" aria-hidden="true" />
              Print sheet
            </Button>
            <Button variant="secondary" onClick={() => onNavigate('dispatch')}>
              <CalendarClock className="size-4" aria-hidden="true" />
              Open dispatch board
            </Button>
          </>
        }
      />

      {/* ------------------------------------------------------ Summary cards */}
      <section
        aria-label="Today's trip summary"
        className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        {stats.map((stat) => (
          <Card key={stat.status} className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {stat.status}
              </p>
              <span
                className={cx(
                  'flex size-9 shrink-0 items-center justify-center rounded-xl',
                  stat.tileClass,
                )}
              >
                <stat.icon className="size-4.5" aria-hidden="true" />
              </span>
            </div>
            <p
              className={cx(
                'mt-2 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl',
                stat.valueClass,
              )}
            >
              {counts[stat.status]}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {stat.hint}
            </p>
          </Card>
        ))}
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        {/* ------------------------------------------------- Today's schedule */}
        <Card className="xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-bold tracking-tight text-slate-900">
                Today&apos;s schedule
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {pluralize(todaysTrips.length, 'trip')} on the board for today
              </p>
            </div>
            <Button
              variant="soft"
              size="sm"
              onClick={() => onNavigate('dispatch')}
            >
              Manage trips
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>

          {todaysTrips.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="size-5" aria-hidden="true" />}
              title="No trips scheduled today"
              description="Add a trip on the Dispatch Board and it will show up here with live status counts."
              action={
                <Button onClick={onNewTrip}>
                  <Plus className="size-4" aria-hidden="true" />
                  New trip
                </Button>
              }
            />
          ) : (
            <ol className="divide-y divide-slate-100">
              {todaysTrips.map((trip) => (
                <TripRow
                  key={trip.id}
                  trip={trip}
                  driverName={
                    driversById.get(trip.driverId)?.name ?? 'Unassigned'
                  }
                  vehiclePlate={
                    vehiclesById.get(trip.vehicleId)?.plate ?? 'Unassigned'
                  }
                />
              ))}
            </ol>
          )}
        </Card>

        <div className="space-y-6 xl:col-span-2">
          {/* ---------------------------------------------------------- Alerts */}
          <Card>
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold tracking-tight text-slate-900">
                  Alerts
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Overdue trips, maintenance, document expiries &amp; open
                  incidents
                </p>
              </div>
              <span
                className={cx(
                  'inline-flex min-w-8 shrink-0 items-center justify-center rounded-full px-2.5 py-1 text-xs font-bold tabular-nums',
                  alertCount > 0
                    ? 'bg-red-50 text-red-700'
                    : 'bg-emerald-50 text-emerald-700',
                )}
              >
                {alertCount}
              </span>
            </div>

            {alertCount === 0 ? (
              <div className="flex flex-col items-center px-6 py-14 text-center">
                <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <CircleCheck className="size-6" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  All clear
                </p>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  No overdue trips, maintenance, expiring documents or open
                  incidents right now.
                </p>
              </div>
            ) : (
              <div className="space-y-4 p-3">
                <AlertGroup
                  title="Overdue trips"
                  count={overdueTrips.length}
                  icon={<ClockAlert className="size-3.5" aria-hidden="true" />}
                  actionLabel="Dispatch board"
                  onAction={() => onNavigate('dispatch')}
                  emptyText="No overdue trips. Every active trip is on schedule."
                >
                  {overdueTrips.map((trip) => (
                    <OverdueTripAlertRow
                      key={trip.id}
                      trip={trip}
                      onOpen={() => onNavigate('dispatch')}
                    />
                  ))}
                </AlertGroup>

                <AlertGroup
                  title="Maintenance"
                  count={maintenanceAlerts.length}
                  icon={<Wrench className="size-3.5" aria-hidden="true" />}
                  actionLabel="View fleet"
                  onAction={() => onNavigate('fleet')}
                  emptyText="No maintenance overdue or due soon."
                >
                  {maintenanceAlerts.map((alert) => (
                    <MaintenanceAlertRow
                      key={alert.id}
                      alert={alert}
                      onOpen={() => onNavigate('fleet')}
                    />
                  ))}
                </AlertGroup>

                <AlertGroup
                  title="Documents"
                  count={documentAlerts.length}
                  icon={<ShieldCheck className="size-3.5" aria-hidden="true" />}
                  actionLabel="View fleet"
                  onAction={() => onNavigate('fleet')}
                  emptyText="No document expiries in the next 30 days."
                >
                  {documentAlerts.map((alert) => (
                    <DocumentAlertRow
                      key={alert.id}
                      alert={alert}
                      onOpen={() => onNavigate('fleet')}
                    />
                  ))}
                </AlertGroup>

                <AlertGroup
                  title="Open incidents"
                  count={openIncidents.length}
                  icon={<Siren className="size-3.5" aria-hidden="true" />}
                  actionLabel="Incident log"
                  onAction={() => onNavigate('incidents')}
                  emptyText="No open incidents. Nice work."
                >
                  {openIncidents.map((incident) => (
                    <IncidentAlertRow
                      key={incident.id}
                      incident={incident}
                      onOpen={() => onNavigate('incidents')}
                    />
                  ))}
                </AlertGroup>
              </div>
            )}
          </Card>

          {/* --------------------------------------------------- Daily routine */}
          <Card>
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="flex items-center gap-1.5 text-base font-bold tracking-tight text-slate-900">
                  <ListChecks
                    className="size-4 text-brand-600"
                    aria-hidden="true"
                  />
                  Daily routine
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatLongDate(today)} · checks reset each day, tasks stay
                </p>
              </div>
              <span
                className={cx(
                  'inline-flex min-w-8 shrink-0 items-center justify-center rounded-full px-2.5 py-1 text-xs font-bold tabular-nums',
                  routineTotal > 0 && routineDone === routineTotal
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-600',
                )}
              >
                {routineDone}/{routineTotal}
              </span>
            </div>

            <div className="p-4">
              {routineTotal > 0 && (
                <div className="mb-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      <span className="font-semibold text-slate-700 tabular-nums">
                        {routineDone}
                      </span>{' '}
                      of {routineTotal} done
                    </span>
                    <span className="tabular-nums">{routinePercent}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Daily routine progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={routinePercent}
                    className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"
                  >
                    <div
                      className="h-full rounded-full bg-brand-500 transition-all"
                      style={{ width: `${routinePercent}%` }}
                    />
                  </div>
                </div>
              )}

              {routineTotal === 0 ? (
                <p className="mb-3 rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-500">
                  No routine tasks yet — add a task below to start your daily
                  checklist.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {routineTasks.map((task) => {
                    const checked = checkedToday.includes(task.id)
                    return (
                      <li
                        key={task.id}
                        className="group flex items-center gap-2 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-slate-50"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRoutineTask(task.id, today)}
                            className="size-4 shrink-0 rounded accent-brand-600"
                          />
                          <span
                            className={cx(
                              'min-w-0 text-sm leading-snug',
                              checked
                                ? 'text-slate-400 line-through'
                                : 'font-medium text-slate-700',
                            )}
                          >
                            {task.label}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setDeletingTask(task)}
                          aria-label={`Delete routine task ${task.label}`}
                          title="Delete task"
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}

              <form
                onSubmit={handleAddTask}
                noValidate
                className="mt-4 border-t border-slate-100 pt-3"
              >
                <div className="flex items-center gap-2">
                  <Input
                    id="routine-new-task"
                    value={newTask}
                    onChange={(event) => {
                      setNewTask(event.target.value)
                      setRoutineError(null)
                    }}
                    placeholder="Add a daily task…"
                    aria-label="New routine task"
                    aria-invalid={routineError ? true : undefined}
                    className="min-w-0 flex-1"
                  />
                  <Button type="submit" variant="secondary" size="sm">
                    <Plus className="size-3.5" aria-hidden="true" />
                    Add
                  </Button>
                </div>
                {routineError && (
                  <p
                    role="alert"
                    className="mt-1.5 text-xs font-medium text-red-700"
                  >
                    {routineError}
                  </p>
                )}
              </form>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={deletingTask !== null}
        title="Delete routine task?"
        message={
          deletingTask
            ? `"${deletingTask.label}" will be removed from your daily checklist. Past check history for this task is cleared too.`
            : ''
        }
        confirmLabel="Delete task"
        onConfirm={confirmDeleteTask}
        onCancel={() => setDeletingTask(null)}
      />
    </>
  )
}

/* ------------------------------------------------------------- Subcomponents */

function TripRow({
  trip,
  driverName,
  vehiclePlate,
}: {
  trip: Trip
  driverName: string
  vehiclePlate: string
}) {
  return (
    <li className="grid grid-cols-[3.25rem_1fr] items-start gap-3 px-5 py-3.5 sm:grid-cols-[4rem_1fr_auto] sm:items-center">
      <span className="pt-0.5 text-sm font-semibold tabular-nums text-slate-900 sm:pt-0">
        {trip.time}
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm leading-snug font-semibold text-slate-900 sm:flex-nowrap">
          <span className="sm:truncate">{trip.from}</span>
          <ArrowRight
            className="size-3.5 shrink-0 text-slate-400"
            aria-hidden="true"
          />
          <span className="sm:truncate">{trip.to}</span>
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-500 sm:truncate">
          {trip.code} · {driverName} · {vehiclePlate}
        </p>
        {completedWithMissingPaperwork(trip) && (
          <p className="mt-0.5 text-[11px] font-medium text-amber-700">
            Paperwork missing
          </p>
        )}
        <Badge
          tone={TRIP_STATUS_TONE[trip.status]}
          dot
          className="mt-2 sm:hidden"
        >
          {trip.status}
        </Badge>
      </div>
      <Badge
        tone={TRIP_STATUS_TONE[trip.status]}
        dot
        className="hidden sm:inline-flex"
      >
        {trip.status}
      </Badge>
    </li>
  )
}

/* --------------------------------------------------- Alert row subcomponents */

function OverdueTripAlertRow({
  trip,
  onOpen,
}: {
  trip: Trip
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-slate-50"
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
        <ClockAlert className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-slate-900">
            {trip.code} · {trip.from} → {trip.to}
          </span>
          <Badge tone="red">Overdue</Badge>
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">
          {trip.status} · {formatDate(trip.date)} at {trip.time}
          {trip.endTime ? `–${trip.endTime}` : ''}
        </span>
      </span>
      <ChevronRight
        className="mt-1.5 size-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500"
        aria-hidden="true"
      />
    </button>
  )
}

function MaintenanceAlertRow({
  alert,
  onOpen,
}: {
  alert: MaintenanceAlert
  onOpen: () => void
}) {
  const vehicle = alert.vehicle as Vehicle | undefined
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-slate-50"
    >
      <span
        className={cx(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
          alert.info.state === 'overdue'
            ? 'bg-red-50 text-red-600'
            : 'bg-amber-50 text-amber-600',
        )}
      >
        <Wrench className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-slate-900">
            {vehicle ? vehicle.plate : 'Unknown vehicle'} ·{' '}
            {alert.item.serviceType}
          </span>
          <Badge tone={alert.info.tone}>{alert.info.label}</Badge>
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">
          {alert.info.reason}
        </span>
      </span>
      <ChevronRight
        className="mt-1.5 size-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500"
        aria-hidden="true"
      />
    </button>
  )
}

function AlertGroup({
  title,
  count,
  icon,
  actionLabel,
  onAction,
  emptyText,
  children,
}: {
  title: string
  count: number
  icon: ReactNode
  actionLabel: string
  onAction: () => void
  emptyText: string
  children: ReactNode
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 px-2 pb-1.5">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {icon}
          {title}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">
            {count}
          </span>
        </h3>
        <button
          type="button"
          onClick={onAction}
          className="text-xs font-semibold text-brand-600 transition-colors hover:text-brand-800"
        >
          {actionLabel}
        </button>
      </div>
      {count === 0 ? (
        <p className="rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-500">
          {emptyText}
        </p>
      ) : (
        <div className="space-y-0.5">{children}</div>
      )}
    </div>
  )
}

const DOC_TILE_CLASS: Record<DocumentAlert['info']['level'], string> = {
  expired: 'bg-red-100 text-red-700',
  critical: 'bg-red-50 text-red-600',
  warning: 'bg-amber-50 text-amber-600',
  ok: 'bg-emerald-50 text-emerald-600',
}

function DocumentAlertRow({
  alert,
  onOpen,
}: {
  alert: DocumentAlert
  onOpen: () => void
}) {
  const icon =
    alert.document === 'Driving licence' ? (
      <IdCard className="size-4" aria-hidden="true" />
    ) : alert.document === 'Insurance' ? (
      <ShieldCheck className="size-4" aria-hidden="true" />
    ) : (
      <Wrench className="size-4" aria-hidden="true" />
    )

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-slate-50"
    >
      <span
        className={cx(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
          DOC_TILE_CLASS[alert.info.level],
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-slate-900">
            {alert.subject}
          </span>
          <Badge tone={alert.info.tone}>{alert.info.label}</Badge>
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">
          {alert.document} · {alert.detail} · due {formatDate(alert.expiryDate)}
        </span>
      </span>
      <ChevronRight
        className="mt-1.5 size-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500"
        aria-hidden="true"
      />
    </button>
  )
}

const SEVERITY_TILE_CLASS = {
  Low: 'bg-slate-100 text-slate-600',
  Medium: 'bg-amber-50 text-amber-600',
  High: 'bg-red-50 text-red-600',
  Critical: 'bg-red-100 text-red-700',
} as const

function IncidentAlertRow({
  incident,
  onOpen,
}: {
  incident: Incident
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-slate-50"
    >
      <span
        className={cx(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
          SEVERITY_TILE_CLASS[incident.severity],
        )}
      >
        <Siren className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge tone={SEVERITY_TONE[incident.severity]}>
            {incident.severity}
          </Badge>
          <Badge tone={INCIDENT_STATUS_TONE[incident.status]} dot>
            {incident.status}
          </Badge>
        </span>
        <span className="mt-1 block text-sm font-semibold text-slate-900">
          {incident.title}
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">
          {incident.category} · reported{' '}
          {formatRelativeDateTime(incident.reportedAt)}
        </span>
      </span>
      <ChevronRight
        className="mt-1.5 size-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500"
        aria-hidden="true"
      />
    </button>
  )
}
