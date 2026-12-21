import { useSyncExternalStore } from 'react'
import { DATA_VERSION, DEFAULT_ROUTINE_TASKS } from '../data/seed'
import type {
  AppData,
  Driver,
  Expense,
  FuelLog,
  HandoverNote,
  Incident,
  MaintenanceItem,
  RouteTemplate,
  RoutineTask,
  Site,
  Trip,
  Vehicle,
} from '../types'
import {
  DRIVER_STATUSES,
  EXPENSE_CATEGORIES,
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  MAINTENANCE_SERVICE_TYPES,
  MAINTENANCE_STATUSES,
  SHIFTS,
  TRIP_DOCUMENTS,
  TRIP_STATUSES,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
} from '../types'
import { parseISODate, toISODate } from './date'
import { normalizeTripDocuments } from './tripDocs'

/**
 * JSON backup format
 * ------------------
 * A backup is a plain JSON document containing the full app state plus a
 * format marker, the schema version (`DATA_VERSION`) and an ISO export time.
 * Only files with the matching marker and schema version are accepted.
 */
export interface BackupFile {
  application: 'transport-assistant'
  kind: 'backup'
  version: number
  exportedAt: string
  trips: Trip[]
  vehicles: Vehicle[]
  drivers: Driver[]
  incidents: Incident[]
  handovers: HandoverNote[]
  routeTemplates: RouteTemplate[]
  fuelLogs: FuelLog[]
  maintenanceItems: MaintenanceItem[]
  routineTasks: RoutineTask[]
  routineChecksByDate: Record<string, string[]>
  expenses: Expense[]
  sites: Site[]
}

export type BackupParseResult =
  | { ok: true; data: AppData; exportedAt: string; version: number }
  | { ok: false; error: string }

export const BACKUP_META_KEY = 'transport-assistant:backup-meta:v1'

export interface BackupMeta {
  /** ISO timestamp of the last successful JSON backup export on this device. */
  lastBackupAt: string
}

/** `transport-assistant-backup-YYYY-MM-DD.json` */
export function backupFilename(date: Date = new Date()): string {
  return `transport-assistant-backup-${toISODate(date)}.json`
}

export function createBackupFile(data: AppData): BackupFile {
  return {
    application: 'transport-assistant',
    kind: 'backup',
    version: DATA_VERSION,
    exportedAt: new Date().toISOString(),
    trips: data.trips,
    vehicles: data.vehicles,
    drivers: data.drivers,
    incidents: data.incidents,
    handovers: data.handovers,
    routeTemplates: data.routeTemplates,
    fuelLogs: data.fuelLogs,
    maintenanceItems: data.maintenanceItems,
    routineTasks: data.routineTasks,
    routineChecksByDate: data.routineChecksByDate,
    expenses: data.expenses,
    sites: data.sites,
  }
}

export function serializeBackup(data: AppData): string {
  return `${JSON.stringify(createBackupFile(data), null, 2)}\n`
}

/* ------------------------------------------------------------- Validation */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isOneOf<T extends string>(
  options: readonly T[],
  value: unknown,
): value is T {
  return (
    typeof value === 'string' && (options as readonly string[]).includes(value)
  )
}

function isISODate(value: unknown): value is string {
  return typeof value === 'string' && parseISODate(value) !== null
}

function isLocalDateTime(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) return false
  const datePart = match[1]
  const hours = Number(match[2])
  const minutes = Number(match[3])
  if (!datePart || parseISODate(datePart) === null) return false
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59
}

function validateTrip(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isNonEmptyString(value.code)) {
    return `${path}.code must be non-empty text.`
  }
  if (!isISODate(value.date)) {
    return `${path}.date must be a valid date (YYYY-MM-DD).`
  }
  if (
    typeof value.time !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time)
  ) {
    return `${path}.time must be a 24-hour time (HH:MM).`
  }
  if (!isNonEmptyString(value.from)) {
    return `${path}.from must be non-empty text.`
  }
  if (!isNonEmptyString(value.to)) return `${path}.to must be non-empty text.`
  if (!isString(value.driverId)) return `${path}.driverId must be text.`
  if (!isString(value.vehicleId)) return `${path}.vehicleId must be text.`
  if (!isOneOf(TRIP_STATUSES, value.status)) {
    return `${path}.status must be one of: ${TRIP_STATUSES.join(', ')}.`
  }
  if (!isString(value.notes)) return `${path}.notes must be text.`
  if (
    value.endTime !== undefined &&
    value.endTime !== '' &&
    (typeof value.endTime !== 'string' ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.endTime))
  ) {
    return `${path}.endTime must be a 24-hour time (HH:MM).`
  }
  if (value.documents !== undefined) {
    if (!isRecord(value.documents)) {
      return `${path}.documents must be an object.`
    }
    for (const key of TRIP_DOCUMENTS) {
      const flag = value.documents[key]
      if (flag !== undefined && typeof flag !== 'boolean') {
        return `${path}.documents.${key} must be true or false.`
      }
    }
  }
  if (value.siteId !== undefined && !isString(value.siteId)) {
    return `${path}.siteId must be text.`
  }
  return null
}

function validateRouteTemplate(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isNonEmptyString(value.name)) {
    return `${path}.name must be non-empty text.`
  }
  if (!isNonEmptyString(value.from)) {
    return `${path}.from must be non-empty text.`
  }
  if (!isNonEmptyString(value.to)) return `${path}.to must be non-empty text.`
  if (
    typeof value.startTime !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.startTime)
  ) {
    return `${path}.startTime must be a 24-hour time (HH:MM).`
  }
  if (
    typeof value.endTime !== 'string' ||
    (value.endTime !== '' &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.endTime))
  ) {
    return `${path}.endTime must be empty or a 24-hour time (HH:MM).`
  }
  if (!isOneOf(VEHICLE_TYPES, value.vehicleType)) {
    return `${path}.vehicleType must be one of: ${VEHICLE_TYPES.join(', ')}.`
  }
  if (!isString(value.notes)) return `${path}.notes must be text.`
  return null
}

function validateFuelLog(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isISODate(value.date)) {
    return `${path}.date must be a valid date (YYYY-MM-DD).`
  }
  if (!isString(value.vehicleId)) return `${path}.vehicleId must be text.`
  if (
    typeof value.odometer !== 'number' ||
    !Number.isFinite(value.odometer) ||
    value.odometer < 0
  ) {
    return `${path}.odometer must be a non-negative number.`
  }
  if (
    typeof value.liters !== 'number' ||
    !Number.isFinite(value.liters) ||
    value.liters <= 0
  ) {
    return `${path}.liters must be a positive number.`
  }
  if (
    typeof value.totalCost !== 'number' ||
    !Number.isFinite(value.totalCost) ||
    value.totalCost < 0
  ) {
    return `${path}.totalCost must be a non-negative number.`
  }
  if (!isString(value.stationNotes)) {
    return `${path}.stationNotes must be text.`
  }
  return null
}

function validateMaintenanceItem(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isString(value.vehicleId)) return `${path}.vehicleId must be text.`
  if (!isOneOf(MAINTENANCE_SERVICE_TYPES, value.serviceType)) {
    return `${path}.serviceType must be one of: ${MAINTENANCE_SERVICE_TYPES.join(', ')}.`
  }
  if (
    value.dueDate !== undefined &&
    value.dueDate !== '' &&
    !isISODate(value.dueDate)
  ) {
    return `${path}.dueDate must be a valid date (YYYY-MM-DD).`
  }
  if (
    value.dueOdometer !== undefined &&
    (typeof value.dueOdometer !== 'number' ||
      !Number.isFinite(value.dueOdometer) ||
      value.dueOdometer < 0)
  ) {
    return `${path}.dueOdometer must be a non-negative number.`
  }
  if (!isOneOf(MAINTENANCE_STATUSES, value.status)) {
    return `${path}.status must be one of: ${MAINTENANCE_STATUSES.join(', ')}.`
  }
  if (!isString(value.notes)) return `${path}.notes must be text.`
  return null
}

function validateRoutineTask(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isNonEmptyString(value.label)) {
    return `${path}.label must be non-empty text.`
  }
  return null
}

function validateExpense(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isISODate(value.date)) {
    return `${path}.date must be a valid date (YYYY-MM-DD).`
  }
  if (!isOneOf(EXPENSE_CATEGORIES, value.category)) {
    return `${path}.category must be one of: ${EXPENSE_CATEGORIES.join(', ')}.`
  }
  if (!isString(value.vehicleId)) return `${path}.vehicleId must be text.`
  if (!isString(value.tripId)) return `${path}.tripId must be text.`
  if (
    typeof value.amount !== 'number' ||
    !Number.isFinite(value.amount) ||
    value.amount < 0
  ) {
    return `${path}.amount must be a non-negative number.`
  }
  if (!isString(value.reference)) {
    return `${path}.reference must be text.`
  }
  if (!isString(value.notes)) return `${path}.notes must be text.`
  return null
}

function validateSite(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isNonEmptyString(value.name)) {
    return `${path}.name must be non-empty text.`
  }
  if (!isString(value.address)) return `${path}.address must be text.`
  if (!isString(value.contactName)) {
    return `${path}.contactName must be text.`
  }
  if (!isString(value.contactPhone)) {
    return `${path}.contactPhone must be text.`
  }
  if (!isString(value.instructions)) {
    return `${path}.instructions must be text.`
  }
  if (!isString(value.notes)) return `${path}.notes must be text.`
  return null
}

function validateVehicle(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isNonEmptyString(value.plate)) {
    return `${path}.plate must be non-empty text.`
  }
  if (!isOneOf(VEHICLE_TYPES, value.type)) {
    return `${path}.type must be one of: ${VEHICLE_TYPES.join(', ')}.`
  }
  if (!isOneOf(VEHICLE_STATUSES, value.status)) {
    return `${path}.status must be one of: ${VEHICLE_STATUSES.join(', ')}.`
  }
  if (!isString(value.model)) return `${path}.model must be text.`
  if (!isISODate(value.insuranceExpiry)) {
    return `${path}.insuranceExpiry must be a valid date (YYYY-MM-DD).`
  }
  if (!isISODate(value.inspectionExpiry)) {
    return `${path}.inspectionExpiry must be a valid date (YYYY-MM-DD).`
  }
  return null
}

function validateDriver(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isNonEmptyString(value.name)) {
    return `${path}.name must be non-empty text.`
  }
  if (!isNonEmptyString(value.phone)) {
    return `${path}.phone must be non-empty text.`
  }
  if (!isISODate(value.licenseExpiry)) {
    return `${path}.licenseExpiry must be a valid date (YYYY-MM-DD).`
  }
  if (!isOneOf(DRIVER_STATUSES, value.status)) {
    return `${path}.status must be one of: ${DRIVER_STATUSES.join(', ')}.`
  }
  return null
}

function validateIncident(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isNonEmptyString(value.title)) {
    return `${path}.title must be non-empty text.`
  }
  if (!isOneOf(INCIDENT_CATEGORIES, value.category)) {
    return `${path}.category must be one of: ${INCIDENT_CATEGORIES.join(', ')}.`
  }
  if (!isOneOf(INCIDENT_SEVERITIES, value.severity)) {
    return `${path}.severity must be one of: ${INCIDENT_SEVERITIES.join(', ')}.`
  }
  if (!isOneOf(INCIDENT_STATUSES, value.status)) {
    return `${path}.status must be one of: ${INCIDENT_STATUSES.join(', ')}.`
  }
  if (!isString(value.tripId)) return `${path}.tripId must be text.`
  if (!isString(value.vehicleId)) return `${path}.vehicleId must be text.`
  if (!isString(value.description)) {
    return `${path}.description must be text.`
  }
  if (!isLocalDateTime(value.reportedAt)) {
    return `${path}.reportedAt must be a local date-time (YYYY-MM-DDTHH:mm).`
  }
  if (value.resolvedAt !== undefined && !isLocalDateTime(value.resolvedAt)) {
    return `${path}.resolvedAt must be a local date-time (YYYY-MM-DDTHH:mm).`
  }
  return null
}

function validateHandover(value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path} must be an object.`
  if (!isNonEmptyString(value.id)) return `${path}.id must be non-empty text.`
  if (!isISODate(value.date)) {
    return `${path}.date must be a valid date (YYYY-MM-DD).`
  }
  if (!isOneOf(SHIFTS, value.shift)) {
    return `${path}.shift must be one of: ${SHIFTS.join(', ')}.`
  }
  if (!isNonEmptyString(value.author)) {
    return `${path}.author must be non-empty text.`
  }
  if (!isNonEmptyString(value.notes)) {
    return `${path}.notes must be non-empty text.`
  }
  if (!isLocalDateTime(value.createdAt)) {
    return `${path}.createdAt must be a local date-time (YYYY-MM-DDTHH:mm).`
  }
  return null
}

function validateList(
  value: unknown,
  path: string,
  validateItem: (item: unknown, itemPath: string) => string | null,
): string | null {
  if (!Array.isArray(value)) return `${path} must be a list.`
  for (let index = 0; index < value.length; index += 1) {
    const error = validateItem(value[index], `${path}[${index}]`)
    if (error) return error
  }
  return null
}

function findDuplicate(
  values: readonly string[],
): { index: number; value: string } | null {
  const seen = new Set<string>()
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index] ?? ''
    if (seen.has(value)) return { index, value }
    seen.add(value)
  }
  return null
}

function validateUniqueness(
  root: Record<string, unknown>,
): string | null {
  const trips = root.trips as Trip[]
  const vehicles = root.vehicles as Vehicle[]
  const drivers = root.drivers as Driver[]
  const incidents = root.incidents as Incident[]
  const handovers = root.handovers as HandoverNote[]

  const duplicateTripId = findDuplicate(trips.map((trip) => trip.id))
  if (duplicateTripId) {
    return `trips[${duplicateTripId.index}].id duplicates "${duplicateTripId.value}".`
  }
  const duplicateTripCode = findDuplicate(
    trips.map((trip) => trip.code.trim().toUpperCase()),
  )
  if (duplicateTripCode) {
    return `trips[${duplicateTripCode.index}].code duplicates "${duplicateTripCode.value}".`
  }
  const duplicateVehicleId = findDuplicate(vehicles.map((vehicle) => vehicle.id))
  if (duplicateVehicleId) {
    return `vehicles[${duplicateVehicleId.index}].id duplicates "${duplicateVehicleId.value}".`
  }
  const duplicatePlate = findDuplicate(
    vehicles.map((vehicle) => vehicle.plate.trim().toUpperCase()),
  )
  if (duplicatePlate) {
    return `vehicles[${duplicatePlate.index}].plate duplicates "${duplicatePlate.value}".`
  }
  const duplicateDriverId = findDuplicate(drivers.map((driver) => driver.id))
  if (duplicateDriverId) {
    return `drivers[${duplicateDriverId.index}].id duplicates "${duplicateDriverId.value}".`
  }
  const duplicateIncidentId = findDuplicate(incidents.map((incident) => incident.id))
  if (duplicateIncidentId) {
    return `incidents[${duplicateIncidentId.index}].id duplicates "${duplicateIncidentId.value}".`
  }
  const duplicateHandoverId = findDuplicate(handovers.map((handover) => handover.id))
  if (duplicateHandoverId) {
    return `handovers[${duplicateHandoverId.index}].id duplicates "${duplicateHandoverId.value}".`
  }
  const routeTemplates = Array.isArray(root.routeTemplates)
    ? (root.routeTemplates as RouteTemplate[])
    : []
  const duplicateTemplateId = findDuplicate(
    routeTemplates.map((template) => template.id),
  )
  if (duplicateTemplateId) {
    return `routeTemplates[${duplicateTemplateId.index}].id duplicates "${duplicateTemplateId.value}".`
  }
  const fuelLogs = Array.isArray(root.fuelLogs) ? (root.fuelLogs as FuelLog[]) : []
  const duplicateFuelId = findDuplicate(fuelLogs.map((log) => log.id))
  if (duplicateFuelId) {
    return `fuelLogs[${duplicateFuelId.index}].id duplicates "${duplicateFuelId.value}".`
  }
  const maintenanceItems = Array.isArray(root.maintenanceItems)
    ? (root.maintenanceItems as MaintenanceItem[])
    : []
  const duplicateMaintenanceId = findDuplicate(
    maintenanceItems.map((item) => item.id),
  )
  if (duplicateMaintenanceId) {
    return `maintenanceItems[${duplicateMaintenanceId.index}].id duplicates "${duplicateMaintenanceId.value}".`
  }
  const routineTasks = Array.isArray(root.routineTasks)
    ? (root.routineTasks as RoutineTask[])
    : []
  const duplicateRoutineId = findDuplicate(routineTasks.map((task) => task.id))
  if (duplicateRoutineId) {
    return `routineTasks[${duplicateRoutineId.index}].id duplicates "${duplicateRoutineId.value}".`
  }
  const expenses = Array.isArray(root.expenses)
    ? (root.expenses as Expense[])
    : []
  const duplicateExpenseId = findDuplicate(
    expenses.map((expense) => expense.id),
  )
  if (duplicateExpenseId) {
    return `expenses[${duplicateExpenseId.index}].id duplicates "${duplicateExpenseId.value}".`
  }
  const sites = Array.isArray(root.sites) ? (root.sites as Site[]) : []
  const duplicateSiteId = findDuplicate(sites.map((site) => site.id))
  if (duplicateSiteId) {
    return `sites[${duplicateSiteId.index}].id duplicates "${duplicateSiteId.value}".`
  }
  return null
}

function normalizeBackupTrip(raw: Trip): Trip {
  return {
    ...raw,
    endTime: typeof raw.endTime === 'string' ? raw.endTime : '',
    siteId: typeof raw.siteId === 'string' ? raw.siteId : '',
    documents: normalizeTripDocuments(raw.documents),
  }
}

function normalizeRoutineChecks(value: unknown): Record<string, string[]> {
  const result: Record<string, string[]> = {}
  if (!isRecord(value)) return result
  for (const [date, ids] of Object.entries(value)) {
    if (!Array.isArray(ids)) continue
    result[date] = ids.filter((id): id is string => typeof id === 'string')
  }
  return result
}

/**
 * Validates a backup JSON string completely before it can replace app state.
 * Returns a user-facing error message instead of throwing on any bad input.
 */
export function parseBackup(rawText: string): BackupParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText) as unknown
  } catch {
    return {
      ok: false,
      error:
        'This file is not valid JSON. Choose a backup exported from Transport Assistant.',
    }
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      error: 'This file does not contain a Transport Assistant backup.',
    }
  }

  if (parsed.application !== 'transport-assistant' || parsed.kind !== 'backup') {
    return {
      ok: false,
      error:
        'This JSON file is not a Transport Assistant backup. Choose a file exported with "Export backup (JSON)".',
    }
  }

  if (typeof parsed.version !== 'number') {
    return { ok: false, error: 'The backup is missing its schema version.' }
  }
  if (parsed.version !== DATA_VERSION) {
    return {
      ok: false,
      error: `This backup uses schema version ${parsed.version}, but this app expects version ${DATA_VERSION}.`,
    }
  }

  if (
    typeof parsed.exportedAt !== 'string' ||
    Number.isNaN(Date.parse(parsed.exportedAt))
  ) {
    return {
      ok: false,
      error: 'The backup is missing a valid export timestamp.',
    }
  }

  const checks: Array<{
    key: 'trips' | 'vehicles' | 'drivers' | 'incidents' | 'handovers'
    validate: (item: unknown, path: string) => string | null
  }> = [
    { key: 'trips', validate: validateTrip },
    { key: 'vehicles', validate: validateVehicle },
    { key: 'drivers', validate: validateDriver },
    { key: 'incidents', validate: validateIncident },
    { key: 'handovers', validate: validateHandover },
  ]

  for (const check of checks) {
    const error = validateList(parsed[check.key], check.key, check.validate)
    if (error) return { ok: false, error: `Invalid backup data: ${error}` }
  }

  // Newer collections are optional for backward compatibility with older v1
  // backups. When present they are validated strictly; when absent they default.
  const optionalCollections: Array<{
    key:
      | 'routeTemplates'
      | 'fuelLogs'
      | 'maintenanceItems'
      | 'routineTasks'
      | 'expenses'
      | 'sites'
    validate: (item: unknown, path: string) => string | null
  }> = [
    { key: 'routeTemplates', validate: validateRouteTemplate },
    { key: 'fuelLogs', validate: validateFuelLog },
    { key: 'maintenanceItems', validate: validateMaintenanceItem },
    { key: 'routineTasks', validate: validateRoutineTask },
    { key: 'expenses', validate: validateExpense },
    { key: 'sites', validate: validateSite },
  ]
  for (const check of optionalCollections) {
    if (parsed[check.key] === undefined) continue
    const error = validateList(parsed[check.key], check.key, check.validate)
    if (error) return { ok: false, error: `Invalid backup data: ${error}` }
  }

  if (parsed.routineChecksByDate !== undefined) {
    if (!isRecord(parsed.routineChecksByDate)) {
      return {
        ok: false,
        error: 'Invalid backup data: routineChecksByDate must be an object.',
      }
    }
    for (const [date, ids] of Object.entries(parsed.routineChecksByDate)) {
      if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
        return {
          ok: false,
          error: `Invalid backup data: routineChecksByDate.${date} must be a list of task IDs.`,
        }
      }
    }
  }

  const duplicateError = validateUniqueness(parsed)
  if (duplicateError) {
    return { ok: false, error: `Invalid backup data: ${duplicateError}` }
  }

  return {
    ok: true,
    version: parsed.version,
    exportedAt: parsed.exportedAt,
    data: {
      version: DATA_VERSION,
      trips: (parsed.trips as Trip[]).map(normalizeBackupTrip),
      vehicles: parsed.vehicles as Vehicle[],
      drivers: parsed.drivers as Driver[],
      incidents: parsed.incidents as Incident[],
      handovers: parsed.handovers as HandoverNote[],
      routeTemplates: Array.isArray(parsed.routeTemplates)
        ? (parsed.routeTemplates as RouteTemplate[])
        : [],
      fuelLogs: Array.isArray(parsed.fuelLogs)
        ? (parsed.fuelLogs as FuelLog[])
        : [],
      maintenanceItems: Array.isArray(parsed.maintenanceItems)
        ? (parsed.maintenanceItems as MaintenanceItem[])
        : [],
      routineTasks: (() => {
        if (Array.isArray(parsed.routineTasks) && parsed.routineTasks.every((t) => typeof t === 'object' && t !== null)) {
          return parsed.routineTasks as RoutineTask[]
        }
        return DEFAULT_ROUTINE_TASKS.map((task) => ({ ...task }))
      })(),
      routineChecksByDate: normalizeRoutineChecks(parsed.routineChecksByDate),
      expenses: Array.isArray(parsed.expenses)
        ? (parsed.expenses as Expense[])
        : [],
      sites: Array.isArray(parsed.sites) ? (parsed.sites as Site[]) : [],
      lastSaveTimestamp: (parsed as { lastSaveTimestamp: string }).lastSaveTimestamp ?? '',
      saveStatus:
        (parsed as { saveStatus: 'error' | 'saved' | 'saving' }).saveStatus ?? 'saved',
      handoverDraft: (parsed as { handoverDraft: string }).handoverDraft ?? '',
    },
  }
}

/* ---------------------------------------------------------------- Download */

/** Downloads the full app state as a JSON backup. Returns the filename used. */
export function downloadBackup(data: AppData): string {
  const filename = backupFilename()
  const blob = new Blob([serializeBackup(data)], {
    type: 'application/json;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
  return filename
}

/* ------------------------------------------------------------ Backup meta */

function readMeta(): BackupMeta | null {
  try {
    const raw = window.localStorage.getItem(BACKUP_META_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (
      isRecord(parsed) &&
      typeof parsed.lastBackupAt === 'string' &&
      !Number.isNaN(Date.parse(parsed.lastBackupAt))
    ) {
      return { lastBackupAt: parsed.lastBackupAt }
    }
    return null
  } catch {
    return null
  }
}

let meta: BackupMeta | null =
  typeof window === 'undefined' ? null : readMeta()
const metaListeners = new Set<() => void>()

function emitMeta(): void {
  for (const listener of metaListeners) listener()
}

function subscribeMeta(listener: () => void): () => void {
  metaListeners.add(listener)
  return () => {
    metaListeners.delete(listener)
  }
}

function getMetaSnapshot(): BackupMeta | null {
  return meta
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== BACKUP_META_KEY) return
    meta = readMeta()
    emitMeta()
  })
}

/** Records a successful backup export in localStorage and notifies subscribers. */
export function markBackupExported(date: Date = new Date()): BackupMeta {
  const next: BackupMeta = { lastBackupAt: date.toISOString() }
  meta = next
  try {
    window.localStorage.setItem(BACKUP_META_KEY, JSON.stringify(next))
  } catch {
    // Storage can be full or blocked; the in-memory timestamp still shows.
  }
  emitMeta()
  return next
}

/** Reactive read of the last-backup metadata (kept outside the main data blob). */
export function useBackupMeta(): BackupMeta | null {
  return useSyncExternalStore(subscribeMeta, getMetaSnapshot, getMetaSnapshot)
}

const BACKUP_TIME_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function formatBackupTimestamp(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : BACKUP_TIME_FMT.format(date)
}
