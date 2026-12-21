import {
  Bus,
  Check,
  CircleCheck,
  Download,
  FileDown,
  Fuel,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  TriangleAlert,
  Upload,
  UserRound,
  Wrench,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useUnsavedChanges } from '../lib/useUnsavedChanges'
import { CsvImportModal } from '../components/CsvImportModal'
import { ExpensesManager } from '../components/ExpensesManager'
import {
  FuelLogFormModal,
  MaintenanceFormModal,
} from '../components/FleetLogModals'
import { SitesManager } from '../components/SitesManager'
import { Field, FormAlert, Input, Select } from '../components/Form'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  InlineStatusSelect,
  Modal,
  PageHeader,
} from '../components/ui'
import { cx } from '../lib/cx'
import { downloadCsv, downloadCsvTemplate, type CsvColumn } from '../lib/csv'
import {
  DRIVER_IMPORT_HEADERS,
  DRIVER_TEMPLATE_FILENAME,
  VEHICLE_IMPORT_HEADERS,
  VEHICLE_TEMPLATE_FILENAME,
  parseDriverCsv,
  parseVehicleCsv,
  type DriverCsvRow,
  type VehicleCsvRow,
} from '../lib/csvImport'
import { formatDate, parseISODate, shiftedISO, todayISO } from '../lib/date'
import {
  computeVehicleFuelStats,
  enrichFuelLogs,
  formatNumber,
  latestOdometerByVehicle,
  type EnrichedFuelLog,
} from '../lib/fuel'
import {
  DRIVER_STATUS_TONE,
  VEHICLE_STATUS_TONE,
  expiryInfo,
  getDocumentAlerts,
  pluralize,
  type ExpiryInfo,
} from '../lib/insights'
import {
  getMaintenanceAlerts,
  maintenanceInfo,
  type MaintenanceInfo,
} from '../lib/maintenance'
import {
  addDriver,
  addVehicle,
  deleteDriver,
  deleteFuelLog,
  deleteMaintenanceItem,
  deleteVehicle,
  importDrivers,
  importVehicles,
  setDriverStatus,
  setVehicleStatus,
  updateDriver,
  updateVehicle,
  useAppData,
  type DriverInput,
  type VehicleInput,
} from '../lib/store'
import {
  DRIVER_STATUSES,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
  type Driver,
  type FuelLog,
  type MaintenanceItem,
  type Trip,
  type Vehicle,
} from '../types'

type FleetTab =
  | 'vehicles'
  | 'drivers'
  | 'fuel'
  | 'maintenance'
  | 'expenses'
  | 'sites'

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function fuelCsvColumns(
  vehiclesById: Map<string, Vehicle>,
): CsvColumn<EnrichedFuelLog>[] {
  return [
    { header: 'Date', value: (log) => log.date },
    {
      header: 'Vehicle',
      value: (log) => {
        const vehicle = vehiclesById.get(log.vehicleId)
        return vehicle ? `${vehicle.plate} (${vehicle.type})` : 'Unassigned'
      },
    },
    { header: 'Odometer (km)', value: (log) => String(log.odometer) },
    {
      header: 'Distance since previous (km)',
      value: (log) =>
        log.distanceKm !== null ? String(log.distanceKm) : '',
    },
    { header: 'Liters', value: (log) => String(log.liters) },
    {
      header: 'L/100 km',
      value: (log) =>
        log.lPer100Km !== null ? log.lPer100Km.toFixed(2) : '',
    },
    {
      header: 'Cost per km',
      value: (log) => (log.costPerKm !== null ? log.costPerKm.toFixed(2) : ''),
    },
    { header: 'Total cost', value: (log) => log.totalCost.toFixed(2) },
    { header: 'Station / Notes', value: (log) => log.stationNotes },
  ]
}

export function FleetDrivers() {
  const data = useAppData()

  const [tab, setTab] = useState<FleetTab>('vehicles')
  const [query, setQuery] = useState('')

  const [vehicleForm, setVehicleForm] = useState<{
    vehicle: Vehicle | null
  } | null>(null)
  const [driverForm, setDriverForm] = useState<{ driver: Driver | null } | null>(
    null,
  )
  const [fuelForm, setFuelForm] = useState<{ log: FuelLog | null } | null>(null)
  const [maintenanceForm, setMaintenanceForm] = useState<{
    item: MaintenanceItem | null
  } | null>(null)
  const [fuelVehicleFilter, setFuelVehicleFilter] = useState<string>('all')
  const [deletingVehicle, setDeletingVehicle] = useState<Vehicle | null>(null)
  const [deletingDriver, setDeletingDriver] = useState<Driver | null>(null)
  const [deletingFuelLog, setDeletingFuelLog] = useState<FuelLog | null>(null)
  const [deletingMaintenance, setDeletingMaintenance] =
    useState<MaintenanceItem | null>(null)
  const [importTarget, setImportTarget] = useState<
    'vehicles' | 'drivers' | null
  >(null)
  const [importNotice, setImportNotice] = useState<string | null>(null)

  useEffect(() => {
    if (importNotice === null) return
    const timer = window.setTimeout(() => setImportNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [importNotice])

  const vehicleDocAlerts = useMemo(
    () => getDocumentAlerts({ vehicles: data.vehicles, drivers: [] }).length,
    [data.vehicles],
  )
  const driverDocAlerts = useMemo(
    () => getDocumentAlerts({ vehicles: [], drivers: data.drivers }).length,
    [data.drivers],
  )

  const needle = query.trim().toLowerCase()

  const visibleVehicles = useMemo(() => {
    const list = data.vehicles.filter((vehicle) => {
      if (!needle) return true
      return [vehicle.plate, vehicle.model, vehicle.type, vehicle.status]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
    return list.toSorted(
      (a, b) =>
        a.plate.localeCompare(b.plate) || a.model.localeCompare(b.model),
    )
  }, [data.vehicles, needle])

  const visibleDrivers = useMemo(() => {
    const list = data.drivers.filter((driver) => {
      if (!needle) return true
      return [driver.name, driver.phone, driver.status]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
    return list.toSorted((a, b) => a.name.localeCompare(b.name))
  }, [data.drivers, needle])

  const vehiclesById = useMemo(
    () => new Map(data.vehicles.map((vehicle) => [vehicle.id, vehicle])),
    [data.vehicles],
  )

  const enrichedFuelLogs = useMemo(
    () => enrichFuelLogs(data.fuelLogs),
    [data.fuelLogs],
  )

  const fuelVehicleStats = useMemo(
    () => computeVehicleFuelStats(data.fuelLogs, data.vehicles),
    [data.fuelLogs, data.vehicles],
  )

  const visibleFuelLogs = useMemo(() => {
    return enrichedFuelLogs.filter((log) => {
      if (fuelVehicleFilter !== 'all' && log.vehicleId !== fuelVehicleFilter) {
        return false
      }
      if (!needle) return true
      const vehicle = vehiclesById.get(log.vehicleId)
      return [
        log.date,
        log.stationNotes,
        String(log.odometer),
        String(log.liters),
        vehicle?.plate ?? '',
        vehicle?.model ?? '',
        vehicle?.type ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [enrichedFuelLogs, fuelVehicleFilter, needle, vehiclesById])

  const latestOdometers = useMemo(
    () => latestOdometerByVehicle(data.fuelLogs),
    [data.fuelLogs],
  )

  const maintenanceRows = useMemo(() => {
    const today = todayISO()
    return data.maintenanceItems
      .map((item) => ({
        item,
        vehicle: vehiclesById.get(item.vehicleId),
        info: maintenanceInfo(item, latestOdometers.get(item.vehicleId), today),
      }))
      .filter((row) => {
        if (!needle) return true
        return [
          row.item.serviceType,
          row.item.notes,
          row.item.status,
          row.item.dueDate,
          row.item.dueOdometer !== undefined
            ? String(row.item.dueOdometer)
            : '',
          row.vehicle?.plate ?? '',
          row.vehicle?.model ?? '',
          row.vehicle?.type ?? '',
          row.info.label,
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle)
      })
      .toSorted((a, b) => {
        const rank: Record<MaintenanceInfo['state'], number> = {
          overdue: 0,
          'due-soon': 1,
          upcoming: 2,
          done: 3,
        }
        return (
          rank[a.info.state] - rank[b.info.state] ||
          a.item.dueDate.localeCompare(b.item.dueDate) ||
          (a.vehicle?.plate ?? '').localeCompare(b.vehicle?.plate ?? '')
        )
      })
  }, [data.maintenanceItems, latestOdometers, needle, vehiclesById])

  const maintenanceAlertCount = useMemo(
    () => getMaintenanceAlerts(data).length,
    [data],
  )

  const switchTab = (next: FleetTab) => {
    setTab(next)
    setQuery('')
  }

  const confirmDeleteVehicle = () => {
    if (!deletingVehicle) return
    deleteVehicle(deletingVehicle.id)
    setDeletingVehicle(null)
  }

  const confirmDeleteDriver = () => {
    if (!deletingDriver) return
    deleteDriver(deletingDriver.id)
    setDeletingDriver(null)
  }

  const confirmDeleteFuelLog = () => {
    if (!deletingFuelLog) return
    deleteFuelLog(deletingFuelLog.id)
    setDeletingFuelLog(null)
  }

  const confirmDeleteMaintenance = () => {
    if (!deletingMaintenance) return
    deleteMaintenanceItem(deletingMaintenance.id)
    setDeletingMaintenance(null)
  }

  const handleExportFuel = () => {
    downloadCsv(
      `fuel-log-${todayISO()}`,
      fuelCsvColumns(vehiclesById),
      visibleFuelLogs,
    )
  }

  const handleImportVehicles = (rows: VehicleCsvRow[]) => {
    const added = importVehicles(rows)
    setImportTarget(null)
    setQuery('')
    setTab('vehicles')
    setImportNotice(
      added.length > 0
        ? `Imported ${pluralize(added.length, 'vehicle')} from CSV.`
        : 'No vehicles were imported.',
    )
  }

  const handleImportDrivers = (rows: DriverCsvRow[]) => {
    const added = importDrivers(rows)
    setImportTarget(null)
    setQuery('')
    setTab('drivers')
    setImportNotice(
      added.length > 0
        ? `Imported ${pluralize(added.length, 'driver')} from CSV.`
        : 'No drivers were imported.',
    )
  }

  const vehicleDeleteTrips = deletingVehicle
    ? data.trips.filter((trip) => trip.vehicleId === deletingVehicle.id)
    : []
  const driverDeleteTrips = deletingDriver
    ? data.trips.filter((trip) => trip.driverId === deletingDriver.id)
    : []

  return (
    <>
      <PageHeader
        title="Fleet & Drivers"
        description="Keep vehicles, drivers, fuel and maintenance compliant, available and ready to dispatch."
        actions={
          tab === 'vehicles' ? (
            <>
              <Button
                variant="secondary"
                onClick={() => setImportTarget('vehicles')}
                title="Import vehicles from a CSV file with a preview before saving"
              >
                <Upload className="size-4" aria-hidden="true" />
                Import CSV
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  downloadCsvTemplate(
                    VEHICLE_TEMPLATE_FILENAME,
                    VEHICLE_IMPORT_HEADERS,
                  )
                }
                title="Download a blank CSV template with the right column headers"
              >
                <FileDown className="size-4" aria-hidden="true" />
                CSV template
              </Button>
              <Button onClick={() => setVehicleForm({ vehicle: null })}>
                <Plus className="size-4" aria-hidden="true" />
                Add vehicle
              </Button>
            </>
          ) : tab === 'drivers' ? (
            <>
              <Button
                variant="secondary"
                onClick={() => setImportTarget('drivers')}
                title="Import drivers from a CSV file with a preview before saving"
              >
                <Upload className="size-4" aria-hidden="true" />
                Import CSV
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  downloadCsvTemplate(
                    DRIVER_TEMPLATE_FILENAME,
                    DRIVER_IMPORT_HEADERS,
                  )
                }
                title="Download a blank CSV template with the right column headers"
              >
                <FileDown className="size-4" aria-hidden="true" />
                CSV template
              </Button>
              <Button onClick={() => setDriverForm({ driver: null })}>
                <Plus className="size-4" aria-hidden="true" />
                Add driver
              </Button>
            </>
          ) : tab === 'fuel' ? (
            <>
              <Button
                variant="secondary"
                onClick={handleExportFuel}
                disabled={visibleFuelLogs.length === 0}
                title={`Download the ${visibleFuelLogs.length} fuel log${visibleFuelLogs.length === 1 ? '' : 's'} currently shown as a CSV file`}
              >
                <Download className="size-4" aria-hidden="true" />
                Export CSV
              </Button>
              <Button onClick={() => setFuelForm({ log: null })}>
                <Plus className="size-4" aria-hidden="true" />
                Add fuel log
              </Button>
            </>
          ) : tab === 'maintenance' ? (
            <>
              <Button onClick={() => setMaintenanceForm({ item: null })}>
                <Plus className="size-4" aria-hidden="true" />
                Add maintenance
              </Button>
            </>
          ) : undefined
        }
      />

      {importNotice && (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800"
        >
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
          {importNotice}
        </p>
      )}

      {/* ------------------------------------------------------ Tabs + search */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Fleet records"
          className="scroll-slim inline-flex max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
        >
          <TabButton
            active={tab === 'vehicles'}
            onClick={() => switchTab('vehicles')}
            icon={<Bus className="size-4" aria-hidden="true" />}
            label="Vehicles"
            count={data.vehicles.length}
          />
          <TabButton
            active={tab === 'drivers'}
            onClick={() => switchTab('drivers')}
            icon={<UserRound className="size-4" aria-hidden="true" />}
            label="Drivers"
            count={data.drivers.length}
          />
          <TabButton
            active={tab === 'fuel'}
            onClick={() => switchTab('fuel')}
            icon={<Fuel className="size-4" aria-hidden="true" />}
            label="Fuel"
            count={data.fuelLogs.length}
          />
          <TabButton
            active={tab === 'maintenance'}
            onClick={() => switchTab('maintenance')}
            icon={<Wrench className="size-4" aria-hidden="true" />}
            label="Maintenance"
            count={data.maintenanceItems.length}
          />
          <TabButton
            active={tab === 'expenses'}
            onClick={() => switchTab('expenses')}
            icon={<Receipt className="size-4" aria-hidden="true" />}
            label="Expenses"
            count={data.expenses.length}
          />
          <TabButton
            active={tab === 'sites'}
            onClick={() => switchTab('sites')}
            icon={<MapPin className="size-4" aria-hidden="true" />}
            label="Sites"
            count={data.sites.length}
          />
        </div>

        <div className="relative sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              tab === 'vehicles'
                ? 'Search plate, model or type'
                : tab === 'drivers'
                  ? 'Search name, phone or status'
                  : tab === 'fuel'
                    ? 'Search vehicle, station or notes'
                    : tab === 'maintenance'
                      ? 'Search vehicle, service or notes'
                      : tab === 'expenses'
                        ? 'Search category, vehicle or notes'
                        : 'Search site, address or contact'
            }
            aria-label={
              tab === 'vehicles'
                ? 'Search vehicles'
                : tab === 'drivers'
                  ? 'Search drivers'
                  : tab === 'fuel'
                    ? 'Search fuel logs'
                    : tab === 'maintenance'
                      ? 'Search maintenance'
                      : tab === 'expenses'
                        ? 'Search expenses'
                        : 'Search sites'
            }
            className="pr-9 pl-9"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* -------------------------------------------------------- Vehicles tab */}
      {tab === 'vehicles' && (
        <div role="tabpanel" aria-label="Vehicles">
          <ResultsMeta
            shown={visibleVehicles.length}
            total={data.vehicles.length}
            noun="vehicle"
            alertCount={vehicleDocAlerts}
            alertNoun="vehicle document"
          />

          {visibleVehicles.length === 0 ? (
            <Card>
              {data.vehicles.length === 0 ? (
                <EmptyState
                  icon={<Bus className="size-5" aria-hidden="true" />}
                  title="No vehicles in the fleet yet"
                  description="Add buses, coaches, vans or trucks to assign them to trips and track their documents."
                  action={
                    <Button onClick={() => setVehicleForm({ vehicle: null })}>
                      <Plus className="size-4" aria-hidden="true" />
                      Add vehicle
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<Search className="size-5" aria-hidden="true" />}
                  title="No vehicles match your search"
                  description="Try a plate number, model or vehicle type."
                  action={
                    <Button variant="secondary" onClick={() => setQuery('')}>
                      Clear search
                    </Button>
                  }
                />
              )}
            </Card>
          ) : (
            <>
              {/* Desktop table */}
              <Card className="hidden overflow-hidden lg:block">
                <div className="scroll-slim overflow-x-auto">
                  <table className="w-full min-w-[48rem] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                        <th scope="col" className="px-5 py-3">
                          Vehicle
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Status
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Insurance expiry
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Inspection expiry
                        </th>
                        <th scope="col" className="px-5 py-3 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleVehicles.map((vehicle) => (
                        <tr
                          key={vehicle.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                                <Bus className="size-4.5" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-bold whitespace-nowrap text-slate-900">
                                  {vehicle.plate}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-slate-500">
                                  {vehicle.model
                                    ? `${vehicle.model} · ${vehicle.type}`
                                    : vehicle.type}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3.5">
                            <InlineStatusSelect
                              value={vehicle.status}
                              options={VEHICLE_STATUSES}
                              tones={VEHICLE_STATUS_TONE}
                              ariaLabel={`Change status for ${vehicle.plate}`}
                              onChange={(status) =>
                                setVehicleStatus(vehicle.id, status)
                              }
                            />
                          </td>
                          <td className="px-3 py-3.5">
                            <ExpiryCell date={vehicle.insuranceExpiry} />
                          </td>
                          <td className="px-3 py-3.5">
                            <ExpiryCell date={vehicle.inspectionExpiry} />
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Edit ${vehicle.plate}`}
                                title="Edit vehicle"
                                onClick={() => setVehicleForm({ vehicle })}
                              >
                                <Pencil className="size-4" aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Delete ${vehicle.plate}`}
                                title="Delete vehicle"
                                className="text-slate-500 hover:bg-red-50 hover:text-red-600"
                                onClick={() => setDeletingVehicle(vehicle)}
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Mobile & tablet cards */}
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                {visibleVehicles.map((vehicle) => (
                  <li
                    key={vehicle.id}
                    className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                          <Bus className="size-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            {vehicle.plate}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {vehicle.model
                              ? `${vehicle.model} · ${vehicle.type}`
                              : vehicle.type}
                          </p>
                        </div>
                      </div>
                      <InlineStatusSelect
                        value={vehicle.status}
                        options={VEHICLE_STATUSES}
                        tones={VEHICLE_STATUS_TONE}
                        ariaLabel={`Change status for ${vehicle.plate}`}
                        onChange={(status) =>
                          setVehicleStatus(vehicle.id, status)
                        }
                      />
                    </div>

                    <dl className="mt-4 grid flex-1 grid-cols-2 gap-3">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                          Insurance
                        </dt>
                        <dd className="mt-1.5">
                          <ExpiryCell date={vehicle.insuranceExpiry} />
                        </dd>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                          Inspection
                        </dt>
                        <dd className="mt-1.5">
                          <ExpiryCell date={vehicle.inspectionExpiry} />
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3 flex items-center justify-end gap-1 border-t border-slate-100 pt-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setVehicleForm({ vehicle })}
                        aria-label={`Edit ${vehicle.plate}`}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        onClick={() => setDeletingVehicle(vehicle)}
                        aria-label={`Delete ${vehicle.plate}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {/* --------------------------------------------------------- Drivers tab */}
      {tab === 'drivers' && (
        <div role="tabpanel" aria-label="Drivers">
          <ResultsMeta
            shown={visibleDrivers.length}
            total={data.drivers.length}
            noun="driver"
            alertCount={driverDocAlerts}
            alertNoun="licence"
          />

          {visibleDrivers.length === 0 ? (
            <Card>
              {data.drivers.length === 0 ? (
                <EmptyState
                  icon={<UserRound className="size-5" aria-hidden="true" />}
                  title="No drivers on the roster yet"
                  description="Add drivers with their phone number and licence expiry so you can assign them to trips."
                  action={
                    <Button onClick={() => setDriverForm({ driver: null })}>
                      <Plus className="size-4" aria-hidden="true" />
                      Add driver
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<Search className="size-5" aria-hidden="true" />}
                  title="No drivers match your search"
                  description="Try a name, phone number or status."
                  action={
                    <Button variant="secondary" onClick={() => setQuery('')}>
                      Clear search
                    </Button>
                  }
                />
              )}
            </Card>
          ) : (
            <>
              {/* Desktop table */}
              <Card className="hidden overflow-hidden lg:block">
                <div className="scroll-slim overflow-x-auto">
                  <table className="w-full min-w-[44rem] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                        <th scope="col" className="px-5 py-3">
                          Driver
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Status
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Licence expiry
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Today&apos;s trips
                        </th>
                        <th scope="col" className="px-5 py-3 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleDrivers.map((driver) => {
                        const assigned = todaysTripsFor(
                          data.trips,
                          'driverId',
                          driver.id,
                        )
                        return (
                          <tr
                            key={driver.id}
                            className="transition-colors hover:bg-slate-50/70"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
                                  {initials(driver.name)}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-bold whitespace-nowrap text-slate-900">
                                    {driver.name}
                                  </p>
                                  <p className="mt-0.5 text-xs whitespace-nowrap text-slate-500">
                                    {driver.phone}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3.5">
                              <InlineStatusSelect
                                value={driver.status}
                                options={DRIVER_STATUSES}
                                tones={DRIVER_STATUS_TONE}
                                ariaLabel={`Change status for ${driver.name}`}
                                onChange={(status) =>
                                  setDriverStatus(driver.id, status)
                                }
                              />
                            </td>
                            <td className="px-3 py-3.5">
                              <ExpiryCell date={driver.licenseExpiry} />
                            </td>
                            <td className="px-3 py-3.5 text-sm text-slate-600">
                              {assigned.length === 0 ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <span className="whitespace-nowrap">
                                  {pluralize(assigned.length, 'trip')}
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center justify-end gap-0.5">
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Edit ${driver.name}`}
                                  title="Edit driver"
                                  onClick={() => setDriverForm({ driver })}
                                >
                                  <Pencil
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Delete ${driver.name}`}
                                  title="Delete driver"
                                  className="text-slate-500 hover:bg-red-50 hover:text-red-600"
                                  onClick={() => setDeletingDriver(driver)}
                                >
                                  <Trash2
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Mobile & tablet cards */}
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                {visibleDrivers.map((driver) => (
                  <li
                    key={driver.id}
                    className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
                          {initials(driver.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {driver.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {driver.phone}
                          </p>
                        </div>
                      </div>
                      <InlineStatusSelect
                        value={driver.status}
                        options={DRIVER_STATUSES}
                        tones={DRIVER_STATUS_TONE}
                        ariaLabel={`Change status for ${driver.name}`}
                        onChange={(status) =>
                          setDriverStatus(driver.id, status)
                        }
                      />
                    </div>

                    <div className="mt-4 flex-1 rounded-xl bg-slate-50 p-3">
                      <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                        Licence expiry
                      </p>
                      <div className="mt-1.5">
                        <ExpiryCell date={driver.licenseExpiry} />
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-1 border-t border-slate-100 pt-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDriverForm({ driver })}
                        aria-label={`Edit ${driver.name}`}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        onClick={() => setDeletingDriver(driver)}
                        aria-label={`Delete ${driver.name}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------ Fuel tab */}
      {tab === 'fuel' && (
        <div role="tabpanel" aria-label="Fuel">
          <div className="mb-3 flex flex-col gap-3 px-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Showing{' '}
              <span className="font-semibold text-slate-700 tabular-nums">
                {visibleFuelLogs.length}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-700 tabular-nums">
                {data.fuelLogs.length}
              </span>{' '}
              fuel {data.fuelLogs.length === 1 ? 'log' : 'logs'}
            </p>
            <div className="flex items-center gap-2">
              <label
                htmlFor="fuel-vehicle-filter"
                className="text-xs font-medium text-slate-500"
              >
                Vehicle
              </label>
              <Select
                id="fuel-vehicle-filter"
                aria-label="Filter fuel logs by vehicle"
                value={fuelVehicleFilter}
                onChange={(event) => setFuelVehicleFilter(event.target.value)}
                className="w-44 sm:w-56"
              >
                <option value="all">All vehicles</option>
                {data.vehicles
                  .toSorted((a, b) => a.plate.localeCompare(b.plate))
                  .map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.plate} · {vehicle.type}
                    </option>
                  ))}
              </Select>
            </div>
          </div>

          {fuelVehicleStats.length > 0 && (
            <ul
              aria-label="Fuel averages by vehicle"
              className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
            >
              {fuelVehicleStats.map(({ vehicle, stats }) => {
                const hasAverage =
                  stats.entries >= 2 && stats.averageLPer100Km !== null
                return (
                  <li
                    key={vehicle.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {vehicle.plate}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {vehicle.model || vehicle.type}
                        </p>
                      </div>
                      <Badge tone="slate">
                        {stats.entries} {stats.entries === 1 ? 'log' : 'logs'}
                      </Badge>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <dt className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                          Average
                        </dt>
                        <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                          {hasAverage
                            ? `${formatNumber(stats.averageLPer100Km ?? 0, 1)} L/100 km`
                            : '—'}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <dt className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                          Cost / km
                        </dt>
                        <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                          {hasAverage && stats.averageCostPerKm !== null
                            ? `$${stats.averageCostPerKm.toFixed(2)}`
                            : '—'}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
                      {stats.latestOdometer !== null
                        ? `Latest odometer: ${formatNumber(stats.latestOdometer, 0)} km`
                        : 'No odometer reading yet'}
                      {!hasAverage && ' · add a second refuel for averages'}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}

          {visibleFuelLogs.length === 0 ? (
            <Card>
              {data.fuelLogs.length === 0 ? (
                <EmptyState
                  icon={<Fuel className="size-5" aria-hidden="true" />}
                  title="No fuel logs yet"
                  description="Record refuels to track mileage, L/100 km and cost per kilometre for each vehicle."
                  action={
                    <Button onClick={() => setFuelForm({ log: null })}>
                      <Plus className="size-4" aria-hidden="true" />
                      Add fuel log
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<Search className="size-5" aria-hidden="true" />}
                  title="No fuel logs match your filters"
                  description="Try a different search term or vehicle filter."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setQuery('')
                        setFuelVehicleFilter('all')
                      }}
                    >
                      Clear filters
                    </Button>
                  }
                />
              )}
            </Card>
          ) : (
            <>
              {/* Desktop table */}
              <Card className="hidden overflow-hidden lg:block">
                <div className="scroll-slim overflow-x-auto">
                  <table className="w-full min-w-[64rem] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                        <th scope="col" className="px-5 py-3">
                          Date
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Vehicle
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Odometer
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Since previous
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Fuel
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Consumption
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Cost
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Station / notes
                        </th>
                        <th scope="col" className="px-5 py-3 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleFuelLogs.map((log) => {
                        const vehicle = vehiclesById.get(log.vehicleId)
                        const label = `${vehicle?.plate ?? 'vehicle'} on ${formatDate(log.date)}`
                        return (
                          <tr
                            key={log.id}
                            className="align-top transition-colors hover:bg-slate-50/70"
                          >
                            <td className="px-5 py-3.5 text-sm font-medium whitespace-nowrap text-slate-900">
                              {formatDate(log.date)}
                            </td>
                            <td className="px-3 py-3.5">
                              {vehicle ? (
                                <>
                                  <p className="text-sm font-semibold whitespace-nowrap text-slate-900">
                                    {vehicle.plate}
                                  </p>
                                  <p className="mt-0.5 text-xs text-slate-500">
                                    {vehicle.model || vehicle.type}
                                  </p>
                                </>
                              ) : (
                                <span className="text-sm text-slate-400 italic">
                                  Unassigned
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 text-sm whitespace-nowrap text-slate-700 tabular-nums">
                              {formatNumber(log.odometer, 0)} km
                            </td>
                            <td className="px-3 py-3.5 text-sm whitespace-nowrap text-slate-700 tabular-nums">
                              {log.distanceKm !== null ? (
                                `${formatNumber(log.distanceKm, 0)} km`
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 text-sm whitespace-nowrap text-slate-700 tabular-nums">
                              {formatNumber(log.liters, 1)} L
                            </td>
                            <td className="px-3 py-3.5">
                              {log.lPer100Km !== null ? (
                                <p className="text-sm font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                                  {formatNumber(log.lPer100Km, 2)} L/100 km
                                </p>
                              ) : (
                                <span className="text-sm text-slate-400">—</span>
                              )}
                              {log.highConsumption && (
                                <Badge tone="amber" className="mt-1.5">
                                  <TriangleAlert
                                    className="size-3"
                                    aria-hidden="true"
                                  />
                                  High consumption
                                </Badge>
                              )}
                            </td>
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <p className="text-sm font-semibold text-slate-900 tabular-nums">
                                ${log.totalCost.toFixed(2)}
                              </p>
                              {log.costPerKm !== null && (
                                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                                  ${log.costPerKm.toFixed(2)}/km
                                </p>
                              )}
                            </td>
                            <td className="max-w-[14rem] px-3 py-3.5">
                              <p
                                className="line-clamp-2 text-xs leading-relaxed text-slate-600"
                                title={log.stationNotes || undefined}
                              >
                                {log.stationNotes || (
                                  <span className="text-slate-400 italic">
                                    No notes
                                  </span>
                                )}
                              </p>
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center justify-end gap-0.5">
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Edit fuel log for ${label}`}
                                  title="Edit fuel log"
                                  onClick={() => setFuelForm({ log })}
                                >
                                  <Pencil
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Delete fuel log for ${label}`}
                                  title="Delete fuel log"
                                  className="text-slate-500 hover:bg-red-50 hover:text-red-600"
                                  onClick={() => setDeletingFuelLog(log)}
                                >
                                  <Trash2
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Mobile & tablet cards */}
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                {visibleFuelLogs.map((log) => {
                  const vehicle = vehiclesById.get(log.vehicleId)
                  const label = `${vehicle?.plate ?? 'vehicle'} on ${formatDate(log.date)}`
                  return (
                    <li
                      key={log.id}
                      className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            {vehicle?.plate ?? 'Unassigned vehicle'}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {formatDate(log.date)}
                            {vehicle ? ` · ${vehicle.model || vehicle.type}` : ''}
                          </p>
                        </div>
                        {log.highConsumption && (
                          <Badge tone="amber">High consumption</Badge>
                        )}
                      </div>

                      <dl className="mt-4 grid flex-1 grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-slate-50 p-3">
                          <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                            Odometer
                          </dt>
                          <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                            {formatNumber(log.odometer, 0)} km
                          </dd>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                          <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                            Since previous
                          </dt>
                          <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                            {log.distanceKm !== null
                              ? `${formatNumber(log.distanceKm, 0)} km`
                              : '—'}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                          <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                            Consumption
                          </dt>
                          <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                            {log.lPer100Km !== null
                              ? `${formatNumber(log.lPer100Km, 2)} L/100 km`
                              : '—'}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                          <dt className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                            Cost
                          </dt>
                          <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                            ${log.totalCost.toFixed(2)}
                            {log.costPerKm !== null && (
                              <span className="block text-[11px] font-normal text-slate-500">
                                ${log.costPerKm.toFixed(2)}/km ·{' '}
                                {formatNumber(log.liters, 1)} L
                              </span>
                            )}
                          </dd>
                        </div>
                      </dl>

                      {log.stationNotes && (
                        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                          {log.stationNotes}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-end gap-1 border-t border-slate-100 pt-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setFuelForm({ log })}
                          aria-label={`Edit fuel log for ${label}`}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          onClick={() => setDeletingFuelLog(log)}
                          aria-label={`Delete fuel log for ${label}`}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      )}

      {/* ----------------------------------------------------- Maintenance tab */}
      {tab === 'maintenance' && (
        <div role="tabpanel" aria-label="Maintenance">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
            <p className="text-xs text-slate-500">
              Showing{' '}
              <span className="font-semibold text-slate-700 tabular-nums">
                {maintenanceRows.length}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-slate-700 tabular-nums">
                {data.maintenanceItems.length}
              </span>{' '}
              maintenance{' '}
              {data.maintenanceItems.length === 1 ? 'item' : 'items'}
            </p>
            {maintenanceAlertCount > 0 ? (
              <p className="text-xs font-medium text-amber-700">
                {pluralize(maintenanceAlertCount, 'item')} overdue or due soon
              </p>
            ) : (
              <p className="text-xs text-slate-400">
                No maintenance overdue or due soon
              </p>
            )}
          </div>

          {maintenanceRows.length === 0 ? (
            <Card>
              {data.maintenanceItems.length === 0 ? (
                <EmptyState
                  icon={<Wrench className="size-5" aria-hidden="true" />}
                  title="No maintenance items yet"
                  description="Add service reminders with a due date or odometer threshold so overdue work is flagged automatically."
                  action={
                    <Button onClick={() => setMaintenanceForm({ item: null })}>
                      <Plus className="size-4" aria-hidden="true" />
                      Add maintenance
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<Search className="size-5" aria-hidden="true" />}
                  title="No maintenance items match your search"
                  description="Try a vehicle plate, service type or status."
                  action={
                    <Button variant="secondary" onClick={() => setQuery('')}>
                      Clear search
                    </Button>
                  }
                />
              )}
            </Card>
          ) : (
            <>
              {/* Desktop table */}
              <Card className="hidden overflow-hidden lg:block">
                <div className="scroll-slim overflow-x-auto">
                  <table className="w-full min-w-[56rem] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                        <th scope="col" className="px-5 py-3">
                          Vehicle
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Service
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Due
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Status
                        </th>
                        <th scope="col" className="px-3 py-3">
                          Notes
                        </th>
                        <th scope="col" className="px-5 py-3 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {maintenanceRows.map(({ item, vehicle, info }) => {
                        const label = `${item.serviceType} for ${vehicle?.plate ?? 'vehicle'}`
                        return (
                          <tr
                            key={item.id}
                            className="align-top transition-colors hover:bg-slate-50/70"
                          >
                            <td className="px-5 py-3.5">
                              {vehicle ? (
                                <>
                                  <p className="text-sm font-semibold whitespace-nowrap text-slate-900">
                                    {vehicle.plate}
                                  </p>
                                  <p className="mt-0.5 text-xs text-slate-500">
                                    {vehicle.model || vehicle.type}
                                  </p>
                                </>
                              ) : (
                                <span className="text-sm text-slate-400 italic">
                                  Unassigned
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 text-sm font-medium whitespace-nowrap text-slate-900">
                              {item.serviceType}
                            </td>
                            <td className="px-3 py-3.5">
                              <p className="text-sm font-medium whitespace-nowrap text-slate-900">
                                {item.dueDate
                                  ? formatDate(item.dueDate)
                                  : 'No due date'}
                              </p>
                              <p className="mt-0.5 text-xs whitespace-nowrap text-slate-500">
                                {item.dueOdometer !== undefined
                                  ? `At ${formatNumber(item.dueOdometer, 0)} km`
                                  : 'No odometer limit'}
                              </p>
                            </td>
                            <td className="px-3 py-3.5">
                              <Badge tone={info.tone}>{info.label}</Badge>
                              <p className="mt-1 max-w-[13rem] text-xs leading-snug text-slate-500">
                                {info.reason}
                              </p>
                            </td>
                            <td className="max-w-[15rem] px-3 py-3.5">
                              <p
                                className="line-clamp-2 text-xs leading-relaxed text-slate-600"
                                title={item.notes || undefined}
                              >
                                {item.notes || (
                                  <span className="text-slate-400 italic">
                                    No notes
                                  </span>
                                )}
                              </p>
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center justify-end gap-0.5">
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Edit maintenance ${label}`}
                                  title="Edit maintenance item"
                                  onClick={() =>
                                    setMaintenanceForm({ item })
                                  }
                                >
                                  <Pencil
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Delete maintenance ${label}`}
                                  title="Delete maintenance item"
                                  className="text-slate-500 hover:bg-red-50 hover:text-red-600"
                                  onClick={() => setDeletingMaintenance(item)}
                                >
                                  <Trash2
                                    className="size-4"
                                    aria-hidden="true"
                                  />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Mobile & tablet cards */}
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                {maintenanceRows.map(({ item, vehicle, info }) => {
                  const label = `${item.serviceType} for ${vehicle?.plate ?? 'vehicle'}`
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            {item.serviceType}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {vehicle
                              ? `${vehicle.plate} · ${vehicle.model || vehicle.type}`
                              : 'Unassigned vehicle'}
                          </p>
                        </div>
                        <Badge tone={info.tone}>{info.label}</Badge>
                      </div>

                      <div className="mt-4 flex-1 rounded-xl bg-slate-50 p-3">
                        <p className="text-xs font-medium text-slate-800">
                          {item.dueDate
                            ? `Due ${formatDate(item.dueDate)}`
                            : 'No due date'}
                          {item.dueOdometer !== undefined
                            ? ` · at ${formatNumber(item.dueOdometer, 0)} km`
                            : ''}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          {info.reason}
                        </p>
                      </div>

                      {item.notes && (
                        <p className="mt-3 text-xs leading-relaxed text-slate-600">
                          {item.notes}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-end gap-1 border-t border-slate-100 pt-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setMaintenanceForm({ item })}
                          aria-label={`Edit maintenance ${label}`}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          onClick={() => setDeletingMaintenance(item)}
                          aria-label={`Delete maintenance ${label}`}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      )}

      {/* ---------------------------------------------------------- Expenses tab */}
      {tab === 'expenses' && <ExpensesManager query={query} />}

      {/* ------------------------------------------------------------- Sites tab */}
      {tab === 'sites' && <SitesManager query={query} />}

      {/* -------------------------------------------------------------- Modals */}
      {vehicleForm && (
        <VehicleFormModal
          vehicle={vehicleForm.vehicle}
          vehicles={data.vehicles}
          onClose={() => setVehicleForm(null)}
        />
      )}

      {driverForm && (
        <DriverFormModal
          driver={driverForm.driver}
          onClose={() => setDriverForm(null)}
        />
      )}

      {fuelForm && (
        <FuelLogFormModal
          log={fuelForm.log}
          vehicles={data.vehicles}
          fuelLogs={data.fuelLogs}
          onClose={() => setFuelForm(null)}
        />
      )}

      {maintenanceForm && (
        <MaintenanceFormModal
          item={maintenanceForm.item}
          vehicles={data.vehicles}
          onClose={() => setMaintenanceForm(null)}
        />
      )}

      {importTarget === 'vehicles' && (
        <CsvImportModal<VehicleCsvRow>
          title="Import vehicles from CSV"
          description="Preview the rows first — only valid vehicles are added when you confirm. Existing plates are skipped as duplicates."
          entityLabel="vehicle"
          templateFileName={VEHICLE_TEMPLATE_FILENAME}
          templateHeaders={VEHICLE_IMPORT_HEADERS}
          parse={(text) => parseVehicleCsv(text, data)}
          onConfirm={handleImportVehicles}
          onClose={() => setImportTarget(null)}
        />
      )}

      {importTarget === 'drivers' && (
        <CsvImportModal<DriverCsvRow>
          title="Import drivers from CSV"
          description="Preview the rows first — only valid drivers are added when you confirm."
          entityLabel="driver"
          templateFileName={DRIVER_TEMPLATE_FILENAME}
          templateHeaders={DRIVER_IMPORT_HEADERS}
          parse={(text) => parseDriverCsv(text)}
          onConfirm={handleImportDrivers}
          onClose={() => setImportTarget(null)}
        />
      )}

      <ConfirmDialog
        open={deletingVehicle !== null}
        title={`Remove ${deletingVehicle?.plate ?? 'vehicle'}?`}
        message={
          deletingVehicle
            ? `${deletingVehicle.model || deletingVehicle.type} will be removed from the fleet. ${
                vehicleDeleteTrips.length > 0
                  ? `${pluralize(vehicleDeleteTrips.length, 'trip')} assigned to it will become unassigned (they are kept on the board). `
                  : ''
              }This cannot be undone.`
            : ''
        }
        confirmLabel="Remove vehicle"
        onConfirm={confirmDeleteVehicle}
        onCancel={() => setDeletingVehicle(null)}
      />

      <ConfirmDialog
        open={deletingDriver !== null}
        title={`Remove ${deletingDriver?.name ?? 'driver'}?`}
        message={
          deletingDriver
            ? `${deletingDriver.name} will be removed from the roster. ${
                driverDeleteTrips.length > 0
                  ? `${pluralize(driverDeleteTrips.length, 'trip')} assigned to them will become unassigned (they are kept on the board). `
                  : ''
              }This cannot be undone.`
            : ''
        }
        confirmLabel="Remove driver"
        onConfirm={confirmDeleteDriver}
        onCancel={() => setDeletingDriver(null)}
      />

      <ConfirmDialog
        open={deletingFuelLog !== null}
        title={`Delete fuel log for ${deletingFuelLog ? (vehiclesById.get(deletingFuelLog.vehicleId)?.plate ?? 'vehicle') : ''}?`}
        message={
          deletingFuelLog
            ? `The refuel on ${formatDate(deletingFuelLog.date)} (${formatNumber(deletingFuelLog.odometer, 0)} km · ${formatNumber(deletingFuelLog.liters, 1)} L) will be removed. Consumption averages for that vehicle are recalculated.`
            : ''
        }
        confirmLabel="Delete fuel log"
        onConfirm={confirmDeleteFuelLog}
        onCancel={() => setDeletingFuelLog(null)}
      />

      <ConfirmDialog
        open={deletingMaintenance !== null}
        title={`Delete ${deletingMaintenance?.serviceType ?? 'maintenance'}?`}
        message={
          deletingMaintenance
            ? `${deletingMaintenance.serviceType} for ${
                vehiclesById.get(deletingMaintenance.vehicleId)?.plate ??
                'this vehicle'
              } will be removed from the maintenance schedule. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete maintenance"
        onConfirm={confirmDeleteMaintenance}
        onCancel={() => setDeletingMaintenance(null)}
      />
    </>
  )
}

/* --------------------------------------------------------------- Helpers */

function todaysTripsFor(
  trips: readonly Trip[],
  field: 'driverId' | 'vehicleId',
  id: string,
): Trip[] {
  const today = todayISO()
  return trips.filter((trip) => trip.date === today && trip[field] === id)
}

function ResultsMeta({
  shown,
  total,
  noun,
  alertCount,
  alertNoun,
}: {
  shown: number
  total: number
  noun: string
  alertCount: number
  alertNoun: string
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
      <p className="text-xs text-slate-500">
        Showing{' '}
        <span className="font-semibold text-slate-700 tabular-nums">{shown}</span>{' '}
        of <span className="font-semibold text-slate-700 tabular-nums">{total}</span>{' '}
        {total === 1 ? noun : `${noun}s`}
      </p>
      {alertCount > 0 ? (
        <p className="text-xs font-medium text-amber-700">
          {pluralize(alertCount, alertNoun)} expired or expiring within 30 days
        </p>
      ) : (
        <p className="text-xs text-slate-400">
          All documents valid for at least 30 days
        </p>
      )}
    </div>
  )
}

function TabButton({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
  count: number
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cx(
        'inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors',
        active
          ? 'bg-brand-600 text-white shadow-xs'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
      )}
    >
      {icon}
      {label}
      <span
        className={cx(
          'inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums',
          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600',
        )}
      >
        {count}
      </span>
    </button>
  )
}

function ExpiryCell({ date }: { date: string }) {
  const info: ExpiryInfo = expiryInfo(date)
  return (
    <div>
      <p className="text-sm font-medium whitespace-nowrap text-slate-900">
        {formatDate(date)}
      </p>
      <Badge tone={info.tone} className="mt-1">
        {info.label}
      </Badge>
    </div>
  )
}

/* ----------------------------------------------------------- Vehicle form */

type VehicleFormErrors = Partial<
  Record<'plate' | 'insuranceExpiry' | 'inspectionExpiry' | 'general', string>
>

function VehicleFormModal({
  vehicle,
  vehicles,
  onClose,
}: {
  vehicle: Vehicle | null
  vehicles: readonly Vehicle[]
  onClose: () => void
}) {
  const isEdit = vehicle !== null
  const [form, setForm] = useState<VehicleInput>(() => ({
    plate: vehicle?.plate ?? '',
    model: vehicle?.model ?? '',
    type: vehicle?.type ?? 'City Bus',
    status: vehicle?.status ?? 'Available',
    insuranceExpiry: vehicle?.insuranceExpiry ?? shiftedISO(365),
    inspectionExpiry: vehicle?.inspectionExpiry ?? shiftedISO(365),
  }))
  const [errors, setErrors] = useState<VehicleFormErrors>({})

  // Snapshot the initial record when the modal opens / record changes.
  // Not derived from `form`, so edits never reset the dirty baseline.
  const initialForm = useMemo(
    () => ({
      plate: vehicle?.plate ?? '',
      model: vehicle?.model ?? '',
      type: vehicle?.type ?? 'City Bus',
      status: vehicle?.status ?? 'Available',
      insuranceExpiry: vehicle?.insuranceExpiry ?? shiftedISO(365),
      inspectionExpiry: vehicle?.inspectionExpiry ?? shiftedISO(365),
    }),
    [vehicle],
  )

  const { isDirty, confirmDiscard, reset } = useUnsavedChanges(
    initialForm,
    form,
  )

  const setField = <K extends keyof VehicleInput>(
    key: K,
    value: VehicleInput[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => {
      if (key in previous) {
        const next = { ...previous }
        delete next[key as keyof VehicleFormErrors]
        return next
      }
      return previous
    })
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: VehicleFormErrors = {}
    const plate = form.plate.trim().toUpperCase()

    if (!plate) {
      nextErrors.plate = 'Plate number is required.'
    } else if (
      vehicles.some(
        (other) =>
          other.id !== vehicle?.id &&
          other.plate.trim().toUpperCase() === plate,
      )
    ) {
      nextErrors.plate = 'A vehicle with this plate already exists.'
    }

    if (!form.insuranceExpiry) {
      nextErrors.insuranceExpiry = 'Insurance expiry date is required.'
    } else if (!parseISODate(form.insuranceExpiry)) {
      nextErrors.insuranceExpiry = 'Enter a valid date.'
    }

    if (!form.inspectionExpiry) {
      nextErrors.inspectionExpiry = 'Inspection expiry date is required.'
    } else if (!parseISODate(form.inspectionExpiry)) {
      nextErrors.inspectionExpiry = 'Enter a valid date.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors({
        ...nextErrors,
        general: 'Please fix the highlighted fields and try again.',
      })
      return
    }

    const payload: VehicleInput = {
      ...form,
      plate,
      model: form.model.trim(),
    }

    if (vehicle) updateVehicle(vehicle.id, payload)
    else addVehicle(payload)
    onClose()
  }

  const handleClose = () => {
    if (isDirty) {
      confirmDiscard(
        () => {
          reset()
          onClose()
        },
        () => {},
      )
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={handleClose}
      title={isEdit ? `Edit ${vehicle.plate}` : 'Add vehicle'}
      description={
        isEdit
          ? 'Update this vehicle’s details, status and document expiry dates.'
          : 'Register a vehicle so it can be assigned to trips and tracked for compliance.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="vehicle-form">
            {isEdit ? (
              <>
                <Check className="size-4" aria-hidden="true" />
                Save changes
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden="true" />
                Add vehicle
              </>
            )}
          </Button>
        </>
      }
    >
      <form id="vehicle-form" noValidate onSubmit={handleSubmit}>
        {errors.general && <FormAlert message={errors.general} />}

        <div className="grid gap-4 sm:grid-cols-6">
          <Field
            label="Plate number"
            htmlFor="vehicle-plate"
            required
            error={errors.plate}
            className="sm:col-span-2"
          >
            <Input
              id="vehicle-plate"
              value={form.plate}
              onChange={(event) => setField('plate', event.target.value)}
              placeholder="e.g. TX-5412"
              autoComplete="off"
              className="uppercase"
              aria-invalid={errors.plate ? true : undefined}
            />
          </Field>

          <Field
            label="Vehicle type"
            htmlFor="vehicle-type"
            required
            className="sm:col-span-2"
          >
            <Select
              id="vehicle-type"
              value={form.type}
              onChange={(event) =>
                setField('type', event.target.value as VehicleInput['type'])
              }
            >
              {VEHICLE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Status"
            htmlFor="vehicle-status"
            required
            className="sm:col-span-2"
          >
            <Select
              id="vehicle-status"
              value={form.status}
              onChange={(event) =>
                setField(
                  'status',
                  event.target.value as VehicleInput['status'],
                )
              }
            >
              {VEHICLE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Make & model"
            htmlFor="vehicle-model"
            hint="Optional"
            className="sm:col-span-6"
          >
            <Input
              id="vehicle-model"
              value={form.model}
              onChange={(event) => setField('model', event.target.value)}
              placeholder="e.g. Volvo 7900 Electric"
              autoComplete="off"
            />
          </Field>

          <Field
            label="Insurance expiry"
            htmlFor="vehicle-insurance"
            required
            error={errors.insuranceExpiry}
            className="sm:col-span-3"
          >
            <Input
              id="vehicle-insurance"
              type="date"
              value={form.insuranceExpiry}
              onChange={(event) =>
                setField('insuranceExpiry', event.target.value)
              }
              aria-invalid={errors.insuranceExpiry ? true : undefined}
            />
          </Field>

          <Field
            label="Inspection expiry"
            htmlFor="vehicle-inspection"
            required
            error={errors.inspectionExpiry}
            className="sm:col-span-3"
          >
            <Input
              id="vehicle-inspection"
              type="date"
              value={form.inspectionExpiry}
              onChange={(event) =>
                setField('inspectionExpiry', event.target.value)
              }
              aria-invalid={errors.inspectionExpiry ? true : undefined}
            />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------ Driver form */

type DriverFormErrors = Partial<
  Record<'name' | 'phone' | 'licenseExpiry' | 'general', string>
>

const PHONE_PATTERN = /^\+?[\d\s().-]{6,20}$/

function DriverFormModal({
  driver,
  onClose,
}: {
  driver: Driver | null
  onClose: () => void
}) {
  const isEdit = driver !== null
  const [form, setForm] = useState<DriverInput>(() => ({
    name: driver?.name ?? '',
    phone: driver?.phone ?? '',
    licenseExpiry: driver?.licenseExpiry ?? shiftedISO(365),
    status: driver?.status ?? 'Available',
  }))
  const [errors, setErrors] = useState<DriverFormErrors>({})

  const setField = <K extends keyof DriverInput>(
    key: K,
    value: DriverInput[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => {
      if (key in previous) {
        const next = { ...previous }
        delete next[key as keyof DriverFormErrors]
        return next
      }
      return previous
    })
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: DriverFormErrors = {}
    const name = form.name.trim()
    const phone = form.phone.trim()

    if (!name) nextErrors.name = 'Driver name is required.'
    if (!phone) nextErrors.phone = 'Phone number is required.'
    else if (!PHONE_PATTERN.test(phone)) {
      nextErrors.phone = 'Enter a valid phone number (6–20 digits, e.g. +1 555 014 2287).'
    }

    if (!form.licenseExpiry) {
      nextErrors.licenseExpiry = 'Licence expiry date is required.'
    } else if (!parseISODate(form.licenseExpiry)) {
      nextErrors.licenseExpiry = 'Enter a valid date.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors({
        ...nextErrors,
        general: 'Please fix the highlighted fields and try again.',
      })
      return
    }

    const payload: DriverInput = { ...form, name, phone }

    if (driver) updateDriver(driver.id, payload)
    else addDriver(payload)
    onClose()
  }

  // Snapshot the initial record when the modal opens / record changes.
  // Not derived from `form`, so edits never reset the dirty baseline.
  const initialForm = useMemo(
    () => ({
      name: driver?.name ?? '',
      phone: driver?.phone ?? '',
      licenseExpiry: driver?.licenseExpiry ?? shiftedISO(365),
      status: driver?.status ?? 'Available',
    }),
    [driver],
  )
  const { isDirty, confirmDiscard, reset } = useUnsavedChanges(
    initialForm,
    form,
  )

  const handleClose = () => {
    if (isDirty) {
      confirmDiscard(
        () => {
          reset()
          onClose()
        },
        () => {},
      )
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={handleClose}
      title={isEdit ? `Edit ${driver.name}` : 'Add driver'}
      description={
        isEdit
          ? 'Update this driver’s contact details, status and licence expiry.'
          : 'Add a driver to the roster so they can be assigned to trips.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" form="driver-form">
            {isEdit ? (
              <>
                <Check className="size-4" aria-hidden="true" />
                Save changes
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden="true" />
                Add driver
              </>
            )}
          </Button>
        </>
      }
    >
      <form id="driver-form" noValidate onSubmit={handleSubmit}>
        {errors.general && <FormAlert message={errors.general} />}

        <div className="grid gap-4 sm:grid-cols-6">
          <Field
            label="Full name"
            htmlFor="driver-name"
            required
            error={errors.name}
            className="sm:col-span-3"
          >
            <Input
              id="driver-name"
              value={form.name}
              onChange={(event) => setField('name', event.target.value)}
              placeholder="e.g. Amara Okafor"
              autoComplete="off"
              aria-invalid={errors.name ? true : undefined}
            />
          </Field>

          <Field
            label="Phone"
            htmlFor="driver-phone"
            required
            error={errors.phone}
            className="sm:col-span-3"
          >
            <Input
              id="driver-phone"
              type="tel"
              value={form.phone}
              onChange={(event) => setField('phone', event.target.value)}
              placeholder="e.g. +1 (555) 014-2287"
              autoComplete="off"
              aria-invalid={errors.phone ? true : undefined}
            />
          </Field>

          <Field
            label="Licence expiry"
            htmlFor="driver-licence"
            required
            error={errors.licenseExpiry}
            className="sm:col-span-3"
          >
            <Input
              id="driver-licence"
              type="date"
              value={form.licenseExpiry}
              onChange={(event) =>
                setField('licenseExpiry', event.target.value)
              }
              aria-invalid={errors.licenseExpiry ? true : undefined}
            />
          </Field>

          <Field
            label="Status"
            htmlFor="driver-status"
            required
            className="sm:col-span-3"
          >
            <Select
              id="driver-status"
              value={form.status}
              onChange={(event) =>
                setField('status', event.target.value as DriverInput['status'])
              }
            >
              {DRIVER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </form>
    </Modal>
  )
}
