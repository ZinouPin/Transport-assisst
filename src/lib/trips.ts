import type { Driver, Site, Trip, TripStatus, Vehicle } from '../types'
import { TRIP_STATUSES } from '../types'
import { formatDate } from './date'

export const DEFAULT_TRIP_DURATION_MINUTES = 120

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const pad2 = (value: number) => String(value).padStart(2, '0')

export function isValidTime(value: string): boolean {
  return TIME_PATTERN.test(value)
}

export function timeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return hours * 60 + minutes
}

export function minutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`
}

/** Start and end of a trip in minutes from local midnight (end is exclusive). */
export function tripWindow(trip: Pick<Trip, 'time' | 'endTime'>): {
  start: number
  end: number
} | null {
  const start = timeToMinutes(trip.time)
  if (start === null) return null
  const explicitEnd = trip.endTime ? timeToMinutes(trip.endTime) : null
  const end =
    explicitEnd !== null && explicitEnd > start
      ? explicitEnd
      : start + DEFAULT_TRIP_DURATION_MINUTES
  return { start, end }
}

export function formatTimeRange(trip: Pick<Trip, 'time' | 'endTime'>): string {
  const explicit = trip.endTime && isValidTime(trip.endTime) ? trip.endTime : ''
  if (explicit) return `${trip.time}–${explicit}`
  const window = tripWindow(trip)
  return window
    ? `${trip.time}–${minutesToTime(window.end)} (2 h default)`
    : trip.time
}

export interface AssignmentConflict {
  trip: Trip
  kind: 'driver' | 'vehicle' | 'both'
}

/**
 * Finds active trips (anything except Completed) that overlap the candidate
 * trip's date/time window and share its driver or vehicle.
 */
export function findAssignmentConflicts(
  candidate: {
    id?: string
    date: string
    time: string
    endTime?: string
    driverId: string
    vehicleId: string
  },
  trips: readonly Trip[],
): AssignmentConflict[] {
  if (!candidate.date || !candidate.time) return []
  if (!candidate.driverId && !candidate.vehicleId) return []
  const window = tripWindow(candidate)
  if (!window) return []

  const conflicts: AssignmentConflict[] = []
  for (const trip of trips) {
    if (trip.id === candidate.id) continue
    if (trip.date !== candidate.date) continue
    if (trip.status === 'Completed') continue
    const other = tripWindow(trip)
    if (!other) continue
    const overlaps = window.start < other.end && other.start < window.end
    if (!overlaps) continue
    const driverMatch =
      Boolean(candidate.driverId) && trip.driverId === candidate.driverId
    const vehicleMatch =
      Boolean(candidate.vehicleId) && trip.vehicleId === candidate.vehicleId
    if (!driverMatch && !vehicleMatch) continue
    conflicts.push({
      trip,
      kind:
        driverMatch && vehicleMatch
          ? 'both'
          : driverMatch
            ? 'driver'
            : 'vehicle',
    })
  }
  return conflicts
}

/* ---------------------------------------------------------- Overdue / docs */

function localMinuteStamp(now: Date): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}T${pad2(now.getHours())}:${pad2(now.getMinutes())}`
}

/**
 * An active trip is overdue when:
 * - it is still `Scheduled` and its departure date/time has passed, or
 * - it is `In Transit` and its expected end time (if set) has passed.
 */
export function isTripOverdue(trip: Trip, now: Date = new Date()): boolean {
  if (trip.status === 'Completed') return false
  const nowStamp = localMinuteStamp(now)
  if (trip.status === 'Scheduled') {
    return `${trip.date}T${trip.time}` < nowStamp
  }
  if (trip.status === 'In Transit' && trip.endTime) {
    return `${trip.date}T${trip.endTime}` < nowStamp
  }
  return false
}

export function getOverdueTrips(
  trips: readonly Trip[],
  now: Date = new Date(),
): Trip[] {
  return trips
    .filter((trip) => isTripOverdue(trip, now))
    .toSorted(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.time.localeCompare(b.time) ||
        a.code.localeCompare(b.code),
    )
}

export function completedWithMissingPaperwork(trip: Trip): boolean {
  if (trip.status !== 'Completed') return false
  return !trip.documents || Object.values(trip.documents).some((done) => !done)
}

/* -------------------------------------------------------- Dispatch message */

/**
 * Plain-text dispatch message for a single trip, ready for WhatsApp or SMS.
 */
export function buildDispatchMessage(
  trip: Trip,
  driver: Driver | undefined,
  vehicle: Vehicle | undefined,
  site?: Site,
): string {
  const lines: string[] = []
  lines.push('NORTHLINE TRANSIT — TRIP DISPATCH')
  lines.push(`Trip ID: ${trip.code}`)
  lines.push(`Date: ${formatDate(trip.date)}`)
  lines.push(
    trip.endTime
      ? `Time: ${trip.time}–${trip.endTime}`
      : `Time: ${trip.time}`,
  )
  lines.push(`Route: ${trip.from} → ${trip.to}`)
  lines.push(
    vehicle
      ? `Vehicle: ${vehicle.plate} · ${vehicle.type}${vehicle.model ? ` · ${vehicle.model}` : ''}`
      : 'Vehicle: Unassigned',
  )
  lines.push(`Driver: ${driver ? driver.name : 'Unassigned'}`)
  lines.push(`Status: ${trip.status}`)
  lines.push(`Notes: ${trip.notes.trim() || 'None'}`)
  if (site) {
    lines.push('')
    lines.push(`Site: ${site.name}`)
    if (site.address) lines.push(`Site address: ${site.address}`)
    const contact = [site.contactName, site.contactPhone]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' · ')
    if (contact) lines.push(`Site contact: ${contact}`)
    if (site.instructions.trim()) {
      lines.push(`Site instructions: ${site.instructions.trim()}`)
    }
  }
  return lines.join('\n')
}

/** Human label for the trip fields used by strict validation. */
export const AVAILABLE_TRIP_STATUSES: readonly TripStatus[] = TRIP_STATUSES
