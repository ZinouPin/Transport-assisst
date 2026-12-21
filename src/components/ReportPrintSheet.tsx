import {
  formatCurrency,
  formatMonthLabel,
  type MonthlyReport,
} from '../lib/analytics'
import { formatLongDate, todayISO } from '../lib/date'
import { TRIP_STATUSES } from '../types'

/**
 * Printable monthly operations report. Rendered through a portal into
 * `document.body` (outside `.app-shell`) so the `@media print` rules show only
 * this sheet when the user chooses Print report on the Reports page.
 */
export function ReportPrintSheet({
  report,
  vehicleLabel,
}: {
  report: MonthlyReport
  vehicleLabel: string
}) {
  const monthLabel = formatMonthLabel(report.month)
  return (
    <article
      className="print-sheet hidden bg-white text-slate-900"
      aria-label="Printable monthly report"
    >
      <header className="flex items-end justify-between gap-4 border-b-2 border-slate-800 pb-3">
        <div>
          <p className="text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase">
            Northline Transit · Transport Assistant
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Monthly Operations Report
          </h1>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold">{monthLabel}</p>
          <p className="text-xs text-slate-500">Scope: {vehicleLabel}</p>
          <p className="text-[10px] text-slate-400">
            Printed {formatLongDate(todayISO())}
          </p>
        </div>
      </header>

      <section className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border border-slate-300 px-2 py-2">
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            Total trips
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {report.totalTrips}
          </p>
        </div>
        <div className="rounded-lg border border-slate-300 px-2 py-2">
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            On-time rate
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {report.onTimeRate === null
              ? 'N/A'
              : `${report.onTimeRate.toFixed(1)}%`}
          </p>
        </div>
        <div className="rounded-lg border border-slate-300 px-2 py-2">
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            Delayed trips
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {report.delayedCount}
          </p>
        </div>
        <div className="rounded-lg border border-slate-300 px-2 py-2">
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            Total fuel cost
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {formatCurrency(report.totalFuelCost)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-300 px-2 py-2">
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            Avg consumption
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {report.avgFuelConsumption === null
              ? 'N/A'
              : `${report.avgFuelConsumption.toFixed(1)} L/100 km`}
          </p>
        </div>
        <div className="rounded-lg border border-slate-300 px-2 py-2">
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            Maintenance &amp; expenses
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {formatCurrency(report.totalMaintenanceExpenses)}
          </p>
        </div>
      </section>

      <section className="mt-5">
        <h2 className="mb-2 text-sm font-bold tracking-wide uppercase">
          Trips by status
        </h2>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-400 text-left text-[10px] tracking-wide text-slate-500 uppercase">
              <th className="py-1.5 pr-2 font-semibold">Status</th>
              <th className="py-1.5 text-right font-semibold">Trips</th>
            </tr>
          </thead>
          <tbody>
            {TRIP_STATUSES.map((status) => (
              <tr key={status} className="border-b border-slate-200">
                <td className="py-1.5 pr-2">{status}</td>
                <td className="py-1.5 text-right font-semibold tabular-nums">
                  {report.tripsByStatus[status]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mt-5">
        <h2 className="mb-2 text-sm font-bold tracking-wide uppercase">
          Trips per driver
        </h2>
        {report.tripsByDriver.length === 0 ? (
          <p className="text-sm text-slate-500">
            No assigned trips in this period.
          </p>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-400 text-left text-[10px] tracking-wide text-slate-500 uppercase">
                <th className="py-1.5 pr-2 font-semibold">Driver</th>
                <th className="py-1.5 text-right font-semibold">Trips</th>
              </tr>
            </thead>
            <tbody>
              {report.tripsByDriver.map((driver) => (
                <tr key={driver.driverId} className="border-b border-slate-200">
                  <td className="py-1.5 pr-2">{driver.name}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">
                    {driver.count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="mt-5">
        <h2 className="mb-2 text-sm font-bold tracking-wide uppercase">
          Cost per vehicle
        </h2>
        {report.costByVehicle.length === 0 ? (
          <p className="text-sm text-slate-500">No vehicles in scope.</p>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-400 text-left text-[10px] tracking-wide text-slate-500 uppercase">
                <th className="py-1.5 pr-2 font-semibold">Vehicle</th>
                <th className="py-1.5 pr-2 text-right font-semibold">Fuel</th>
                <th className="py-1.5 pr-2 text-right font-semibold">
                  Expenses
                </th>
                <th className="py-1.5 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {report.costByVehicle.map((row) => (
                <tr key={row.vehicleId} className="border-b border-slate-200">
                  <td className="py-1.5 pr-2">
                    <span className="font-semibold">{row.plate}</span> ·{' '}
                    {row.type}
                  </td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">
                    {formatCurrency(row.fuelCost)}
                  </td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">
                    {formatCurrency(row.expenseCost)}
                  </td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">
                    {formatCurrency(row.totalCost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="mt-5 border-t border-slate-200 pt-2 text-[10px] text-slate-500">
        On-time rate = completed trips / (completed + delayed trips) in the
        selected month. Fuel consumption is averaged from refuels with a
        recorded distance since the previous fill.
      </p>
    </article>
  )
}
