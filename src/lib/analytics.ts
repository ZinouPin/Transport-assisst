import type {
  AppData,
  Expense,
  FuelLog,
  Trip,
  TripStatus,
  Vehicle,
} from '../types'
import { TRIP_STATUSES } from '../types'
import { todayISO } from './date'
import { enrichFuelLogs } from './fuel'

/** Current local month as YYYY-MM. */
export function currentMonth(): string {
  return todayISO().slice(0, 7)
}

export function parseMonth(
  month: string,
): { year: number; monthIndex: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return null
  const year = Number(match[1])
  const monthNumber = Number(match[2])
  if (!Number.isFinite(year) || monthNumber < 1 || monthNumber > 12) return null
  return { year, monthIndex: monthNumber - 1 }
}

const MONTH_LABEL_FMT = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
})

/** "December 2026" for a YYYY-MM key. */
export function formatMonthLabel(month: string): string {
  const parsed = parseMonth(month)
  if (!parsed) return month
  return MONTH_LABEL_FMT.format(new Date(parsed.year, parsed.monthIndex, 1))
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

export function formatCurrency(value: number): string {
  return `$${value.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export interface DriverTripCount {
  driverId: string
  name: string
  count: number
}

export interface VehicleCostRow {
  vehicleId: string
  plate: string
  type: string
  fuelCost: number
  expenseCost: number
  totalCost: number
}

export interface MonthlyReport {
  month: string
  /** 'all' or a vehicle id. */
  vehicleId: string
  trips: Trip[]
  fuelLogs: FuelLog[]
  expenses: Expense[]
  totalTrips: number
  completedCount: number
  delayedCount: number
  onTimeRate: number | null
  totalFuelCost: number
  avgFuelConsumption: number | null
  totalMaintenanceExpenses: number
  tripsByStatus: Record<TripStatus, number>
  tripsByDriver: DriverTripCount[]
  costByVehicle: VehicleCostRow[]
}

type ReportSource = Pick<
  AppData,
  'trips' | 'vehicles' | 'drivers' | 'fuelLogs' | 'expenses'
>

/**
 * Builds the monthly report for `month` (YYYY-MM), optionally restricted to one
 * vehicle (linked trip, fuel log and expense records all honour the filter).
 */
export function buildMonthlyReport(
  data: ReportSource,
  month: string,
  vehicleId: string,
): MonthlyReport {
  const prefix = `${month}-`
  const inMonth = (date: string) => date.startsWith(prefix)
  const matchesVehicle = (id: string) =>
    vehicleId === 'all' || id === vehicleId

  const trips = data.trips.filter(
    (trip) => inMonth(trip.date) && matchesVehicle(trip.vehicleId),
  )
  const fuelLogs = data.fuelLogs.filter(
    (log) => inMonth(log.date) && matchesVehicle(log.vehicleId),
  )
  const expenses = data.expenses.filter(
    (expense) =>
      inMonth(expense.date) && matchesVehicle(expense.vehicleId),
  )

  const tripsByStatus: Record<TripStatus, number> = {
    Scheduled: 0,
    'In Transit': 0,
    Delayed: 0,
    Completed: 0,
    Cancelled: 0,
  }
  for (const trip of trips) tripsByStatus[trip.status] += 1

  const completedCount = tripsByStatus.Completed
  const delayedCount = tripsByStatus.Delayed
  const judged = completedCount + delayedCount
  const onTimeRate = judged === 0 ? null : (completedCount / judged) * 100

  const totalFuelCost = round(
    fuelLogs.reduce((sum, log) => sum + log.totalCost, 0),
    2,
  )

  // Consumption is measured per fill against the previous odometer reading, so
  // enrich the full history first and then keep only fills inside this period.
  const monthLogIds = new Set(fuelLogs.map((log) => log.id))
  const measured = enrichFuelLogs(data.fuelLogs).filter(
    (log) => monthLogIds.has(log.id) && log.lPer100Km !== null,
  )
  const avgFuelConsumption =
    measured.length === 0
      ? null
      : round(
          measured.reduce((sum, log) => sum + (log.lPer100Km ?? 0), 0) /
            measured.length,
          1,
        )

  const totalMaintenanceExpenses = round(
    expenses.reduce((sum, expense) => sum + expense.amount, 0),
    2,
  )

  const driverCounts = new Map<string, number>()
  for (const trip of trips) {
    if (!trip.driverId) continue
    driverCounts.set(trip.driverId, (driverCounts.get(trip.driverId) ?? 0) + 1)
  }
  const driversById = new Map(data.drivers.map((driver) => [driver.id, driver]))
  const tripsByDriver = [...driverCounts.entries()]
    .map(([driverId, count]) => ({
      driverId,
      name: driversById.get(driverId)?.name ?? 'Unknown driver',
      count,
    }))
    .toSorted(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name),
    )
    .slice(0, 8)

  const vehicles: readonly Vehicle[] =
    vehicleId === 'all'
      ? data.vehicles
      : data.vehicles.filter((vehicle) => vehicle.id === vehicleId)

  const costByVehicle = vehicles
    .map((vehicle) => {
      const fuelCost = round(
        fuelLogs
          .filter((log) => log.vehicleId === vehicle.id)
          .reduce((sum, log) => sum + log.totalCost, 0),
        2,
      )
      const expenseCost = round(
        expenses
          .filter((expense) => expense.vehicleId === vehicle.id)
          .reduce((sum, expense) => sum + expense.amount, 0),
        2,
      )
      return {
        vehicleId: vehicle.id,
        plate: vehicle.plate,
        type: vehicle.type,
        fuelCost,
        expenseCost,
        totalCost: round(fuelCost + expenseCost, 2),
      }
    })
    .toSorted(
      (a, b) => b.totalCost - a.totalCost || a.plate.localeCompare(b.plate),
    )

  return {
    month,
    vehicleId,
    trips,
    fuelLogs,
    expenses,
    totalTrips: trips.length,
    completedCount,
    delayedCount,
    onTimeRate,
    totalFuelCost,
    avgFuelConsumption,
    totalMaintenanceExpenses,
    tripsByStatus,
    tripsByDriver,
    costByVehicle,
  }
}

export interface ReportCsvRow {
  section: string
  label: string
  value: string
}

/** Flattens a monthly report into rows for "Export Monthly CSV". */
export function buildMonthlyReportCsvRows(
  report: MonthlyReport,
  vehicleLabel: string,
): ReportCsvRow[] {
  const rows: ReportCsvRow[] = []
  const push = (section: string, label: string, value: string) => {
    rows.push({ section, label, value })
  }

  push('Period', 'Month', formatMonthLabel(report.month))
  push('Period', 'Vehicle filter', vehicleLabel)
  push('Summary', 'Total trips', String(report.totalTrips))
  push(
    'Summary',
    'On-time rate (%)',
    report.onTimeRate === null ? 'N/A' : report.onTimeRate.toFixed(1),
  )
  push('Summary', 'Delayed trips', String(report.delayedCount))
  push('Summary', 'Total fuel cost', report.totalFuelCost.toFixed(2))
  push(
    'Summary',
    'Average fuel consumption (L/100 km)',
    report.avgFuelConsumption === null
      ? 'N/A'
      : report.avgFuelConsumption.toFixed(1),
  )
  push(
    'Summary',
    'Total maintenance & expenses cost',
    report.totalMaintenanceExpenses.toFixed(2),
  )

  for (const status of TRIP_STATUSES) {
    push('Trips by status', status, String(report.tripsByStatus[status]))
  }
  for (const driver of report.tripsByDriver) {
    push('Trips per driver', driver.name, String(driver.count))
  }
  for (const row of report.costByVehicle) {
    push(
      'Cost per vehicle',
      `${row.plate} (${row.type})`,
      `Fuel ${row.fuelCost.toFixed(2)} | Expenses ${row.expenseCost.toFixed(2)} | Total ${row.totalCost.toFixed(2)}`,
    )
  }
  return rows
}
