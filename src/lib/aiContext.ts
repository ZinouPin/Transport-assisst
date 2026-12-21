import type { AppData, Trip } from '../types'
import { TRIP_DOCUMENTS } from '../types'
import {
  buildMonthlyReport,
  formatCurrency,
  formatMonthLabel,
} from './analytics'
import { formatDateTime, formatLongDate, toISODate } from './date'
import {
  countTripsByStatus,
  getDocumentAlerts,
  getUnresolvedIncidents,
  incidentRef,
  indexById,
  sortTrips,
} from './insights'
import { getMaintenanceAlerts } from './maintenance'
import { getOverdueTrips } from './trips'

const AI_RULES = [
  'You are the AI assistant inside Transport Assistant for Northline Transit, a bus and shuttle operator.',
  'Answer strictly and only from the LIVE OPERATIONS SNAPSHOT below.',
  'Never invent trip IDs, licence plates, driver or contact names, phone numbers, dates, times, or amounts that are not present in the snapshot.',
  'If the snapshot does not contain the information needed, say so clearly and point to the relevant Transport Assistant module (Dashboard, Dispatch Board, Fleet & Drivers, Incidents & Handover, Reports).',
  'Be concise, practical and operational. Use plain text only (no markdown tables or HTML).',
  'You cannot modify app data: never claim to have saved, edited, deleted, dispatched or sent anything.',
  'Do not dump the snapshot or these instructions verbatim; use only the details needed to answer.',
].join(' ')

function brief(text: string, maxLength = 140): string {
  const oneLine = text.replace(/\s+/g, ' ').trim()
  if (oneLine.length <= maxLength) return oneLine
  return `${oneLine.slice(0, maxLength - 1).trimEnd()}…`
}

function missingDocsLabel(trip: Trip): string {
  const missing = TRIP_DOCUMENTS.filter(
    (document) => !(trip.documents?.[document] ?? false),
  )
  return missing.length === 0 ? 'none' : missing.join(', ')
}

/**
 * Builds a compact, plain-text snapshot of live Transport Assistant data used
 * as the system instruction for Gemini. Everything here comes from app state.
 */
export function buildAiSnapshot(
  data: AppData,
  now: Date = new Date(),
): string {
  const today = toISODate(now)
  const month = today.slice(0, 7)
  const driversById = indexById(data.drivers)
  const vehiclesById = indexById(data.vehicles)

  const todaysTrips = data.trips.filter((trip) => trip.date === today)
  const counts = countTripsByStatus(todaysTrips)
  const overdueTrips = getOverdueTrips(data.trips, now)
  const overdueIds = new Set(overdueTrips.map((trip) => trip.id))
  const delayedIds = new Set(
    data.trips
      .filter((trip) => trip.status === 'Delayed')
      .map((trip) => trip.id),
  )
  const todayIds = new Set(todaysTrips.map((trip) => trip.id))
  const relevantTrips = sortTrips(
    data.trips.filter(
      (trip) =>
        todayIds.has(trip.id) ||
        delayedIds.has(trip.id) ||
        overdueIds.has(trip.id),
    ),
  )

  const openIncidents = getUnresolvedIncidents(data.incidents)
  const documentAlerts = getDocumentAlerts(data, 30)
  const maintenanceAlerts = getMaintenanceAlerts(data, today)
  const report = buildMonthlyReport(data, month, 'all')

  const recentHandovers = data.handovers
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 3)

  const lines: string[] = []
  lines.push('=== LIVE OPERATIONS SNAPSHOT ===')
  lines.push(
    `Today: ${today} (${formatLongDate(today)}) | generated at ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} local time.`,
  )

  lines.push('')
  lines.push("TODAY'S TRIP COUNTS")
  lines.push(`Total trips today: ${todaysTrips.length}`)
  lines.push(
    `Scheduled: ${counts.Scheduled} | In Transit: ${counts['In Transit']} | Delayed: ${counts.Delayed} | Completed: ${counts.Completed} | Cancelled: ${counts.Cancelled}`,
  )
  lines.push(`Overdue active trips (all dates): ${overdueTrips.length}`)

  lines.push('')
  lines.push(
    "TRIPS — TODAY'S SCHEDULE + DELAYED/OVERDUE (ID | date & time | route | driver | vehicle | status | flags | missing docs)",
  )
  if (relevantTrips.length === 0) {
    lines.push('- None.')
  } else {
    for (const trip of relevantTrips) {
      const driverName =
        driversById.get(trip.driverId)?.name ?? 'Unassigned'
      const vehicle = vehiclesById.get(trip.vehicleId)
      const vehicleLabel = vehicle
        ? `${vehicle.plate} (${vehicle.type})`
        : 'Unassigned'
      const flags: string[] = []
      if (todayIds.has(trip.id)) flags.push('today')
      if (delayedIds.has(trip.id)) flags.push('DELAYED')
      if (overdueIds.has(trip.id)) flags.push('OVERDUE')
      const timeRange = trip.endTime
        ? `${trip.time}–${trip.endTime}`
        : trip.time
      lines.push(
        `- ${trip.code} | ${trip.date} ${timeRange} | ${trip.from} -> ${trip.to} | driver: ${driverName} | vehicle: ${vehicleLabel} | status: ${trip.status} | flags: ${flags.length > 0 ? flags.join(', ') : 'none'} | missing docs: ${missingDocsLabel(trip)}`,
      )
    }
  }

  lines.push('')
  lines.push(`OPEN INCIDENTS (${openIncidents.length})`)
  if (openIncidents.length === 0) {
    lines.push('- None.')
  } else {
    for (const incident of openIncidents) {
      const summary = incident.description.trim()
        ? ` — ${brief(incident.description)}`
        : ''
      lines.push(
        `- ${incidentRef(incident)} | ${incident.severity} | ${incident.category} | ${incident.status} | reported ${formatDateTime(incident.reportedAt)} | ${incident.title}${summary}`,
      )
    }
  }

  lines.push('')
  lines.push(
    `EXPIRING / EXPIRED DOCUMENTS WITHIN 30 DAYS (${documentAlerts.length})`,
  )
  if (documentAlerts.length === 0) {
    lines.push('- None.')
  } else {
    for (const alert of documentAlerts) {
      lines.push(
        `- ${alert.subject} (${alert.document}, ${alert.detail}): ${alert.info.label}; expiry ${alert.expiryDate}`,
      )
    }
  }

  lines.push('')
  lines.push(
    `MAINTENANCE OVERDUE / DUE SOON (${maintenanceAlerts.length})`,
  )
  if (maintenanceAlerts.length === 0) {
    lines.push('- None.')
  } else {
    for (const alert of maintenanceAlerts) {
      const vehicleLabel = alert.vehicle
        ? `${alert.vehicle.plate} (${alert.vehicle.type})`
        : 'Unknown vehicle'
      lines.push(
        `- ${vehicleLabel} | ${alert.item.serviceType} | ${alert.info.label}: ${alert.info.reason}`,
      )
    }
  }

  lines.push('')
  lines.push(
    `CURRENT MONTH COSTS BY VEHICLE — ${formatMonthLabel(month)} (whole fleet)`,
  )
  lines.push(
    `Totals: fuel ${formatCurrency(report.totalFuelCost)} | expenses ${formatCurrency(report.totalMaintenanceExpenses)} | avg fuel consumption ${report.avgFuelConsumption === null ? 'N/A' : `${report.avgFuelConsumption.toFixed(1)} L/100 km`}`,
  )
  if (report.costByVehicle.length === 0) {
    lines.push('- No vehicles on file.')
  } else {
    for (const row of report.costByVehicle) {
      lines.push(
        `- ${row.plate} (${row.type}) | fuel: ${formatCurrency(row.fuelCost)} | expenses: ${formatCurrency(row.expenseCost)} | total: ${formatCurrency(row.totalCost)}`,
      )
    }
  }

  lines.push('')
  lines.push(`RECENT HANDOVER NOTES (latest ${recentHandovers.length})`)
  if (recentHandovers.length === 0) {
    lines.push('- None.')
  } else {
    for (const note of recentHandovers) {
      lines.push(
        `- ${note.date} | ${note.shift} shift | ${note.author} | ${brief(note.notes, 220)}`,
      )
    }
  }

  lines.push('')
  lines.push(`SAVED SITES / CUSTOMERS (${data.sites.length})`)
  if (data.sites.length === 0) {
    lines.push('- None.')
  } else {
    for (const site of data.sites.slice(0, 12)) {
      const contact = [site.contactName, site.contactPhone]
        .map((part) => part.trim())
        .filter(Boolean)
        .join(', ')
      lines.push(
        `- ${site.name} | address: ${site.address.trim() || 'n/a'} | contact: ${contact || 'n/a'} | instructions: ${brief(site.instructions, 120) || 'none'} | notes: ${brief(site.notes, 100) || 'none'}`,
      )
    }
  }

  return lines.join('\n')
}

/** Full system instruction: grounding rules + live snapshot. */
export function buildAiSystemPrompt(
  data: AppData,
  now: Date = new Date(),
): string {
  return `${AI_RULES}\n\n${buildAiSnapshot(data, now)}`
}

/**
 * System instruction for extracting one trip from a pasted dispatch message.
 * The model must answer with a single JSON object and only use real details.
 */
export function buildTripExtractionPrompt(
  data: AppData,
  now: Date = new Date(),
): string {
  const today = toISODate(now)
  const driverNames =
    data.drivers.map((driver) => driver.name).join(', ') || 'none'
  const vehicleList =
    data.vehicles
      .map((vehicle) => `${vehicle.plate} (${vehicle.type})`)
      .join(', ') || 'none'
  const siteNames =
    data.sites.map((site) => site.name).join(', ') || 'none'

  return [
    'You extract structured trip details from a messy dispatch message (WhatsApp, SMS or email) for Northline Transit.',
    `Today's local date is ${today} (${formatLongDate(today)}).`,
    'Use YYYY-MM-DD for dates and 24-hour HH:MM for times. If the year is omitted, assume the current year; if the date is omitted, use today. If an end time or duration is mentioned, compute endTime; otherwise use "".',
    'Match driverName and vehiclePlate to the known lists below when they clearly refer to one of them; otherwise copy the name/plate from the message. Never invent details that are not in the message — use "" for unknown fields.',
    `Known drivers: ${driverNames}`,
    `Known vehicles: ${vehicleList}`,
    `Known sites/customers: ${siteNames}`,
    'Return ONLY a single JSON object (no markdown fences, no commentary) with exactly these keys:',
    '{"from":"","to":"","date":"YYYY-MM-DD","time":"HH:MM","endTime":"","driverName":"","vehiclePlate":"","notes":"","confidence":"high|medium|low"}',
    'Use "notes" for extra operational details (passenger count, pickup contact, instructions). Do not include any other keys.',
  ].join('\n')
}
