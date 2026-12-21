import { BarChart3, Download, Printer, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Field, Input, Select } from '../components/Form'
import { ReportPrintSheet } from '../components/ReportPrintSheet'
import { Button, Card, PageHeader } from '../components/ui'
import {
  buildMonthlyReport,
  buildMonthlyReportCsvRows,
  currentMonth,
  formatCurrency,
  formatMonthLabel,
  parseMonth,
} from '../lib/analytics'
import { cx } from '../lib/cx'
import { downloadCsv, type CsvColumn } from '../lib/csv'
import { pluralize } from '../lib/insights'
import { useAppData } from '../lib/store'
import { TRIP_STATUSES, type TripStatus } from '../types'

const STATUS_BAR: Record<TripStatus, string> = {
  Scheduled: 'bg-blue-500',
  'In Transit': 'bg-violet-500',
  Delayed: 'bg-amber-500',
  Completed: 'bg-emerald-500',
  Cancelled: 'bg-red-500',
}

interface ReportCsvRow {
  section: string
  label: string
  value: string
}

const REPORT_CSV_COLUMNS: CsvColumn<ReportCsvRow>[] = [
  { header: 'Section', value: (row) => row.section },
  { header: 'Metric', value: (row) => row.label },
  { header: 'Value', value: (row) => row.value },
]

function KpiCard({
  label,
  value,
  hint,
  accent = 'text-slate-900',
}: {
  label: string
  value: string
  hint: string
  accent?: string
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
      <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        {label}
      </p>
      <p className={cx('mt-1 text-2xl font-bold tabular-nums', accent)}>
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  )
}

function BarRow({
  label,
  value,
  max,
  barClass,
  valueLabel,
  sublabel,
}: {
  label: string
  value: number
  max: number
  barClass: string
  valueLabel: string
  sublabel?: string
}) {
  const width = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-medium text-slate-800">
          {label}
        </span>
        <span className="shrink-0 font-semibold tabular-nums text-slate-900">
          {valueLabel}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
        {value > 0 && (
          <div
            className={cx('h-full rounded-full', barClass)}
            style={{ width: `${width}%` }}
          />
        )}
      </div>
      {sublabel && (
        <p className="mt-1 text-xs text-slate-500">{sublabel}</p>
      )}
    </li>
  )
}

export function Reports() {
  const data = useAppData()
  const [month, setMonth] = useState(() => currentMonth())
  const [vehicleId, setVehicleId] = useState('all')
  const [exportNotice, setExportNotice] = useState<string | null>(null)

  const activeMonth = parseMonth(month) ? month : currentMonth()
  const report = useMemo(
    () => buildMonthlyReport(data, activeMonth, vehicleId),
    [data, activeMonth, vehicleId],
  )

  const sortedVehicles = useMemo(
    () => data.vehicles.toSorted((a, b) => a.plate.localeCompare(b.plate)),
    [data.vehicles],
  )

  const selectedVehicle = data.vehicles.find(
    (vehicle) => vehicle.id === vehicleId,
  )
  const vehicleLabel = selectedVehicle
    ? `${selectedVehicle.plate} (${selectedVehicle.type})`
    : 'Whole fleet'

  const statusMax = Math.max(1, ...Object.values(report.tripsByStatus))
  const driverMax = Math.max(
    1,
    ...report.tripsByDriver.map((driver) => driver.count),
  )
  const costMax = Math.max(
    1,
    ...report.costByVehicle.map((row) => row.totalCost),
  )

  const handleExport = () => {
    const rows = buildMonthlyReportCsvRows(report, vehicleLabel)
    const suffix = selectedVehicle ? `-${selectedVehicle.plate}` : ''
    downloadCsv(
      `monthly-report-${activeMonth}${suffix}`,
      REPORT_CSV_COLUMNS,
      rows,
    )
    setExportNotice(
      `Exported ${pluralize(rows.length, 'row')} for ${formatMonthLabel(activeMonth)} to CSV.`,
    )
  }

  return (
    <>
      <PageHeader
        title="Analytics & Monthly Reports"
        description="Monthly operations summary — trips, on-time performance, fuel consumption and vehicle costs."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={handleExport}
              title="Download the monthly report metrics as a CSV file"
            >
              <Download className="size-4" aria-hidden="true" />
              Export Monthly CSV
            </Button>
            <Button
              variant="secondary"
              onClick={() => window.print()}
              title="Print the monthly report or save it as a PDF"
            >
              <Printer className="size-4" aria-hidden="true" />
              Print Monthly Report
            </Button>
          </>
        }
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <Field label="Month" htmlFor="report-month">
            <Input
              id="report-month"
              type="month"
              value={month}
              onChange={(event) => {
                setMonth(event.target.value)
                setExportNotice(null)
              }}
            />
          </Field>
          <Field label="Vehicle" htmlFor="report-vehicle">
            <Select
              id="report-vehicle"
              value={vehicleId}
              onChange={(event) => {
                setVehicleId(event.target.value)
                setExportNotice(null)
              }}
            >
              <option value="all">Whole fleet</option>
              {sortedVehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.plate} · {vehicle.type}
                </option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2 lg:text-right">
            <p className="text-sm font-semibold text-slate-900">
              {formatMonthLabel(activeMonth)}
            </p>
            <p className="text-xs text-slate-500">Scope: {vehicleLabel}</p>
          </div>
        </div>
      </Card>

      {exportNotice && (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800"
        >
          <Download className="size-4 shrink-0" aria-hidden="true" />
          {exportNotice}
        </p>
      )}

      {/* ---------------------------------------------------------------- KPIs */}
      <section
        aria-label="Monthly key figures"
        className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <KpiCard
          label="Total trips"
          value={String(report.totalTrips)}
          hint={`${report.completedCount} completed · ${report.delayedCount} delayed`}
        />
        <KpiCard
          label="On-time rate"
          value={
            report.onTimeRate === null
              ? 'N/A'
              : `${report.onTimeRate.toFixed(1)}%`
          }
          hint="Completed / (completed + delayed)"
          accent={
            report.onTimeRate !== null && report.onTimeRate < 80
              ? 'text-amber-600'
              : 'text-slate-900'
          }
        />
        <KpiCard
          label="Delayed count"
          value={String(report.delayedCount)}
          hint={
            report.delayedCount === 0
              ? 'No delays recorded this period'
              : 'Trips marked Delayed in this period'
          }
          accent={report.delayedCount > 0 ? 'text-amber-600' : 'text-slate-900'}
        />
        <KpiCard
          label="Total fuel cost"
          value={formatCurrency(report.totalFuelCost)}
          hint={`From ${pluralize(report.fuelLogs.length, 'refuel')}`}
        />
        <KpiCard
          label="Avg fleet fuel consumption"
          value={
            report.avgFuelConsumption === null
              ? 'N/A'
              : `${report.avgFuelConsumption.toFixed(1)} L/100 km`
          }
          hint={
            report.avgFuelConsumption === null
              ? 'Needs at least two odometer readings'
              : 'Average across measured refuels'
          }
        />
        <KpiCard
          label="Maintenance & expenses cost"
          value={formatCurrency(report.totalMaintenanceExpenses)}
          hint={`From ${pluralize(report.expenses.length, 'expense')} in this period`}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* -------------------------------------------------- Trips by status */}
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <BarChart3 className="size-4 text-brand-600" aria-hidden="true" />
            Trips by status
          </h2>
          <ul className="mt-4 space-y-3.5">
            {TRIP_STATUSES.map((status) => (
              <BarRow
                key={status}
                label={status}
                value={report.tripsByStatus[status]}
                max={statusMax}
                barClass={STATUS_BAR[status]}
                valueLabel={`${report.tripsByStatus[status]} ${report.tripsByStatus[status] === 1 ? 'trip' : 'trips'}`}
              />
            ))}
          </ul>
        </Card>

        {/* -------------------------------------------------- Trips per driver */}
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <TrendingUp className="size-4 text-brand-600" aria-hidden="true" />
            Trips per driver
          </h2>
          {report.tripsByDriver.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No assigned trips in {formatMonthLabel(activeMonth)} for this
              scope.
            </p>
          ) : (
            <ul className="mt-4 space-y-3.5">
              {report.tripsByDriver.map((driver) => (
                <BarRow
                  key={driver.driverId}
                  label={driver.name}
                  value={driver.count}
                  max={driverMax}
                  barClass="bg-brand-500"
                  valueLabel={`${driver.count} ${driver.count === 1 ? 'trip' : 'trips'}`}
                />
              ))}
            </ul>
          )}
        </Card>

        {/* ------------------------------------------------- Cost per vehicle */}
        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <BarChart3 className="size-4 text-brand-600" aria-hidden="true" />
              Fuel &amp; expense cost per vehicle
            </h2>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-brand-500" />
                Fuel
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-amber-500" />
                Expenses
              </span>
            </div>
          </div>
          {report.costByVehicle.every((row) => row.totalCost === 0) ? (
            <p className="mt-4 text-sm text-slate-500">
              No fuel or expense spend recorded in{' '}
              {formatMonthLabel(activeMonth)} for this scope.
            </p>
          ) : (
            <ul className="mt-4 space-y-4">
              {report.costByVehicle.map((row) => {
                const width =
                  row.totalCost > 0
                    ? Math.max(2, Math.round((row.totalCost / costMax) * 100))
                    : 0
                const fuelShare =
                  row.totalCost > 0 ? (row.fuelCost / row.totalCost) * 100 : 0
                const expenseShare =
                  row.totalCost > 0 ? (row.expenseCost / row.totalCost) * 100 : 0
                return (
                  <li key={row.vehicleId}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-slate-800">
                        {row.plate}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          · {row.type}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatCurrency(row.totalCost)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                      {row.totalCost > 0 && (
                        <div
                          className="flex h-full overflow-hidden rounded-full"
                          style={{ width: `${width}%` }}
                        >
                          <div
                            className="h-full bg-brand-500"
                            style={{ width: `${fuelShare}%` }}
                          />
                          <div
                            className="h-full bg-amber-500"
                            style={{ width: `${expenseShare}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Fuel {formatCurrency(row.fuelCost)} · Expenses{' '}
                      {formatCurrency(row.expenseCost)}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      {createPortal(
        <ReportPrintSheet report={report} vehicleLabel={vehicleLabel} />,
        document.body,
      )}
    </>
  )
}
