import type { FuelLog, Vehicle } from '../types'

export interface EnrichedFuelLog extends FuelLog {
  /** Distance since the previous refuel for the same vehicle, if known. */
  distanceKm: number | null
  /** Fuel consumption for this fill in litres per 100 km. */
  lPer100Km: number | null
  costPerKm: number | null
  /** True when consumption is more than 25% above the vehicle's average. */
  highConsumption: boolean
}

export interface VehicleFuelStats {
  vehicleId: string
  entries: number
  measuredEntries: number
  averageLPer100Km: number | null
  averageCostPerKm: number | null
  latestOdometer: number | null
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/**
 * Enriches fuel logs with distance since the previous refuel, L/100 km,
 * cost per km and a high-consumption flag (>25% above the vehicle average).
 */
export function enrichFuelLogs(
  logs: readonly FuelLog[],
): EnrichedFuelLog[] {
  const byVehicle = new Map<string, FuelLog[]>()
  for (const log of logs) {
    const list = byVehicle.get(log.vehicleId) ?? []
    list.push(log)
    byVehicle.set(log.vehicleId, list)
  }

  const base: Array<
    FuelLog & { distanceKm: number | null; lPer100Km: number | null; costPerKm: number | null }
  > = []

  for (const vehicleLogs of byVehicle.values()) {
    const sorted = vehicleLogs.toSorted(
      (a, b) =>
        a.odometer - b.odometer ||
        a.date.localeCompare(b.date) ||
        a.id.localeCompare(b.id),
    )
    let previous: FuelLog | null = null
    for (const log of sorted) {
      const distance =
        previous && log.odometer > previous.odometer
          ? log.odometer - previous.odometer
          : null
      const lPer100 =
        distance && distance > 0 ? (log.liters / distance) * 100 : null
      const costPerKm =
        distance && distance > 0 ? log.totalCost / distance : null
      base.push({
        ...log,
        distanceKm: distance,
        lPer100Km: lPer100,
        costPerKm,
      })
      if (!previous || log.odometer >= previous.odometer) previous = log
    }
  }

  const averages = new Map<string, number>()
  // Compute real per-vehicle averages over all measured fills.
  const measuredByVehicle = new Map<string, number[]>()
  for (const log of base) {
    if (log.lPer100Km === null) continue
    const list = measuredByVehicle.get(log.vehicleId) ?? []
    list.push(log.lPer100Km)
    measuredByVehicle.set(log.vehicleId, list)
  }
  for (const [vehicleId, values] of measuredByVehicle) {
    const sum = values.reduce((total, value) => total + value, 0)
    averages.set(vehicleId, sum / values.length)
  }

  return base
    .map((log) => {
      const average = averages.get(log.vehicleId)
      const high =
        log.lPer100Km !== null &&
        average !== undefined &&
        log.lPer100Km > average * 1.25
      return {
        ...log,
        lPer100Km:
          log.lPer100Km === null ? null : round(log.lPer100Km, 2),
        costPerKm: log.costPerKm === null ? null : round(log.costPerKm, 4),
        highConsumption: high,
      }
    })
    .toSorted(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.odometer - a.odometer ||
        a.id.localeCompare(b.id),
    )
}

/** Per-vehicle averages, only meaningful when at least two readings exist. */
export function computeVehicleFuelStats(
  logs: readonly FuelLog[],
  vehicles: readonly Vehicle[],
): Array<{ vehicle: Vehicle; stats: VehicleFuelStats }> {
  const enriched = enrichFuelLogs(logs)
  const results: Array<{ vehicle: Vehicle; stats: VehicleFuelStats }> = []

  for (const vehicle of vehicles) {
    const vehicleLogs = enriched.filter((log) => log.vehicleId === vehicle.id)
    if (vehicleLogs.length === 0) continue
    const measured = vehicleLogs.filter((log) => log.lPer100Km !== null)
    const latest = Math.max(...vehicleLogs.map((log) => log.odometer))
    const avgL =
      measured.length > 0
        ? measured.reduce((sum, log) => sum + (log.lPer100Km ?? 0), 0) /
          measured.length
        : null
    const avgCost =
      measured.length > 0
        ? measured.reduce((sum, log) => sum + (log.costPerKm ?? 0), 0) /
          measured.length
        : null
    const stats: VehicleFuelStats = {
      vehicleId: vehicle.id,
      entries: vehicleLogs.length,
      measuredEntries: measured.length,
      averageLPer100Km: avgL === null ? null : round(avgL, 1),
      averageCostPerKm: avgCost === null ? null : round(avgCost, 2),
      latestOdometer: Number.isFinite(latest) ? latest : null,
    }
    results.push({ vehicle, stats })
  }

  return results.toSorted((a, b) => a.vehicle.plate.localeCompare(b.vehicle.plate))
}

/** Highest odometer reading recorded in the fuel log for each vehicle. */
export function latestOdometerByVehicle(
  logs: readonly FuelLog[],
): Map<string, number> {
  const map = new Map<string, number>()
  for (const log of logs) {
    if (!Number.isFinite(log.odometer)) continue
    const current = map.get(log.vehicleId)
    if (current === undefined || log.odometer > current) {
      map.set(log.vehicleId, log.odometer)
    }
  }
  return map
}

export function formatNumber(value: number, decimals = 1): string {
  return value.toLocaleString('en-GB', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}
