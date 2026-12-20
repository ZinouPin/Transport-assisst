import type {
  AppData,
  MaintenanceItem,
  MaintenanceStatus,
  Tone,
  Vehicle,
} from '../types'
import { formatDate, parseISODate, todayISO } from './date'
import { latestOdometerByVehicle } from './fuel'

export type MaintenanceState = 'done' | 'overdue' | 'due-soon' | 'upcoming'

export interface MaintenanceInfo {
  state: MaintenanceState
  label: string
  tone: Tone
  reason: string
}

export interface MaintenanceAlert {
  id: string
  item: MaintenanceItem
  vehicle: Vehicle | undefined
  info: MaintenanceInfo
}

export const MAINTENANCE_STATUS_TONE: Record<MaintenanceStatus, Tone> = {
  Upcoming: 'blue',
  Overdue: 'red',
  Done: 'green',
}

export const DUE_SOON_DAYS = 30
export const DUE_SOON_KM = 1000

/**
 * Computes the live status of a maintenance item from its due date and/or due
 * odometer compared with the vehicle's latest fuel-log odometer.
 */
export function maintenanceInfo(
  item: MaintenanceItem,
  latestOdometer: number | undefined,
  today: string = todayISO(),
): MaintenanceInfo {
  if (item.status === 'Done') {
    return {
      state: 'done',
      label: 'Done',
      tone: 'green',
      reason: 'Marked as completed',
    }
  }

  let overdueReason: string | null = null
  let dueSoonReason: string | null = null
  let upcomingReason = 'No due date or odometer threshold set'

  if (item.dueDate) {
    const due = parseISODate(item.dueDate)
    const base = parseISODate(today)
    const days =
      due && base
        ? Math.round((due.getTime() - base.getTime()) / 86_400_000)
        : Number.NaN
    if (!Number.isNaN(days)) {
      if (days < 0) {
        overdueReason = `Overdue by ${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} (due ${formatDate(item.dueDate)})`
      } else if (days <= DUE_SOON_DAYS) {
        dueSoonReason =
          days === 0
            ? 'Due today'
            : `Due in ${days} ${days === 1 ? 'day' : 'days'} (${formatDate(item.dueDate)})`
        upcomingReason = `Due ${formatDate(item.dueDate)}`
      } else {
        upcomingReason = `Due ${formatDate(item.dueDate)}`
      }
    }
  }

  if (typeof item.dueOdometer === 'number' && Number.isFinite(item.dueOdometer)) {
    if (typeof latestOdometer === 'number' && Number.isFinite(latestOdometer)) {
      const remaining = item.dueOdometer - latestOdometer
      if (remaining <= 0) {
        const over = Math.abs(remaining)
        const odometerOverdue =
          over === 0
            ? `Due now at ${item.dueOdometer.toLocaleString('en-GB')} km`
            : `Overdue by ${over.toLocaleString('en-GB')} km (due at ${item.dueOdometer.toLocaleString('en-GB')} km)`
        overdueReason = overdueReason
          ? `${overdueReason}; ${odometerOverdue}`
          : odometerOverdue
      } else if (remaining <= DUE_SOON_KM) {
        const odometerSoon = `Due in ${remaining.toLocaleString('en-GB')} km (at ${item.dueOdometer.toLocaleString('en-GB')} km)`
        dueSoonReason = dueSoonReason
          ? `${dueSoonReason}; ${odometerSoon}`
          : odometerSoon
        if (!item.dueDate) upcomingReason = odometerSoon
      } else {
        const odometerUpcoming = `Due at ${item.dueOdometer.toLocaleString('en-GB')} km (${remaining.toLocaleString('en-GB')} km to go)`
        upcomingReason =
          item.dueDate ? `${upcomingReason}; ${odometerUpcoming}` : odometerUpcoming
      }
    } else {
      const noReading = `Due at ${item.dueOdometer.toLocaleString('en-GB')} km (no fuel odometer reading yet)`
      upcomingReason = item.dueDate ? `${upcomingReason}; ${noReading}` : noReading
    }
  }

  if (item.status === 'Overdue') {
    overdueReason = overdueReason ?? 'Marked as overdue'
  }

  if (overdueReason) {
    return { state: 'overdue', label: 'Overdue', tone: 'red', reason: overdueReason }
  }
  if (dueSoonReason) {
    return {
      state: 'due-soon',
      label: 'Due soon',
      tone: 'amber',
      reason: dueSoonReason,
    }
  }
  return {
    state: 'upcoming',
    label: 'Upcoming',
    tone: 'blue',
    reason: upcomingReason,
  }
}

/** Overdue and due-soon maintenance items, most urgent first. */
export function getMaintenanceAlerts(
  data: Pick<AppData, 'maintenanceItems' | 'fuelLogs' | 'vehicles'>,
  today: string = todayISO(),
): MaintenanceAlert[] {
  const latest = latestOdometerByVehicle(data.fuelLogs)
  const vehiclesById = new Map(data.vehicles.map((vehicle) => [vehicle.id, vehicle]))
  const alerts: MaintenanceAlert[] = []

  for (const item of data.maintenanceItems) {
    const info = maintenanceInfo(item, latest.get(item.vehicleId), today)
    if (info.state !== 'overdue' && info.state !== 'due-soon') continue
    alerts.push({
      id: item.id,
      item,
      vehicle: vehiclesById.get(item.vehicleId),
      info,
    })
  }

  return alerts.toSorted(
    (a, b) =>
      Number(a.info.state === 'overdue') - Number(b.info.state === 'overdue') ||
      a.item.dueDate.localeCompare(b.item.dueDate) ||
      a.id.localeCompare(b.id),
  )
}
