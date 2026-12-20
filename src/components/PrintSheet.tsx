import {
  countTripsByStatus,
  getDocumentAlerts,
  getUnresolvedIncidents,
  indexById,
  incidentRef,
  sortTrips,
} from '../lib/insights'
import { formatLongDate, todayISO } from '../lib/date'
import { countTripDocuments } from '../lib/tripDocs'
import { getOverdueTrips } from '../lib/trips'
import type { AppData } from '../types'

/**
 * Clean one-page daily dispatch sheet. Hidden on screen and shown only by the
 * `@media print` rules in `src/index.css` when the user chooses Print sheet.
 */
export function PrintSheet({ data }: { data: AppData }) {
  const today = todayISO()
  const todaysTrips = sortTrips(data.trips.filter((trip) => trip.date === today))
  const counts = countTripsByStatus(todaysTrips)
  const driversById = indexById(data.drivers)
  const vehiclesById = indexById(data.vehicles)
  const openIncidents = getUnresolvedIncidents(data.incidents)
  const todaysNotes = data.handovers
    .filter((note) => note.date === today)
    .toSorted(
      (a, b) =>
        a.shift.localeCompare(b.shift) || a.createdAt.localeCompare(b.createdAt),
    )
  const overdueTrips = getOverdueTrips(data.trips)
  const documentAlerts = getDocumentAlerts(data, 30)

  return (
    <article
      className="print-sheet hidden bg-white text-slate-900"
      aria-label="Printable daily dispatch sheet"
    >
      <header className="flex items-end justify-between gap-4 border-b-2 border-slate-800 pb-3">
        <div>
          <p className="text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase">
            Northline Transit · Transport Assistant
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Daily Dispatch Sheet
          </h1>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold">{formatLongDate(today)}</p>
          <p className="text-xs text-slate-500">
            Today&apos;s trips: {todaysTrips.length} · Overdue: {overdueTrips.length}
          </p>
        </div>
      </header>

      <section className="mt-4 grid grid-cols-5 gap-2 text-center">
        {(['Scheduled', 'In Transit', 'Delayed', 'Completed'] as const).map(
          (status) => (
            <div
              key={status}
              className="rounded-lg border border-slate-300 px-2 py-2"
            >
              <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                {status}
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums">
                {counts[status]}
              </p>
            </div>
          ),
        )}
        <div className="rounded-lg border border-slate-300 px-2 py-2">
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            Open incidents
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {openIncidents.length}
          </p>
        </div>
      </section>

      <section className="mt-5">
        <h2 className="mb-2 text-sm font-bold tracking-wide uppercase">
          Today&apos;s dispatch
        </h2>
        {todaysTrips.length === 0 ? (
          <p className="text-sm text-slate-500">
            No trips scheduled for today.
          </p>
        ) : (
          <div role="table" aria-label="Today's dispatch" className="text-xs">
            <div
              role="row"
              className="grid grid-cols-[4.5rem_5.5rem_minmax(0,1fr)_7.5rem_9.5rem_6.5rem_2rem] gap-x-2 border-b border-slate-400 py-1.5 text-[10px] tracking-wide text-slate-500 uppercase"
            >
              <span role="columnheader">Trip ID</span>
              <span role="columnheader">Time</span>
              <span role="columnheader">Route</span>
              <span role="columnheader">Driver</span>
              <span role="columnheader">Vehicle</span>
              <span role="columnheader">Status</span>
              <span role="columnheader" className="text-right">
                Docs
              </span>
            </div>
            {todaysTrips.map((trip) => {
              const driver = driversById.get(trip.driverId)
              const vehicle = vehiclesById.get(trip.vehicleId)
              const docs = countTripDocuments(trip.documents)
              return (
                <div
                  key={trip.id}
                  role="row"
                  className="grid grid-cols-[4.5rem_5.5rem_minmax(0,1fr)_7.5rem_9.5rem_6.5rem_2rem] items-start gap-x-2 border-b border-slate-200 py-1.5"
                >
                  <span role="cell" className="font-semibold whitespace-nowrap">
                    {trip.code}
                  </span>
                  <span role="cell" className="whitespace-nowrap tabular-nums">
                    {trip.time}
                    {trip.endTime ? `–${trip.endTime}` : ''}
                  </span>
                  <span role="cell">
                    {trip.from} → {trip.to}
                  </span>
                  <span role="cell" className="whitespace-nowrap">
                    {driver?.name ?? 'Unassigned'}
                  </span>
                  <span role="cell" className="whitespace-nowrap">
                    {vehicle ? `${vehicle.plate} (${vehicle.type})` : 'Unassigned'}
                  </span>
                  <span role="cell" className="whitespace-nowrap">
                    {trip.status}
                    {overdueTrips.some((overdue) => overdue.id === trip.id)
                      ? ' · OVERDUE'
                      : ''}
                  </span>
                  <span role="cell" className="text-right whitespace-nowrap">
                    {docs}/4
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="mt-5">
        <h2 className="mb-2 text-sm font-bold tracking-wide uppercase">
          Open incidents ({openIncidents.length})
        </h2>
        {openIncidents.length === 0 ? (
          <p className="text-sm text-slate-500">No open incidents.</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {openIncidents.map((incident) => (
              <li key={incident.id} className="flex gap-2">
                <span className="font-semibold whitespace-nowrap">
                  [{incident.severity}] {incidentRef(incident)}
                </span>
                <span>
                  {incident.title} — {incident.status}
                  {incident.description ? ` · ${incident.description}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5">
        <h2 className="mb-2 text-sm font-bold tracking-wide uppercase">
          Handover notes ({todaysNotes.length})
        </h2>
        {todaysNotes.length === 0 ? (
          <p className="text-sm text-slate-500">
            No handover notes recorded for today.
          </p>
        ) : (
          <ul className="space-y-2 text-xs">
            {todaysNotes.map((note) => (
              <li key={note.id}>
                <span className="font-semibold">
                  {note.shift} shift · {note.author}:
                </span>{' '}
                <span className="whitespace-pre-line">{note.notes}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {overdueTrips.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-sm font-bold tracking-wide uppercase">
            Overdue trips ({overdueTrips.length})
          </h2>
          <ul className="space-y-1 text-xs">
            {overdueTrips.map((trip) => (
              <li key={trip.id}>
                {trip.code} · {trip.date} {trip.time} · {trip.from} → {trip.to} ·{' '}
                {trip.status}
              </li>
            ))}
          </ul>
        </section>
      )}

      {documentAlerts.length > 0 && (
        <p className="mt-5 border-t border-slate-200 pt-2 text-[10px] text-slate-500">
          Compliance note: {documentAlerts.length} vehicle document or driver
          licence alert{documentAlerts.length === 1 ? '' : 's'} within 30 days.
        </p>
      )}
    </article>
  )
}
