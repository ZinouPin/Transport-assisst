import type {
  AppData,
  DriverStatus,
  Incident,
  IncidentSeverity,
  IncidentStatus,
  Shift,
  Tone,
  Trip,
  TripStatus,
  VehicleStatus,
} from '../types'
import { daysUntil } from './date'

/* ------------------------------------------------------------------ Tones */

export const TRIP_STATUS_TONE: Record<TripStatus, Tone> = {
  Scheduled: 'blue',
  'In Transit': 'violet',
  Delayed: 'amber',
  Completed: 'green',
  Cancelled: 'red',
}

export const VEHICLE_STATUS_TONE: Record<VehicleStatus, Tone> = {
  Available: 'green',
  'On Trip': 'blue',
  Maintenance: 'amber',
  'Out of Service': 'red',
}

export const DRIVER_STATUS_TONE: Record<DriverStatus, Tone> = {
  Available: 'green',
  'On Trip': 'blue',
  'Off Duty': 'slate',
  'On Leave': 'amber',
}

export const INCIDENT_STATUS_TONE: Record<IncidentStatus, Tone> = {
  Open: 'red',
  Investigating: 'amber',
  Resolved: 'green',
}

export const SEVERITY_TONE: Record<IncidentSeverity, Tone> = {
  Low: 'slate',
  Medium: 'amber',
  High: 'red',
  Critical: 'critical',
}

export const SEVERITY_RANK: Record<IncidentSeverity, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
}

export const SHIFT_TONE: Record<Shift, Tone> = {
  Morning: 'amber',
  Afternoon: 'blue',
  Night: 'violet',
}

/** Short human-friendly reference derived from an incident id, e.g. INC-2041. */
export function incidentRef(incident: Pick<Incident, 'id'>): string {
  const suffix = incident.id.replace(/^inc-/, '').slice(0, 6).toUpperCase()
  return `INC-${suffix}`
}

/* ---------------------------------------------------------------- Expiry */

export type ExpiryLevel = 'expired' | 'critical' | 'warning' | 'ok'

export interface ExpiryInfo {
  days: number
  level: ExpiryLevel
  label: string
  tone: Tone
}

/**
 * Classifies a document expiry date relative to today.
 * - expired: date is in the past
 * - critical: expires today, tomorrow or within 7 days
 * - warning: expires within `windowDays` (default 30)
 * - ok: valid for longer than the window
 */
export function expiryInfo(isoDate: string, windowDays = 30): ExpiryInfo {
  const days = daysUntil(isoDate)
  if (Number.isNaN(days)) {
    return { days, level: 'ok', label: 'No expiry date', tone: 'slate' }
  }
  if (days < 0) {
    const overdue = Math.abs(days)
    return {
      days,
      level: 'expired',
      label: overdue === 1 ? 'Expired yesterday' : `Expired ${overdue} days ago`,
      tone: 'red',
    }
  }
  if (days === 0) {
    return { days, level: 'critical', label: 'Expires today', tone: 'critical' }
  }
  if (days === 1) {
    return {
      days,
      level: 'critical',
      label: 'Expires tomorrow',
      tone: 'red',
    }
  }
  if (days <= 7) {
    return {
      days,
      level: 'critical',
      label: `Expires in ${days} days`,
      tone: 'red',
    }
  }
  if (days <= windowDays) {
    return {
      days,
      level: 'warning',
      label: `Expires in ${days} days`,
      tone: 'amber',
    }
  }
  return {
    days,
    level: 'ok',
    label: days === 365 ? 'Expires in 1 year' : `Expires in ${days} days`,
    tone: 'green',
  }
}

/* ------------------------------------------------------------- Doc alerts */

export interface DocumentAlert {
  id: string
  subject: string
  detail: string
  document: 'Insurance' | 'Inspection' | 'Driving licence'
  expiryDate: string
  info: ExpiryInfo
}

/** Vehicle documents and driver licences that are expired or expire soon. */
export function getDocumentAlerts(
  data: Pick<AppData, 'vehicles' | 'drivers'>,
  windowDays = 30,
): DocumentAlert[] {
  const alerts: DocumentAlert[] = []

  for (const vehicle of data.vehicles) {
    const insurance = expiryInfo(vehicle.insuranceExpiry, windowDays)
    if (insurance.level !== 'ok') {
      alerts.push({
        id: `${vehicle.id}-insurance`,
        subject: `${vehicle.plate} insurance`,
        detail: `${vehicle.model} · ${vehicle.type}`,
        document: 'Insurance',
        expiryDate: vehicle.insuranceExpiry,
        info: insurance,
      })
    }
    const inspection = expiryInfo(vehicle.inspectionExpiry, windowDays)
    if (inspection.level !== 'ok') {
      alerts.push({
        id: `${vehicle.id}-inspection`,
        subject: `${vehicle.plate} inspection`,
        detail: `${vehicle.model} · ${vehicle.type}`,
        document: 'Inspection',
        expiryDate: vehicle.inspectionExpiry,
        info: inspection,
      })
    }
  }

  for (const driver of data.drivers) {
    const licence = expiryInfo(driver.licenseExpiry, windowDays)
    if (licence.level !== 'ok') {
      alerts.push({
        id: `${driver.id}-licence`,
        subject: `${driver.name} licence`,
        detail: `${driver.phone} · ${driver.status}`,
        document: 'Driving licence',
        expiryDate: driver.licenseExpiry,
        info: licence,
      })
    }
  }

  const levelRank: Record<ExpiryLevel, number> = {
    expired: 0,
    critical: 1,
    warning: 2,
    ok: 3,
  }
  return alerts.sort(
    (a, b) =>
      levelRank[a.info.level] - levelRank[b.info.level] ||
      a.info.days - b.info.days ||
      a.subject.localeCompare(b.subject),
  )
}

/* ------------------------------------------------------------- Incidents */

/** Incidents that are not resolved, most severe and most recent first. */
export function getUnresolvedIncidents(
  incidents: readonly Incident[],
): Incident[] {
  return incidents
    .filter((incident) => incident.status !== 'Resolved')
    .toSorted(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        b.reportedAt.localeCompare(a.reportedAt),
    )
}

/* ------------------------------------------------------------------ Trips */

/** Chronological sort by date then departure time, then Trip ID. */
export function sortTrips(trips: readonly Trip[]): Trip[] {
  return trips.toSorted(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.time.localeCompare(b.time) ||
      a.code.localeCompare(b.code),
  )
}

export function countTripsByStatus(
  trips: readonly Trip[],
): Record<TripStatus, number> {
  const counts: Record<TripStatus, number> = {
    Scheduled: 0,
    'In Transit': 0,
    Delayed: 0,
    Completed: 0,
    Cancelled: 0,
  }
  for (const trip of trips) counts[trip.status] += 1
  return counts
}

/* --------------------------------------------------------------- Lookups */

export function indexById<T extends { id: string }>(
  items: readonly T[],
): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]))
}

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : plural}`
}
