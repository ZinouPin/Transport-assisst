export const TRIP_STATUSES = [
  'Scheduled',
  'In Transit',
  'Delayed',
  'Completed',
  'Cancelled',
] as const
export type TripStatus = (typeof TRIP_STATUSES)[number]

export const VEHICLE_TYPES = [
  'City Bus',
  'Coach',
  'Minibus',
  'Shuttle Van',
  'Service Truck',
] as const
export type VehicleType = (typeof VEHICLE_TYPES)[number]

export const VEHICLE_STATUSES = [
  'Available',
  'On Trip',
  'Maintenance',
  'Out of Service',
] as const
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number]

export const DRIVER_STATUSES = [
  'Available',
  'On Trip',
  'Off Duty',
  'On Leave',
] as const
export type DriverStatus = (typeof DRIVER_STATUSES)[number]

export const INCIDENT_CATEGORIES = [
  'Delay',
  'Breakdown',
  'Accident',
  'Route Change',
  'Passenger Issue',
  'Other',
] as const
export type IncidentCategory = (typeof INCIDENT_CATEGORIES)[number]

export const INCIDENT_SEVERITIES = [
  'Low',
  'Medium',
  'High',
  'Critical',
] as const
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number]

export const INCIDENT_STATUSES = ['Open', 'Investigating', 'Resolved'] as const
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number]

export const SHIFTS = ['Morning', 'Afternoon', 'Night'] as const
export type Shift = (typeof SHIFTS)[number]

export const TRIP_DOCUMENTS = [
  'Waybill',
  'Gate pass',
  'Signed POD',
  'Invoice',
] as const
export type TripDocument = (typeof TRIP_DOCUMENTS)[number]
export type TripDocuments = Record<TripDocument, boolean>

export const MAINTENANCE_SERVICE_TYPES = [
  'Oil change',
  'Tires',
  'Brakes',
  'Inspection',
  'Other',
] as const
export type MaintenanceServiceType = (typeof MAINTENANCE_SERVICE_TYPES)[number]

export const MAINTENANCE_STATUSES = ['Upcoming', 'Overdue', 'Done'] as const
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number]

export const EXPENSE_CATEGORIES = [
  'Toll',
  'Parking',
  'Repair',
  'Loading',
  'Fine',
  'Wash',
  'Other',
] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export interface Expense {
  id: string
  /** Local date, YYYY-MM-DD. */
  date: string
  category: ExpenseCategory
  /** Optional linked vehicle; empty string means none. */
  vehicleId: string
  /** Optional linked trip; empty string means none. */
  tripId: string
  amount: number
  /** Receipt / reference number. */
  reference: string
  notes: string
}

export interface Site {
  id: string
  /** Site or customer name. */
  name: string
  /** Street address / city. */
  address: string
  contactName: string
  contactPhone: string
  /** Gate or delivery instructions. */
  instructions: string
  notes: string
}

export interface Trip {
  id: string
  /** Human-friendly Trip ID shown on the Dispatch Board, e.g. TRP-1041. */
  code: string
  /** Local calendar date, YYYY-MM-DD. */
  date: string
  /** Local departure time, HH:MM (24h). */
  time: string
  /** Optional expected end time, HH:MM (24h). Defaults to 2 hours for overlaps. */
  endTime?: string
  from: string
  to: string
  /** Empty string means "Unassigned". */
  driverId: string
  /** Empty string means "Unassigned". */
  vehicleId: string
  status: TripStatus
  notes: string
  /** Optional linked site/customer from the directory. Empty string means none. */
  siteId?: string
  /** Paperwork / POD checklist. Missing values default to false. */
  documents: TripDocuments
}

export interface Vehicle {
  id: string
  plate: string
  type: VehicleType
  status: VehicleStatus
  model: string
  /** YYYY-MM-DD */
  insuranceExpiry: string
  /** YYYY-MM-DD */
  inspectionExpiry: string
}

export interface Driver {
  id: string
  name: string
  phone: string
  /** YYYY-MM-DD */
  licenseExpiry: string
  status: DriverStatus
}

export interface Incident {
  id: string
  title: string
  category: IncidentCategory
  severity: IncidentSeverity
  status: IncidentStatus
  /** Optional links to a trip and/or vehicle. Empty string means none. */
  tripId: string
  vehicleId: string
  description: string
  /** Local date-time, YYYY-MM-DDTHH:mm. */
  reportedAt: string
  /** Local date-time set when the incident is marked Resolved. */
  resolvedAt?: string
}

export interface HandoverNote {
  id: string
  /** YYYY-MM-DD */
  date: string
  shift: Shift
  author: string
  notes: string
  /** Local date-time the note was recorded. */
  createdAt: string
}

export interface RouteTemplate {
  id: string
  name: string
  from: string
  to: string
  /** Default departure time, HH:MM. */
  startTime: string
  /** Default arrival time, HH:MM. Empty string means not set. */
  endTime: string
  vehicleType: VehicleType
  notes: string
}

export interface FuelLog {
  id: string
  /** YYYY-MM-DD */
  date: string
  vehicleId: string
  /** Odometer reading in kilometres. */
  odometer: number
  liters: number
  totalCost: number
  stationNotes: string
}

export interface MaintenanceItem {
  id: string
  vehicleId: string
  serviceType: MaintenanceServiceType
  /** Optional due date, YYYY-MM-DD. Empty string means not set. */
  dueDate: string
  /** Optional due odometer in km. Undefined means not set. */
  dueOdometer?: number
  status: MaintenanceStatus
  notes: string
}

export interface RoutineTask {
  id: string
  label: string
}

/** Checked routine task ids keyed by local date (YYYY-MM-DD). */
export type RoutineChecksByDate = Record<string, string[]>

export interface AppData {
  version: number
  trips: Trip[]
  vehicles: Vehicle[]
  drivers: Driver[]
  incidents: Incident[]
  handovers: HandoverNote[]
  routeTemplates: RouteTemplate[]
  fuelLogs: FuelLog[]
  maintenanceItems: MaintenanceItem[]
  routineTasks: RoutineTask[]
  routineChecksByDate: RoutineChecksByDate
  expenses: Expense[]
  sites: Site[]
  /** Last save timestamp (ISO string) or empty if never saved. */
  lastSaveTimestamp: string
  /** Save status: 'saved' | 'saving' | 'error'. */
  saveStatus: 'saved' | 'saving' | 'error'
  /** In-progress Shift Handover note draft text. */
  handoverDraft: string
}

export type Page =
  | 'dashboard'
  | 'dispatch'
  | 'fleet'
  | 'incidents'
  | 'reports'
  | 'assistant'

export type Tone =
  | 'slate'
  | 'blue'
  | 'green'
  | 'amber'
  | 'red'
  | 'violet'
  | 'teal'
  | 'critical'
