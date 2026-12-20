import { shiftedDateTime, shiftedISO } from '../lib/date'
import { emptyTripDocuments } from '../lib/tripDocs'
import type {
  AppData,
  Driver,
  FuelLog,
  HandoverNote,
  Incident,
  MaintenanceItem,
  RouteTemplate,
  RoutineTask,
  Trip,
  TripDocuments,
  Vehicle,
} from '../types'

export const DATA_VERSION = 1

/** Default daily routine checklist used on fresh installs and legacy data. */
export const DEFAULT_ROUTINE_TASKS: readonly RoutineTask[] = [
  { id: 'task-1', label: 'Morning vehicle check' },
  { id: 'task-2', label: 'Confirm driver attendance' },
  { id: 'task-3', label: 'Check overdue trips' },
  { id: 'task-4', label: 'Follow up open incidents' },
  { id: 'task-5', label: 'Export JSON backup' },
  { id: 'task-6', label: 'Send shift handover summary' },
]

/**
 * Demo data for "Northline Transit", a fictional regional bus & shuttle operator.
 * Dates are generated relative to "today" so the dashboard, expiry alerts and
 * incident feed always look current. Use "Reset demo data" in the sidebar to
 * re-anchor everything to the current date.
 */
export function createSeedData(): AppData {
  const d = shiftedISO
  const dt = shiftedDateTime

  const vehicles: Vehicle[] = [
    {
      id: 'veh-101',
      plate: 'TX-4821',
      type: 'City Bus',
      model: 'Mercedes-Benz Citaro',
      status: 'Available',
      insuranceExpiry: d(120),
      inspectionExpiry: d(18),
    },
    {
      id: 'veh-102',
      plate: 'TX-4837',
      type: 'City Bus',
      model: 'Volvo 7900 Electric',
      status: 'On Trip',
      insuranceExpiry: d(45),
      inspectionExpiry: d(210),
    },
    {
      id: 'veh-103',
      plate: 'TX-4902',
      type: 'City Bus',
      model: "MAN Lion's City",
      status: 'Maintenance',
      insuranceExpiry: d(-6),
      inspectionExpiry: d(90),
    },
    {
      id: 'veh-201',
      plate: 'TX-5108',
      type: 'Coach',
      model: 'Setra S 515 HD',
      status: 'Available',
      insuranceExpiry: d(28),
      inspectionExpiry: d(160),
    },
    {
      id: 'veh-202',
      plate: 'TX-5144',
      type: 'Coach',
      model: 'Irizar i6',
      status: 'On Trip',
      insuranceExpiry: d(300),
      inspectionExpiry: d(12),
    },
    {
      id: 'veh-301',
      plate: 'TX-5203',
      type: 'Minibus',
      model: 'Toyota Coaster',
      status: 'Out of Service',
      insuranceExpiry: d(60),
      inspectionExpiry: d(-3),
    },
    {
      id: 'veh-401',
      plate: 'TX-5360',
      type: 'Shuttle Van',
      model: 'Ford Transit',
      status: 'Available',
      insuranceExpiry: d(200),
      inspectionExpiry: d(75),
    },
    {
      id: 'veh-402',
      plate: 'TX-5391',
      type: 'Shuttle Van',
      model: 'Mercedes-Benz Sprinter',
      status: 'On Trip',
      insuranceExpiry: d(9),
      inspectionExpiry: d(330),
    },
  ]

  const drivers: Driver[] = [
    {
      id: 'drv-01',
      name: 'Amara Okafor',
      phone: '+1 (555) 014-2287',
      licenseExpiry: d(420),
      status: 'Available',
    },
    {
      id: 'drv-02',
      name: 'Daniel Reyes',
      phone: '+1 (555) 014-3310',
      licenseExpiry: d(5),
      status: 'On Trip',
    },
    {
      id: 'drv-03',
      name: 'Priya Nair',
      phone: '+1 (555) 014-4429',
      licenseExpiry: d(27),
      status: 'Available',
    },
    {
      id: 'drv-04',
      name: 'Marcus Bennett',
      phone: '+1 (555) 014-5538',
      licenseExpiry: d(-2),
      status: 'Off Duty',
    },
    {
      id: 'drv-05',
      name: 'Sofia Kowalski',
      phone: '+1 (555) 014-6641',
      licenseExpiry: d(190),
      status: 'Off Duty',
    },
    {
      id: 'drv-06',
      name: 'Jamal Carter',
      phone: '+1 (555) 014-7752',
      licenseExpiry: d(150),
      status: 'On Trip',
    },
    {
      id: 'drv-07',
      name: 'Mei Lin Zhao',
      phone: '+1 (555) 014-8863',
      licenseExpiry: d(75),
      status: 'On Leave',
    },
    {
      id: 'drv-08',
      name: 'Lucas Ferreira',
      phone: '+1 (555) 014-9974',
      licenseExpiry: d(310),
      status: 'Available',
    },
  ]

  const tripSeeds: Array<Omit<Trip, 'documents'>> = [
    // --- Yesterday ---
    {
      id: 'trp-1040',
      code: 'TRP-1040',
      date: d(-1),
      time: '17:30',
      endTime: '18:30',
      from: 'University Campus',
      to: 'Westfield Mall',
      driverId: 'drv-06',
      vehicleId: 'veh-102',
      status: 'Completed',
      notes: 'Evening return loop. Arrived 6 minutes late due to rush hour.',
    },
    // --- Today ---
    {
      id: 'trp-1041',
      code: 'TRP-1041',
      date: d(0),
      time: '06:30',
      endTime: '07:30',
      from: 'Central Station',
      to: 'Airport Terminal 2',
      driverId: 'drv-01',
      vehicleId: 'veh-102',
      status: 'Completed',
      notes: 'On time. Light traffic on the airport expressway.',
    },
    {
      id: 'trp-1042',
      code: 'TRP-1042',
      date: d(0),
      time: '07:15',
      endTime: '08:15',
      from: 'Riverside Plaza',
      to: 'Northgate Business Park',
      driverId: 'drv-02',
      vehicleId: 'veh-402',
      status: 'Completed',
      notes: 'Commuter express — 38 passengers, two stops skipped on request.',
    },
    {
      id: 'trp-1043',
      code: 'TRP-1043',
      date: d(0),
      time: '08:00',
      endTime: '09:30',
      from: 'Central Station',
      to: 'Harbor Point',
      driverId: 'drv-06',
      vehicleId: 'veh-202',
      status: 'In Transit',
      notes: 'Coastal express service. 42 seats reserved by tour group.',
    },
    {
      id: 'trp-1044',
      code: 'TRP-1044',
      date: d(0),
      time: '08:45',
      endTime: '09:45',
      from: 'Westfield Mall',
      to: 'University Campus',
      driverId: 'drv-01',
      vehicleId: 'veh-101',
      status: 'In Transit',
      notes: 'University shuttle loop — runs every 30 min until 18:00.',
    },
    {
      id: 'trp-1045',
      code: 'TRP-1045',
      date: d(0),
      time: '09:15',
      endTime: '10:30',
      from: 'Airport Terminal 2',
      to: 'Downtown Convention Center',
      driverId: 'drv-02',
      vehicleId: 'veh-402',
      status: 'Delayed',
      notes:
        'Delayed ~25 min by roadworks on Airport Link Road. Customer service notified.',
    },
    {
      id: 'trp-1046',
      code: 'TRP-1046',
      date: d(0),
      time: '11:30',
      endTime: '12:30',
      from: 'Northgate Business Park',
      to: 'Riverside Plaza',
      driverId: 'drv-03',
      vehicleId: 'veh-102',
      status: 'Scheduled',
      notes: 'Return commuter express. Pre-trip check done at 11:00.',
    },
    {
      id: 'trp-1047',
      code: 'TRP-1047',
      date: d(0),
      time: '13:00',
      endTime: '14:15',
      from: 'Central Station',
      to: 'Hillcrest Hospital',
      driverId: 'drv-08',
      vehicleId: 'veh-401',
      status: 'Scheduled',
      notes: 'Staff shuttle — clinic partnership. Wheelchair access requested.',
    },
    {
      id: 'trp-1048',
      code: 'TRP-1048',
      date: d(0),
      time: '14:15',
      endTime: '15:30',
      from: 'Harbor Point',
      to: 'Central Station',
      driverId: 'drv-01',
      vehicleId: 'veh-201',
      status: 'Scheduled',
      notes: 'Return coastal express. 42 seats reserved by tour group.',
    },
    // --- Tomorrow ---
    {
      id: 'trp-1049',
      code: 'TRP-1049',
      date: d(1),
      time: '06:30',
      endTime: '07:30',
      from: 'Central Station',
      to: 'Airport Terminal 2',
      driverId: 'drv-03',
      vehicleId: 'veh-401',
      status: 'Scheduled',
      notes: 'Early airport run — confirm pickup count with reservations.',
    },
    {
      id: 'trp-1050',
      code: 'TRP-1050',
      date: d(1),
      time: '09:00',
      endTime: '10:30',
      from: 'Westfield Mall',
      to: 'Harbor Point',
      driverId: 'drv-08',
      vehicleId: 'veh-201',
      status: 'Scheduled',
      notes: 'Private charter — wedding party pickup, 40 guests.',
    },
  ]

  // Realistic paperwork progress: finished trips have most PODs, upcoming ones
  // are still being prepared. Any missing values default to unchecked.
  const seededDocuments: Record<string, Partial<TripDocuments>> = {
    'TRP-1040': { Waybill: true, 'Gate pass': true, 'Signed POD': true, Invoice: true },
    'TRP-1041': { Waybill: true, 'Gate pass': true, 'Signed POD': true, Invoice: true },
    'TRP-1042': { Waybill: true, 'Signed POD': true, Invoice: true },
    'TRP-1043': { Waybill: true, 'Gate pass': true },
    'TRP-1044': { Waybill: true },
    'TRP-1045': { Waybill: true, 'Gate pass': true },
    'TRP-1046': {},
    'TRP-1047': { Waybill: true },
    'TRP-1048': {},
    'TRP-1049': {},
    'TRP-1050': { Waybill: true },
  }

  const trips: Trip[] = tripSeeds.map((trip) => ({
    ...trip,
    documents: {
      ...emptyTripDocuments(),
      ...seededDocuments[trip.code],
    },
  }))

  const incidents: Incident[] = [
    {
      id: 'inc-2041',
      title: 'Signal failure at Harbor Bridge',
      category: 'Delay',
      severity: 'High',
      status: 'Open',
      tripId: 'trp-1043',
      vehicleId: 'veh-202',
      description:
        'Bridge approach is down to one lane; expect a 20–30 min delay inbound to Harbor Point. Driver updated dispatch by radio.',
      reportedAt: dt(0, 8, 20),
    },
    {
      id: 'inc-2042',
      title: 'Airport Link Road roadworks',
      category: 'Delay',
      severity: 'Medium',
      status: 'Investigating',
      tripId: 'trp-1045',
      vehicleId: 'veh-402',
      description:
        'City resurfacing works are causing a 25 min delay. Passenger connection to the Convention Center is at risk — customer service has been briefed.',
      reportedAt: dt(0, 9, 30),
    },
    {
      id: 'inc-2043',
      title: 'Brake valve fault on City Bus 103',
      category: 'Breakdown',
      severity: 'High',
      status: 'Investigating',
      tripId: '',
      vehicleId: 'veh-103',
      description:
        'Rear brake valve is leaking air; the bus was pulled from service after the pre-trip inspection. Workshop ticket #4821 is open, parts due in two days.',
      reportedAt: dt(-1, 17, 5),
    },
    {
      id: 'inc-2044',
      title: 'Wheelchair ramp interlock fault',
      category: 'Breakdown',
      severity: 'Medium',
      status: 'Open',
      tripId: '',
      vehicleId: 'veh-301',
      description:
        'Ramp warning light stays on after stowing. Minibus marked Out of Service while waiting for a replacement sensor.',
      reportedAt: dt(-2, 10, 40),
    },
    {
      id: 'inc-2045',
      title: 'Minor reversing contact at Westfield depot',
      category: 'Accident',
      severity: 'Low',
      status: 'Resolved',
      tripId: '',
      vehicleId: 'veh-401',
      description:
        'Low-speed contact with a bollard while reversing. Minor bumper scuff, no injuries. Insurer notified and the van returned to service the same day.',
      reportedAt: dt(-4, 15, 10),
      resolvedAt: dt(-4, 17, 45),
    },
    {
      id: 'inc-2046',
      title: 'Market-day closure on Route 7',
      category: 'Route Change',
      severity: 'Low',
      status: 'Resolved',
      tripId: '',
      vehicleId: '',
      description:
        'Temporary detour via King Street while the market square was closed. Stops were announced on board and the route returned to normal at 16:00.',
      reportedAt: dt(-6, 9, 0),
      resolvedAt: dt(-6, 16, 5),
    },
  ]

  const handovers: HandoverNote[] = [
    {
      id: 'hon-301',
      date: d(0),
      shift: 'Morning',
      author: 'Nadia Hassan — Shift Supervisor',
      notes:
        'Two coaches out on airport runs: COA-202 (TX-5144) left on time, VAN-402 delayed by roadworks on Airport Link Road.\nBUS-103 in the workshop for a brake valve; MIN-301 waiting on a ramp sensor part.\nVAN-402 insurance expires in 9 days — reminder already sent to fleet admin.\nDepot phone line forwarded to the overnight cell.',
      createdAt: dt(0, 6, 5),
    },
    {
      id: 'hon-302',
      date: d(-1),
      shift: 'Night',
      author: 'Tomás Alvarez — Night Dispatcher',
      notes:
        'Night cleaning completed for BUS-101 and BUS-102. One late return on TRP-1040 (23:55) due to fog on the ring road.\nNo security issues at the depot.\nFuel: COA-201 is at three-quarters and needs a top-up before the 14:15 coastal return.',
      createdAt: dt(-1, 23, 10),
    },
    {
      id: 'hon-303',
      date: d(-1),
      shift: 'Afternoon',
      author: 'Nadia Hassan — Shift Supervisor',
      notes:
        'Afternoon peak ran smoothly apart from the Route 7 market-day detour.\nMarcus Bennett is off duty while his licence renewal is pending.\nTwo lost-property calls logged at the dispatch desk (umbrella, tablet).',
      createdAt: dt(-1, 15, 2),
    },
  ]

  const routeTemplates: RouteTemplate[] = [
    {
      id: 'rt-01',
      name: 'Airport Express',
      from: 'Central Station',
      to: 'Airport Terminal 2',
      startTime: '06:30',
      endTime: '07:30',
      vehicleType: 'Coach',
      notes:
        'Early airport run — confirm pickup count with reservations and allow extra time on the expressway.',
    },
    {
      id: 'rt-02',
      name: 'University Shuttle Loop',
      from: 'Westfield Mall',
      to: 'University Campus',
      startTime: '08:45',
      endTime: '09:45',
      vehicleType: 'City Bus',
      notes: 'Runs every 30 minutes until 18:00. Watch for campus event crowds.',
    },
    {
      id: 'rt-03',
      name: 'Commuter Express',
      from: 'Riverside Plaza',
      to: 'Northgate Business Park',
      startTime: '07:15',
      endTime: '08:15',
      vehicleType: 'Shuttle Van',
      notes: 'Commuter express service — two stops skipped on request.',
    },
  ]

  const fuelLogs: FuelLog[] = [
    {
      id: 'fuel-01',
      date: d(-30),
      vehicleId: 'veh-101',
      odometer: 48000,
      liters: 82,
      totalCost: 149.5,
      stationNotes: 'Depot North — Shell',
    },
    {
      id: 'fuel-02',
      date: d(-13),
      vehicleId: 'veh-101',
      odometer: 48420,
      liters: 88,
      totalCost: 160.4,
      stationNotes: 'Ring Road service area',
    },
    {
      id: 'fuel-03',
      date: d(-34),
      vehicleId: 'veh-102',
      odometer: 120400,
      liters: 168,
      totalCost: 302.4,
      stationNotes: 'Depot North — bulk tank',
    },
    {
      id: 'fuel-04',
      date: d(-21),
      vehicleId: 'veh-102',
      odometer: 120820,
      liters: 172,
      totalCost: 309.6,
      stationNotes: 'Depot North — bulk tank',
    },
    {
      id: 'fuel-05',
      date: d(-7),
      vehicleId: 'veh-102',
      odometer: 121180,
      liters: 158,
      totalCost: 286.2,
      stationNotes: 'Depot North — bulk tank',
    },
    {
      id: 'fuel-06',
      date: d(-18),
      vehicleId: 'veh-202',
      odometer: 84210,
      liters: 126,
      totalCost: 228.6,
      stationNotes: 'Harbor Point truck stop',
    },
    {
      id: 'fuel-07',
      date: d(-4),
      vehicleId: 'veh-202',
      odometer: 84610,
      liters: 132,
      totalCost: 241.8,
      stationNotes: 'Harbor Point truck stop',
    },
    {
      id: 'fuel-08',
      date: d(-25),
      vehicleId: 'veh-401',
      odometer: 25100,
      liters: 78,
      totalCost: 140.4,
      stationNotes: 'Westfield depot fuel card',
    },
    {
      id: 'fuel-09',
      date: d(-10),
      vehicleId: 'veh-401',
      odometer: 25500,
      liters: 82,
      totalCost: 148.2,
      stationNotes: 'Westfield depot fuel card',
    },
    {
      id: 'fuel-10',
      date: d(-1),
      vehicleId: 'veh-401',
      odometer: 25900,
      liters: 150,
      totalCost: 270.0,
      stationNotes: 'Fuel leak reported — workshop notified',
    },
  ]

  const maintenanceItems: MaintenanceItem[] = [
    {
      id: 'mnt-501',
      vehicleId: 'veh-103',
      serviceType: 'Brakes',
      dueDate: d(-5),
      status: 'Upcoming',
      notes: 'Rear brake valve leak reported — workshop ticket #4821.',
    },
    {
      id: 'mnt-502',
      vehicleId: 'veh-101',
      serviceType: 'Oil change',
      dueDate: d(12),
      status: 'Upcoming',
      notes: 'Routine oil and filter service before the airport contract review.',
    },
    {
      id: 'mnt-503',
      vehicleId: 'veh-401',
      serviceType: 'Tires',
      dueDate: '',
      dueOdometer: 26200,
      status: 'Upcoming',
      notes: 'Winter tread depth check due near 26,200 km.',
    },
    {
      id: 'mnt-504',
      vehicleId: 'veh-202',
      serviceType: 'Inspection',
      dueDate: d(85),
      status: 'Upcoming',
      notes: 'Annual coach safety inspection booked with the depot workshop.',
    },
    {
      id: 'mnt-505',
      vehicleId: 'veh-102',
      serviceType: 'Tires',
      dueDate: '',
      dueOdometer: 121100,
      status: 'Upcoming',
      notes: 'Front axle tire rotation overdue by odometer reading.',
    },
    {
      id: 'mnt-506',
      vehicleId: 'veh-101',
      serviceType: 'Oil change',
      dueDate: d(-20),
      status: 'Done',
      notes: 'Completed at the depot workshop — invoice filed.',
    },
  ]

  const routineTasks: RoutineTask[] = DEFAULT_ROUTINE_TASKS.map((task) => ({
    ...task,
  }))

  const routineChecksByDate: Record<string, string[]> = {
    [d(-1)]: ['task-1', 'task-2', 'task-3'],
  }

  return {
    version: DATA_VERSION,
    trips,
    vehicles,
    drivers,
    incidents,
    handovers,
    routeTemplates,
    fuelLogs,
    maintenanceItems,
    routineTasks,
    routineChecksByDate,
    lastSaveTimestamp: '',
    saveStatus: 'saved',
    handoverDraft: '',
  }
}
