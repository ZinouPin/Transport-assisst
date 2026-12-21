import { useSyncExternalStore } from 'react'
import { createSeedData, DATA_VERSION, DEFAULT_ROUTINE_TASKS } from '../data/seed'
import type {
  AppData,
  Driver,
  DriverStatus,
  Expense,
  FuelLog,
  HandoverNote,
  Incident,
  IncidentStatus,
  MaintenanceItem,
  RouteTemplate,
  RoutineTask,
  Site,
  Trip,
  TripDocuments,
  TripStatus,
  Vehicle,
  VehicleStatus,
} from '../types'
import { nowDateTime, todayISO } from './date'
import { emptyTripDocuments, normalizeTripDocuments } from './tripDocs'

export const STORAGE_KEY = 'transport-assistant:data:v1'

export type TripInput = Omit<Trip, 'id' | 'code' | 'endTime' | 'documents'> & {
  endTime?: string
  documents?: TripDocuments
}
export type VehicleInput = Omit<Vehicle, 'id'>
export type DriverInput = Omit<Driver, 'id'>
export type IncidentInput = Omit<Incident, 'id' | 'resolvedAt'>
export type HandoverInput = Omit<HandoverNote, 'id' | 'createdAt'>
export type RouteTemplateInput = Omit<RouteTemplate, 'id'>
export type FuelLogInput = Omit<FuelLog, 'id'>
export type MaintenanceItemInput = Omit<MaintenanceItem, 'id'>
export type RoutineTaskInput = Omit<RoutineTask, 'id'>
export type ExpenseInput = Omit<Expense, 'id'>
export type SiteInput = Omit<Site, 'id'>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function defaultRoutineTasks(): RoutineTask[] {
  return DEFAULT_ROUTINE_TASKS.map((task) => ({ ...task }))
}

/**
 * Normalises stored/imported data onto the current schema. Older v1 records
 * without the newer collections or trip fields are kept and backfilled with
 * safe defaults instead of being rejected or losing records.
 */
export function normalizeAppData(value: unknown): AppData | null {
  if (!isRecord(value)) return null
  if (
    value.version !== DATA_VERSION ||
    !Array.isArray(value.trips) ||
    !Array.isArray(value.vehicles) ||
    !Array.isArray(value.drivers) ||
    !Array.isArray(value.incidents) ||
    !Array.isArray(value.handovers)
  ) {
    return null
  }

  const trips: Trip[] = value.trips
    .filter(isRecord)
    .map((raw) => {
      const legacy = raw as unknown as Record<string, unknown>
      return {
        ...(legacy as unknown as Trip),
        endTime: typeof legacy.endTime === 'string' ? legacy.endTime : '',
        siteId: typeof legacy.siteId === 'string' ? legacy.siteId : '',
        documents: normalizeTripDocuments(legacy.documents),
      }
    })

  const routineChecksByDate: Record<string, string[]> = {}
  if (isRecord(value.routineChecksByDate)) {
    for (const [date, ids] of Object.entries(value.routineChecksByDate)) {
      if (Array.isArray(ids)) {
        routineChecksByDate[date] = ids.filter(
          (id): id is string => typeof id === 'string',
        )
      }
    }
  }

  const rawTasks = Array.isArray(value.routineTasks)
    ? value.routineTasks
    : null
  const routineTasks: RoutineTask[] = rawTasks
    ? rawTasks
        .filter(isRecord)
        .map((task) => ({
          id: typeof task.id === 'string' ? task.id : newId('task'),
          label: typeof task.label === 'string' ? task.label : '',
        }))
        .filter((task) => task.label.trim().length > 0)
    : defaultRoutineTasks()

  return {
    version: DATA_VERSION,
    trips,
    vehicles: value.vehicles as Vehicle[],
    drivers: value.drivers as Driver[],
    incidents: value.incidents as Incident[],
    handovers: value.handovers as HandoverNote[],
    routeTemplates: Array.isArray(value.routeTemplates)
      ? (value.routeTemplates as RouteTemplate[])
      : [],
    fuelLogs: Array.isArray(value.fuelLogs)
      ? (value.fuelLogs as FuelLog[])
      : [],
    maintenanceItems: Array.isArray(value.maintenanceItems)
      ? (value.maintenanceItems as MaintenanceItem[])
      : [],
    routineTasks,
    routineChecksByDate,
    expenses: Array.isArray(value.expenses)
      ? (value.expenses as Expense[])
      : [],
    sites: Array.isArray(value.sites) ? (value.sites as Site[]) : [],
    lastSaveTimestamp: (value as { lastSaveTimestamp: string }).lastSaveTimestamp ?? '',
    saveStatus: (value as { saveStatus: 'error' | 'saved' | 'saving' }).saveStatus ?? 'saved',
    handoverDraft: (value as { handoverDraft: string }).handoverDraft ?? '',
  }
}

function readStorage(): AppData | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return normalizeAppData(parsed)
  } catch {
    return null
  }
}

function persist(next: AppData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    // Track successful save

    // Emit update with save timestamp/status to all listeners
    for (const listener of listeners) {
      listener()
    }
  } catch {
    // Storage can be full or blocked (private mode); the app keeps working in memory.
    // Mark save as error so the UI can show a warning.
    // We'll update the saveStatus via the emit mechanism
  }
}

function initialData(): AppData {
  if (typeof window === 'undefined') return createSeedData()
  const stored = readStorage()
  if (stored) {
    // Ensure new auto-save fields exist in old stored data
    const enriched: AppData = {
      ...stored,
      lastSaveTimestamp: stored.lastSaveTimestamp ?? '',
      saveStatus: stored.saveStatus ?? 'saved',
      handoverDraft: stored.handoverDraft ?? '',
    }
    persist(enriched)
    return enriched
  }
  const seeded = createSeedData()
  // Initialize new auto-save fields
  seeded.lastSaveTimestamp = ''
  seeded.saveStatus = 'saved'
  seeded.handoverDraft = ''
  persist(seeded)
  return seeded
}

let data: AppData = initialData()
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function commit(next: AppData): void {
  data = next
  persist(next)
  // After persist, update save timestamp and status
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    data.lastSaveTimestamp = new Date().toISOString()
    data.saveStatus = 'saved'
  } catch {
    data.saveStatus = 'error'
  }
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): AppData {
  return data
}

/** Reactive read of the whole persisted dataset. */
export function useAppData(): AppData {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

if (typeof window !== 'undefined') {
  // Keep multiple open tabs in sync when one of them writes to localStorage.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return
    const next = readStorage()
    if (next) {
      data = next
      emit()
    }
  })
}

export function newId(prefix: string): string {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}-${uuid}`
}

function nextTripCode(trips: readonly Trip[]): string {
  let max = 1040
  for (const trip of trips) {
    const match = /^TRP-(\d+)$/.exec(trip.code)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `TRP-${max + 1}`
}

/* ------------------------------------------------------------------ Trips */

function completeTripInput(input: TripInput): TripInput {
  return {
    ...input,
    endTime: input.endTime ?? '',
    documents: input.documents
      ? normalizeTripDocuments(input.documents)
      : emptyTripDocuments(),
  }
}

export function addTrip(input: TripInput): Trip {
  const trip: Trip = {
    ...completeTripInput(input),
    endTime: input.endTime ?? '',
    documents: input.documents
      ? normalizeTripDocuments(input.documents)
      : emptyTripDocuments(),
    id: newId('trp'),
    code: nextTripCode(data.trips),
  }
  commit({ ...data, trips: [...data.trips, trip] })
  return trip
}

export function updateTrip(id: string, patch: TripInput): void {
  commit({
    ...data,
    trips: data.trips.map((trip) =>
      trip.id === id
        ? {
            ...trip,
            ...patch,
            endTime: patch.endTime ?? '',
            documents: patch.documents
              ? normalizeTripDocuments(patch.documents)
              : trip.documents ?? emptyTripDocuments(),
          }
        : trip,
    ),
  })
}

export function deleteTrip(id: string): void {
  commit({
    ...data,
    trips: data.trips.filter((trip) => trip.id !== id),
    incidents: data.incidents.map((incident) =>
      incident.tripId === id ? { ...incident, tripId: '' } : incident,
    ),
    expenses: data.expenses.map((expense) =>
      expense.tripId === id ? { ...expense, tripId: '' } : expense,
    ),
  })
}

export function setTripStatus(id: string, status: TripStatus): void {
  commit({
    ...data,
    trips: data.trips.map((trip) =>
      trip.id === id ? { ...trip, status } : trip,
    ),
  })
}

/** A validated trip row for CSV import. Missing `code` gets the next free ID. */
export type TripImportInput = TripInput & { code?: string }

/**
 * Adds several trips in one commit. Requested Trip IDs that already exist are
 * replaced by the next free code, so imports can never create duplicate codes.
 */
export function importTrips(rows: readonly TripImportInput[]): Trip[] {
  if (rows.length === 0) return []
  let trips = [...data.trips]
  const created: Trip[] = []
  for (const row of rows) {
    const { code: requestedCode, ...input } = row
    const code =
      requestedCode && !trips.some((trip) => trip.code === requestedCode)
        ? requestedCode
        : nextTripCode(trips)
    const trip: Trip = {
      ...input,
      endTime: input.endTime ?? '',
      documents: input.documents
        ? normalizeTripDocuments(input.documents)
        : emptyTripDocuments(),
      id: newId('trp'),
      code,
    }
    trips = [...trips, trip]
    created.push(trip)
  }
  commit({ ...data, trips })
  return created
}

/* --------------------------------------------------------------- Vehicles */

export function addVehicle(input: VehicleInput): Vehicle {
  const vehicle: Vehicle = { ...input, id: newId('veh') }
  commit({ ...data, vehicles: [...data.vehicles, vehicle] })
  return vehicle
}

export function updateVehicle(id: string, patch: VehicleInput): void {
  commit({
    ...data,
    vehicles: data.vehicles.map((vehicle) =>
      vehicle.id === id ? { ...vehicle, ...patch } : vehicle,
    ),
  })
}

export function deleteVehicle(id: string): void {
  commit({
    ...data,
    vehicles: data.vehicles.filter((vehicle) => vehicle.id !== id),
    trips: data.trips.map((trip) =>
      trip.vehicleId === id ? { ...trip, vehicleId: '' } : trip,
    ),
    incidents: data.incidents.map((incident) =>
      incident.vehicleId === id ? { ...incident, vehicleId: '' } : incident,
    ),
    fuelLogs: data.fuelLogs.map((log) =>
      log.vehicleId === id ? { ...log, vehicleId: '' } : log,
    ),
    maintenanceItems: data.maintenanceItems.map((item) =>
      item.vehicleId === id ? { ...item, vehicleId: '' } : item,
    ),
    expenses: data.expenses.map((expense) =>
      expense.vehicleId === id ? { ...expense, vehicleId: '' } : expense,
    ),
  })
}

export function setVehicleStatus(id: string, status: VehicleStatus): void {
  commit({
    ...data,
    vehicles: data.vehicles.map((vehicle) =>
      vehicle.id === id ? { ...vehicle, status } : vehicle,
    ),
  })
}

/**
 * Adds several vehicles in one commit. Plates are uppercased and any plate
 * already in the fleet is skipped (the CSV preview flags these as duplicates).
 */
export function importVehicles(rows: readonly VehicleInput[]): Vehicle[] {
  if (rows.length === 0) return []
  const plates = new Set(
    data.vehicles.map((vehicle) => vehicle.plate.trim().toUpperCase()),
  )
  const created: Vehicle[] = []
  for (const row of rows) {
    const plate = row.plate.trim().toUpperCase()
    if (plates.has(plate)) continue
    plates.add(plate)
    created.push({ ...row, plate, id: newId('veh') })
  }
  if (created.length === 0) return []
  commit({ ...data, vehicles: [...data.vehicles, ...created] })
  return created
}

/* ---------------------------------------------------------------- Drivers */

export function addDriver(input: DriverInput): Driver {
  const driver: Driver = { ...input, id: newId('drv') }
  commit({ ...data, drivers: [...data.drivers, driver] })
  return driver
}

export function updateDriver(id: string, patch: DriverInput): void {
  commit({
    ...data,
    drivers: data.drivers.map((driver) =>
      driver.id === id ? { ...driver, ...patch } : driver,
    ),
  })
}

export function deleteDriver(id: string): void {
  commit({
    ...data,
    drivers: data.drivers.filter((driver) => driver.id !== id),
    trips: data.trips.map((trip) =>
      trip.driverId === id ? { ...trip, driverId: '' } : trip,
    ),
  })
}

export function setDriverStatus(id: string, status: DriverStatus): void {
  commit({
    ...data,
    drivers: data.drivers.map((driver) =>
      driver.id === id ? { ...driver, status } : driver,
    ),
  })
}

/** Adds several drivers in one commit (used by the CSV importer). */
export function importDrivers(rows: readonly DriverInput[]): Driver[] {
  if (rows.length === 0) return []
  const created: Driver[] = rows.map((row) => ({
    ...row,
    id: newId('drv'),
  }))
  commit({ ...data, drivers: [...data.drivers, ...created] })
  return created
}

/* -------------------------------------------------------------- Incidents */

export function addIncident(input: IncidentInput): Incident {
  const incident: Incident = {
    ...input,
    id: newId('inc'),
    resolvedAt: input.status === 'Resolved' ? nowDateTime() : undefined,
  }
  commit({ ...data, incidents: [incident, ...data.incidents] })
  return incident
}

export function updateIncident(id: string, patch: IncidentInput): void {
  commit({
    ...data,
    incidents: data.incidents.map((incident) => {
      if (incident.id !== id) return incident
      const updated: Incident = { ...incident, ...patch }
      if (patch.status === 'Resolved') {
        updated.resolvedAt = incident.resolvedAt ?? nowDateTime()
      } else {
        delete updated.resolvedAt
      }
      return updated
    }),
  })
}

export function deleteIncident(id: string): void {
  commit({
    ...data,
    incidents: data.incidents.filter((incident) => incident.id !== id),
  })
}

export function setIncidentStatus(id: string, status: IncidentStatus): void {
  commit({
    ...data,
    incidents: data.incidents.map((incident) => {
      if (incident.id !== id) return incident
      const updated: Incident = { ...incident, status }
      if (status === 'Resolved') {
        updated.resolvedAt = incident.resolvedAt ?? nowDateTime()
      } else {
        delete updated.resolvedAt
      }
      return updated
    }),
  })
}

/* --------------------------------------------------------------- Handover */

export function addHandover(input: HandoverInput): HandoverNote {
  const note: HandoverNote = {
    ...input,
    id: newId('hon'),
    createdAt: nowDateTime(),
  }
  commit({ ...data, handovers: [note, ...data.handovers] })
  return note
}

export function deleteHandover(id: string): void {
  commit({
    ...data,
    handovers: data.handovers.filter((note) => note.id !== id),
  })
}

/* --------------------------------------------------------- Route templates */

export function addRouteTemplate(input: RouteTemplateInput): RouteTemplate {
  const template: RouteTemplate = { ...input, id: newId('rt') }
  commit({ ...data, routeTemplates: [...data.routeTemplates, template] })
  return template
}

export function updateRouteTemplate(
  id: string,
  patch: RouteTemplateInput,
): void {
  commit({
    ...data,
    routeTemplates: data.routeTemplates.map((template) =>
      template.id === id ? { ...template, ...patch } : template,
    ),
  })
}

export function deleteRouteTemplate(id: string): void {
  commit({
    ...data,
    routeTemplates: data.routeTemplates.filter(
      (template) => template.id !== id,
    ),
  })
}

/* -------------------------------------------------------------- Fuel & mileage */

export function addFuelLog(input: FuelLogInput): FuelLog {
  const log: FuelLog = { ...input, id: newId('fuel') }
  commit({ ...data, fuelLogs: [...data.fuelLogs, log] })
  return log
}

export function updateFuelLog(id: string, patch: FuelLogInput): void {
  commit({
    ...data,
    fuelLogs: data.fuelLogs.map((log) =>
      log.id === id ? { ...log, ...patch } : log,
    ),
  })
}

export function deleteFuelLog(id: string): void {
  commit({
    ...data,
    fuelLogs: data.fuelLogs.filter((log) => log.id !== id),
  })
}

/* -------------------------------------------------------------- Maintenance */

export function addMaintenanceItem(
  input: MaintenanceItemInput,
): MaintenanceItem {
  const item: MaintenanceItem = { ...input, id: newId('mnt') }
  commit({ ...data, maintenanceItems: [...data.maintenanceItems, item] })
  return item
}

export function updateMaintenanceItem(
  id: string,
  patch: MaintenanceItemInput,
): void {
  commit({
    ...data,
    maintenanceItems: data.maintenanceItems.map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    ),
  })
}

export function deleteMaintenanceItem(id: string): void {
  commit({
    ...data,
    maintenanceItems: data.maintenanceItems.filter((item) => item.id !== id),
  })
}

/* ------------------------------------------------------ Expenses & sites */

export function addExpense(input: ExpenseInput): Expense {
  const expense: Expense = { ...input, id: newId('exp') }
  commit({ ...data, expenses: [expense, ...data.expenses] })
  return expense
}

export function updateExpense(id: string, patch: ExpenseInput): void {
  commit({
    ...data,
    expenses: data.expenses.map((expense) =>
      expense.id === id ? { ...expense, ...patch } : expense,
    ),
  })
}

export function deleteExpense(id: string): void {
  commit({
    ...data,
    expenses: data.expenses.filter((expense) => expense.id !== id),
  })
}

export function addSite(input: SiteInput): Site {
  const site: Site = { ...input, id: newId('site') }
  commit({ ...data, sites: [...data.sites, site] })
  return site
}

export function updateSite(id: string, patch: SiteInput): void {
  commit({
    ...data,
    sites: data.sites.map((site) =>
      site.id === id ? { ...site, ...patch } : site,
    ),
  })
}

export function deleteSite(id: string): void {
  commit({
    ...data,
    sites: data.sites.filter((site) => site.id !== id),
    trips: data.trips.map((trip) =>
      trip.siteId === id ? { ...trip, siteId: '' } : trip,
    ),
  })
}

/* --------------------------------------------------------- Daily routine */

export function addRoutineTask(label: string): RoutineTask {
  const task: RoutineTask = { id: newId('task'), label: label.trim() }
  commit({ ...data, routineTasks: [...data.routineTasks, task] })
  return task
}

export function deleteRoutineTask(id: string): void {
  const routineChecksByDate: Record<string, string[]> = {}
  for (const [date, ids] of Object.entries(data.routineChecksByDate)) {
    const remaining = ids.filter((taskId) => taskId !== id)
    if (remaining.length > 0) routineChecksByDate[date] = remaining
  }
  commit({
    ...data,
    routineTasks: data.routineTasks.filter((task) => task.id !== id),
    routineChecksByDate,
  })
}

export function toggleRoutineTask(
  taskId: string,
  date: string = todayISO(),
): void {
  const current = data.routineChecksByDate[date] ?? []
  const nextIds = current.includes(taskId)
    ? current.filter((id) => id !== taskId)
    : [...current, taskId]
  const routineChecksByDate = { ...data.routineChecksByDate }
  if (nextIds.length > 0) routineChecksByDate[date] = nextIds
  else delete routineChecksByDate[date]
  commit({ ...data, routineChecksByDate })
}

/* ------------------------------------------------------------------ Reset */

/** Restores the demo dataset, re-anchored to the current date. */
export function resetDemoData(): void {
  commit(createSeedData())
}

/**
 * Replaces all app data with a previously validated backup. Callers should
 * validate the JSON first (see `parseBackup` in `src/lib/backup.ts`).
 */
export function replaceAppData(next: AppData): void {
  const normalized = normalizeAppData(next) ?? createSeedData()
  commit(normalized)
}
