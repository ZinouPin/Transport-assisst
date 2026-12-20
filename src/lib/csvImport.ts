import type {
  AppData,
  DriverStatus,
  TripStatus,
  VehicleStatus,
  VehicleType,
} from '../types'
import {
  DRIVER_STATUSES,
  TRIP_STATUSES,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
} from '../types'
import type { DriverInput, TripInput, VehicleInput } from './store'
import { parseCsv } from './csv'
import { parseISODate } from './date'

/* --------------------------------------------------------------- Types */

/** A validated trip row ready to import. A missing `code` is assigned on save. */
export interface TripCsvRow extends TripInput {
  code?: string
}
export type VehicleCsvRow = VehicleInput
export type DriverCsvRow = DriverInput

export interface CsvPreviewRow<T> {
  /** Spreadsheet row number (the header is row 1). */
  row: number
  title: string
  subtitle: string
  data: T
}

export interface CsvPreviewProblem {
  row: number
  title: string
  subtitle: string
  reasons: string[]
}

export interface CsvImportPreview<T> {
  totalRows: number
  valid: CsvPreviewRow<T>[]
  invalid: CsvPreviewProblem[]
  duplicates: CsvPreviewProblem[]
}

/* ------------------------------------------------------------- Templates */

export const TRIP_IMPORT_HEADERS = [
  'Trip ID',
  'Date',
  'Time',
  'From',
  'To',
  'Driver',
  'Vehicle',
  'Status',
  'Notes',
] as const
export const VEHICLE_IMPORT_HEADERS = [
  'Plate',
  'Type',
  'Status',
  'Model',
  'Insurance Expiry',
  'Inspection Expiry',
] as const
export const DRIVER_IMPORT_HEADERS = [
  'Name',
  'Phone',
  'Licence Expiry',
  'Status',
] as const

export const TRIP_TEMPLATE_FILENAME = 'trips-import-template.csv'
export const VEHICLE_TEMPLATE_FILENAME = 'vehicles-import-template.csv'
export const DRIVER_TEMPLATE_FILENAME = 'drivers-import-template.csv'

/* ------------------------------------------------------- Shared parsing */

const TRIP_FIELDS: Record<string, readonly string[]> = {
  tripId: ['tripid', 'id', 'tripcode'],
  date: ['date'],
  time: ['time', 'departuretime'],
  from: ['from', 'origin'],
  to: ['to', 'destination'],
  driver: ['driver', 'drivername'],
  vehicle: ['vehicle', 'vehicleplate'],
  status: ['status'],
  notes: ['notes', 'note'],
}

const VEHICLE_FIELDS: Record<string, readonly string[]> = {
  plate: ['plate', 'platenumber', 'registration'],
  type: ['type', 'vehicletype'],
  status: ['status'],
  model: ['model', 'make', 'makemodel'],
  insuranceExpiry: ['insuranceexpiry', 'insurance'],
  inspectionExpiry: ['inspectionexpiry', 'inspection'],
}

const DRIVER_FIELDS: Record<string, readonly string[]> = {
  name: ['name', 'fullname', 'driver', 'drivername'],
  phone: ['phone', 'phonenumber', 'tel', 'telephone', 'mobile'],
  licenseExpiry: ['licenceexpiry', 'licenseexpiry', 'licence', 'license'],
  status: ['status'],
}

const PHONE_PATTERN = /^\+?[\d\s().-]{6,20}$/

interface CsvDataRow {
  row: number
  cells: string[]
}

interface ParsedTable {
  columns: Record<string, number | undefined>
  rows: CsvDataRow[]
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function readTable(
  text: string,
  fields: Record<string, readonly string[]>,
): ParsedTable {
  const rawRows = parseCsv(text)
  if (rawRows.length === 0) {
    throw new Error(
      'The file is empty. Download the blank template, add rows under the header, then choose the file again.',
    )
  }

  const headerRow = rawRows[0] ?? []
  const normalized = headerRow.map(normalizeHeader)
  const columns: Record<string, number | undefined> = {}
  for (const [field, aliases] of Object.entries(fields)) {
    const index = normalized.findIndex((header) => aliases.includes(header))
    if (index !== -1) columns[field] = index
  }

  const rows = rawRows.slice(1).map((cells, index) => ({
    row: index + 2,
    cells,
  }))
  if (rows.length === 0) {
    throw new Error(
      'The CSV has a header row but no data rows yet. Add at least one row below the header and try again.',
    )
  }

  return { columns, rows }
}

function requireColumns(
  table: ParsedTable,
  requirements: ReadonlyArray<readonly [string, string]>,
): void {
  const missing = requirements
    .filter(([field]) => table.columns[field] === undefined)
    .map(([, label]) => label)
  if (missing.length > 0) {
    throw new Error(
      `Missing required column${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}. Use the blank template to get the right headers.`,
    )
  }
}

function cellOf(
  table: ParsedTable,
  cells: readonly string[],
  field: string,
): string {
  const index = table.columns[field]
  return index === undefined ? '' : (cells[index] ?? '').trim()
}

function matchOption<T extends string>(
  options: readonly T[],
  value: string,
): T | undefined {
  const needle = value.trim().toLowerCase()
  return options.find((option) => option.toLowerCase() === needle)
}

function parseTimeValue(value: string): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return `${String(hours).padStart(2, '0')}:${match[2]}`
}

function checkDate(issues: string[], label: string, value: string): void {
  if (!value) {
    issues.push(`${label} is required.`)
  } else if (!parseISODate(value)) {
    issues.push(
      `${label} "${value}" must be a valid date in YYYY-MM-DD format (e.g. 2026-12-20).`,
    )
  }
}

function compactJoin(parts: readonly (string | false | undefined)[]): string {
  return parts
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' · ')
}

/* ----------------------------------------------------------------- Trips */

/**
 * Validates trip rows against the current roster and vehicle list.
 * - Blank Trip IDs get the next free TRP-xxxx code.
 * - Unknown drivers/vehicles make the row invalid (left blank = unassigned).
 * - Existing or repeated Trip IDs are listed as duplicates and skipped.
 */
export function parseTripCsv(
  text: string,
  data: Pick<AppData, 'trips' | 'drivers' | 'vehicles'>,
): CsvImportPreview<TripCsvRow> {
  const table = readTable(text, TRIP_FIELDS)
  requireColumns(table, [
    ['date', 'Date'],
    ['time', 'Time'],
    ['from', 'From'],
    ['to', 'To'],
  ])

  const existingCodes = new Set(
    data.trips.map((trip) => trip.code.trim().toUpperCase()),
  )
  let maxCodeNumber = 1040
  for (const trip of data.trips) {
    const match = /^TRP-(\d+)$/i.exec(trip.code.trim())
    if (match) maxCodeNumber = Math.max(maxCodeNumber, Number(match[1]))
  }
  // Reserve explicit IDs from the file too, so a blank-ID row can never take
  // an ID that a later row in the same file explicitly asks for.
  for (const { cells } of table.rows) {
    const explicit = cellOf(table, cells, 'tripId').toUpperCase()
    const match = /^TRP-(\d+)$/.exec(explicit)
    if (match) maxCodeNumber = Math.max(maxCodeNumber, Number(match[1]))
  }

  const usedCodes = new Set(existingCodes)
  const valid: CsvPreviewRow<TripCsvRow>[] = []
  const invalid: CsvPreviewProblem[] = []
  const duplicates: CsvPreviewProblem[] = []

  for (const { row, cells } of table.rows) {
    const rawId = cellOf(table, cells, 'tripId')
    const explicitId = rawId.toUpperCase()
    const rawDate = cellOf(table, cells, 'date')
    const rawTime = cellOf(table, cells, 'time')
    const from = cellOf(table, cells, 'from')
    const to = cellOf(table, cells, 'to')
    const rawDriver = cellOf(table, cells, 'driver')
    const rawVehicle = cellOf(table, cells, 'vehicle')
    const rawStatus = cellOf(table, cells, 'status')
    const notes = cellOf(table, cells, 'notes')

    const issues: string[] = []

    if (!from) issues.push('From is required.')
    if (!to) issues.push('To is required.')
    if (from && to && from.toLowerCase() === to.toLowerCase()) {
      issues.push('To must be different from From.')
    }

    checkDate(issues, 'Date', rawDate)

    let time = ''
    if (!rawTime) {
      issues.push('Time is required.')
    } else {
      const parsedTime = parseTimeValue(rawTime)
      if (parsedTime) time = parsedTime
      else {
        issues.push(
          `Time "${rawTime}" must use 24-hour HH:MM format (e.g. 08:30).`,
        )
      }
    }

    let status: TripStatus = 'Scheduled'
    if (rawStatus) {
      const matched = matchOption(TRIP_STATUSES, rawStatus)
      if (matched) status = matched
      else {
        issues.push(
          `Status "${rawStatus}" is not valid. Use ${TRIP_STATUSES.join(', ')}.`,
        )
      }
    }

    let driverId = ''
    if (rawDriver && rawDriver.toLowerCase() !== 'unassigned') {
      const matches = data.drivers.filter(
        (driver) => driver.name.trim().toLowerCase() === rawDriver.toLowerCase(),
      )
      const firstDriver = matches[0]
      if (!firstDriver) {
        issues.push(
          `Driver "${rawDriver}" was not found in Fleet & Drivers. Add the driver first or leave the Driver cell blank.`,
        )
      } else if (matches.length > 1) {
        issues.push(
          `Driver "${rawDriver}" matches more than one driver. Use a unique name or leave the Driver cell blank.`,
        )
      } else {
        driverId = firstDriver.id
      }
    }

    let vehicleId = ''
    if (rawVehicle && rawVehicle.toLowerCase() !== 'unassigned') {
      const plate = rawVehicle
        .replace(/\s*\([^)]*\)\s*$/, '')
        .trim()
        .toUpperCase()
      const match = data.vehicles.find(
        (vehicle) => vehicle.plate.trim().toUpperCase() === plate,
      )
      if (!match) {
        issues.push(
          `Vehicle "${rawVehicle}" was not found in Fleet & Drivers. Use the plate number or leave the Vehicle cell blank.`,
        )
      } else {
        vehicleId = match.id
      }
    }

    if (explicitId && !/^TRP-\d+$/.test(explicitId)) {
      issues.push(
        `Trip ID "${rawId}" must look like TRP-1041 (TRP, a dash and digits).`,
      )
    }

    const fallbackTitle =
      from && to
        ? `${from} → ${to}`
        : from || to || 'Row with missing route'
    const rawTitle = explicitId || fallbackTitle
    const rawSubtitle = compactJoin([
      rawDate,
      rawTime,
      from && to ? `${from} → ${to}` : '',
      rawStatus || 'Scheduled',
    ])

    if (issues.length > 0) {
      invalid.push({ row, title: rawTitle, subtitle: rawSubtitle, reasons: issues })
      continue
    }

    let code: string
    if (explicitId) {
      if (usedCodes.has(explicitId)) {
        const existing = existingCodes.has(explicitId)
        duplicates.push({
          row,
          title: explicitId,
          subtitle: rawSubtitle,
          reasons: [
            existing
              ? `Trip ID ${explicitId} already exists on the Dispatch Board and will be skipped.`
              : `Trip ID ${explicitId} appears more than once in this file — only the first row is kept.`,
          ],
        })
        continue
      }
      code = explicitId
    } else {
      maxCodeNumber += 1
      code = `TRP-${maxCodeNumber}`
      while (usedCodes.has(code)) {
        maxCodeNumber += 1
        code = `TRP-${maxCodeNumber}`
      }
    }
    usedCodes.add(code)

    const driver = data.drivers.find((item) => item.id === driverId)
    const vehicle = data.vehicles.find((item) => item.id === vehicleId)

    valid.push({
      row,
      title: explicitId ? code : `${code} (auto ID)`,
      subtitle: compactJoin([
        `${rawDate} ${time}`,
        `${from} → ${to}`,
        status,
        driver?.name ?? 'Unassigned',
        vehicle?.plate ?? 'Unassigned',
      ]),
      data: {
        code,
        date: rawDate,
        time,
        from,
        to,
        driverId,
        vehicleId,
        status,
        notes,
      },
    })
  }

  return { totalRows: table.rows.length, valid, invalid, duplicates }
}

/* -------------------------------------------------------------- Vehicles */

/**
 * Validates vehicle rows. Plates are uppercased; existing or repeated plates
 * are listed as duplicates and skipped.
 */
export function parseVehicleCsv(
  text: string,
  data: Pick<AppData, 'vehicles'>,
): CsvImportPreview<VehicleCsvRow> {
  const table = readTable(text, VEHICLE_FIELDS)
  requireColumns(table, [
    ['plate', 'Plate'],
    ['type', 'Type'],
    ['insuranceExpiry', 'Insurance Expiry'],
    ['inspectionExpiry', 'Inspection Expiry'],
  ])

  const existingPlates = new Set(
    data.vehicles.map((vehicle) => vehicle.plate.trim().toUpperCase()),
  )
  const usedPlates = new Set(existingPlates)
  const valid: CsvPreviewRow<VehicleCsvRow>[] = []
  const invalid: CsvPreviewProblem[] = []
  const duplicates: CsvPreviewProblem[] = []

  for (const { row, cells } of table.rows) {
    const plate = cellOf(table, cells, 'plate').toUpperCase()
    const rawType = cellOf(table, cells, 'type')
    const rawStatus = cellOf(table, cells, 'status')
    const model = cellOf(table, cells, 'model')
    const insuranceExpiry = cellOf(table, cells, 'insuranceExpiry')
    const inspectionExpiry = cellOf(table, cells, 'inspectionExpiry')

    const issues: string[] = []

    if (!plate) issues.push('Plate is required.')

    let type: VehicleType = 'City Bus'
    if (!rawType) {
      issues.push('Type is required.')
    } else {
      const matched = matchOption(VEHICLE_TYPES, rawType)
      if (matched) type = matched
      else {
        issues.push(
          `Type "${rawType}" is not valid. Use ${VEHICLE_TYPES.join(', ')}.`,
        )
      }
    }

    let status: VehicleStatus = 'Available'
    if (rawStatus) {
      const matched = matchOption(VEHICLE_STATUSES, rawStatus)
      if (matched) status = matched
      else {
        issues.push(
          `Status "${rawStatus}" is not valid. Use ${VEHICLE_STATUSES.join(', ')}.`,
        )
      }
    }

    checkDate(issues, 'Insurance Expiry', insuranceExpiry)
    checkDate(issues, 'Inspection Expiry', inspectionExpiry)

    if (issues.length > 0) {
      invalid.push({
        row,
        title: plate || 'Missing plate',
        subtitle: compactJoin([model, rawType, rawStatus || 'Available']),
        reasons: issues,
      })
      continue
    }

    if (usedPlates.has(plate)) {
      const existing = existingPlates.has(plate)
      duplicates.push({
        row,
        title: plate,
        subtitle: compactJoin([model, type, status]),
        reasons: [
          existing
            ? `Plate ${plate} already exists in Fleet & Drivers and will be skipped.`
            : `Plate ${plate} appears more than once in this file — only the first row is kept.`,
        ],
      })
      continue
    }
    usedPlates.add(plate)

    valid.push({
      row,
      title: plate,
      subtitle: compactJoin([
        model,
        type,
        status,
        `insurance ${insuranceExpiry}`,
        `inspection ${inspectionExpiry}`,
      ]),
      data: { plate, type, status, model, insuranceExpiry, inspectionExpiry },
    })
  }

  return { totalRows: table.rows.length, valid, invalid, duplicates }
}

/* --------------------------------------------------------------- Drivers */

/** Validates driver rows (name, phone, licence expiry and status). */
export function parseDriverCsv(text: string): CsvImportPreview<DriverCsvRow> {
  const table = readTable(text, DRIVER_FIELDS)
  requireColumns(table, [
    ['name', 'Name'],
    ['phone', 'Phone'],
    ['licenseExpiry', 'Licence Expiry'],
  ])

  const valid: CsvPreviewRow<DriverCsvRow>[] = []
  const invalid: CsvPreviewProblem[] = []

  for (const { row, cells } of table.rows) {
    const name = cellOf(table, cells, 'name')
    const phone = cellOf(table, cells, 'phone')
    const licenseExpiry = cellOf(table, cells, 'licenseExpiry')
    const rawStatus = cellOf(table, cells, 'status')

    const issues: string[] = []

    if (!name) issues.push('Name is required.')
    if (!phone) {
      issues.push('Phone is required.')
    } else if (!PHONE_PATTERN.test(phone)) {
      issues.push(
        `Phone "${phone}" must be 6–20 digits and may include +, spaces, (), . or -.`,
      )
    }
    checkDate(issues, 'Licence Expiry', licenseExpiry)

    let status: DriverStatus = 'Available'
    if (rawStatus) {
      const matched = matchOption(DRIVER_STATUSES, rawStatus)
      if (matched) status = matched
      else {
        issues.push(
          `Status "${rawStatus}" is not valid. Use ${DRIVER_STATUSES.join(', ')}.`,
        )
      }
    }

    if (issues.length > 0) {
      invalid.push({
        row,
        title: name || 'Missing name',
        subtitle: compactJoin([phone, licenseExpiry, rawStatus || 'Available']),
        reasons: issues,
      })
      continue
    }

    valid.push({
      row,
      title: name,
      subtitle: compactJoin([
        phone,
        status,
        `licence expires ${licenseExpiry}`,
      ]),
      data: { name, phone, licenseExpiry, status },
    })
  }

  return {
    totalRows: table.rows.length,
    valid,
    invalid,
    duplicates: [],
  }
}
