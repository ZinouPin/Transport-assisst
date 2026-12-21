# AGENTS.md — Transport Assistant

Instructions for anyone (human or AI) changing this project. Read this first.
**Never downgrade a package and never reintroduce legacy syntax.** If you
upgrade a package, update the table below in the same change.

## Project at a glance

Transport Assistant is a client-only operations MVP for a fictional bus and
shuttle operator, **Northline Transit**. It has six modules: Dashboard,
Dispatch Board, Fleet & Drivers (vehicles, drivers, fuel, maintenance, expenses
and sites), Incidents & Handover, Analytics & Monthly Reports, and an optional
**AI Assistant** powered by Google Gemini. All operational state lives in the
browser (`localStorage`) and starts from realistic demo data anchored to the
current date. There is no backend, no router (page state lives in
`src/App.tsx`), and no test framework. The only server-side code is the Vite
dev/preview proxy (`vite.config.ts`) that injects the Gemini API key from
`.env.local`. In production builds the app also registers a hand-written
offline service worker (`public/sw.js`) and web app manifest
(`public/manifest.webmanifest`) — no third-party PWA plugin.

## Stack — exact versions

Verified against `npm view <pkg> version` on **2026-12-20**. `package.json` uses
caret ranges on these same versions; the installed versions are:

| Package | Version | Role |
| --- | --- | --- |
| `react` | 19.3.1 | UI runtime |
| `react-dom` | 19.3.1 | DOM renderer |
| `lucide-react` | 1.94.0 | Icon set (named imports only) |
| `vite` | 8.4.4 | Dev server and build |
| `@vitejs/plugin-react` | 6.3.1 | React Fast Refresh / JSX transform |
| `tailwindcss` | 4.3.5 | Styling engine (CSS-first config) |
| `@tailwindcss/vite` | 4.3.5 | Tailwind v4 Vite plugin |
| `typescript` | 7.1.2 | Type checking (`tsc -b`) |
| `@types/react` | 19.3.4 | React types |
| `@types/react-dom` | 19.3.0 | React DOM types |
| `@types/node` | 26.6.12 | Node types (for `vite.config.ts`) |
| `oxlint` | 1.98.0 | Linter (`npm run lint`) |

Tooling used to build and verify: **Node.js 26.15.1 LTS (Lithium)**, **npm
11.21.3**. Vite 8 requires Node `^20.19.0 || >=22.12.0` (also declared in
`package.json#engines`).

### Upgrading

1. Run `npm view <pkg> version` for each package.
2. Install explicitly: `npm install <pkg>@latest` /
   `npm install -D <pkg>@latest`.
3. Run `npm run build` and `npm run lint` — both must pass with zero errors and
   zero warnings.
4. Update the version table above.

## Non-negotiable conventions

### Tailwind CSS v4 (CSS-first)

- `vite.config.ts` registers `tailwindcss()` from `@tailwindcss/vite` next to
  `react()`. Do not replace it with PostCSS.
- `src/index.css` starts with `@import "tailwindcss";`. Design tokens live in
  `@theme` there (`--color-brand-50…950`, `--shadow-card`, `--shadow-pop`,
  `--animate-fade-in`, `--animate-rise`, `--font-sans`).
- **Never create `tailwind.config.js` or `postcss.config.js`.** Theme changes go
  in `@theme`; custom utilities go in `@utility`.
- Use v4 utility names only:
  - gradients: `bg-linear-to-r`, `bg-linear-to-br` (not `bg-gradient-to-*`)
  - shrink/grow: `shrink-0`, `grow` (not `flex-shrink-*`, `flex-grow-*`)
  - shadows: `shadow-xs`, `shadow-sm`, `shadow-card`, `shadow-pop`
  - focus outline reset: `outline-hidden` (not `outline-none`)
  - rings: `ring-*` / `inset-ring-*` (not `ring-inset`)
  - opacity: slash syntax `bg-white/10` (not `bg-opacity-*`)
  - size shorthand: `size-4`, `size-9`; dynamic spacing like `size-4.5` is valid
  - radii: `rounded-xs`, `rounded-sm`, `rounded-2xl` follow the v4 scale
- Use semantic `brand-*` colours and the shared `Tone` system
  (`slate | blue | green | amber | red | violet | teal | critical`) rather than
  inventing one-off colours.

### React 19

- Function components only. `ref` is a regular prop — **never use `forwardRef`**.
- No `defaultProps`, legacy lifecycles, or class components.
- Shared store state is read with `useSyncExternalStore` (see
  `src/lib/store.ts`); derive values with `useMemo` instead of syncing state.
- Modals render through `createPortal` into `document.body` and manage focus,
  Escape-to-close and scroll locking in `Modal` (`src/components/ui.tsx`).
- Keep hooks at the top level and obey `react/rules-of-hooks`.

### TypeScript 7 (strict)

- `tsconfig.app.json` keeps `strict`, `noUncheckedIndexedAccess`,
  `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`,
  `verbatimModuleSyntax` and `noFallthroughCasesInSwitch`.
- No `enum`, `namespace` or constructor parameter properties (`erasableSyntaxOnly`).
- Type-only imports must use `import type` / inline `type` specifiers.
- Target/lib is ES2023 — `toSorted`, `replaceAll` etc. are available.
- `npm run build` runs `tsc -b && vite build`; `npm run typecheck` runs `tsc -b`.
  Never leave type errors or unused imports behind.

### Lint

- `npm run lint` runs `oxlint` with `.oxlintrc.json`.
- Component files (`src/components/ui.tsx`, pages) must only export components
  (Fast Refresh rule). Put plain helpers in `src/lib/*` — e.g. `cx` lives in
  `src/lib/cx.ts` and is imported, not re-exported from `ui.tsx`.

## Architecture map

```
start-app.bat              Windows launcher (portable Node on PATH + npm.cmd run dev)
.env.example               Template for .env.local (GEMINI_API_KEY, GEMINI_MODEL)
vite.config.ts             React + Tailwind v4 plugins; server/preview proxy
                           /gemini-api -> Gemini API injecting x-goog-api-key
                           from .env.local (key never reaches the client)
public/
  favicon.svg              App icon
  manifest.webmanifest     PWA manifest (name, theme, icons)
  sw.js                    Hand-written offline service worker (app shell cache)
  icons/icon-192.png       Generated PWA icons (192, 512)
  icons/icon-512.png
src/
  main.tsx                 createRoot + StrictMode; registers /sw.js in PROD only
  App.tsx                  page state ('dashboard' | 'dispatch' | 'fleet' |
                           'incidents' | 'reports' | 'assistant'), quick New
                           trip modal (with optional AI prefill), N and
                           Ctrl+K/Cmd+K keyboard shortcuts
  vite-env.d.ts            declares __GEMINI_DEFAULT_MODEL__ injected by Vite
  index.css                Tailwind v4 entry, @theme tokens, base/component layers,
                           @media print rules
  types.ts                 domain types + const arrays (TRIP_STATUSES, …) and Tone
  data/seed.ts             createSeedData() — demo data anchored to today
  lib/
    analytics.ts            currentMonth/formatMonthLabel, buildMonthlyReport(),
                            buildMonthlyReportCsvRows(), formatCurrency()
    date.ts                local-date helpers + en-GB formatting
    csv.ts                 buildCsv / downloadCsv / parseCsv / downloadCsvTemplate
                           (BOM, CRLF, injection guard, RFC 4180 parser)
    csvImport.ts           CSV import headers/templates, domain row validation,
                           duplicate detection and preview models
    backup.ts              backup JSON build/parse/validate/download, last-backup
                           metadata store (`useBackupMeta`)
    gemini.ts              Gemini client (/gemini-api proxy, checkGeminiStatus,
                           chatWithGemini, safe JSON parsing) + non-secret AI
                           prefs store (`transport-assistant:ai-settings:v1`)
    aiContext.ts           grounded live snapshot + system/extraction prompts
    handover.ts            buildHandoverSummary() plain-text shift report
    clipboard.ts           copyTextToClipboard() with execCommand fallback
    insights.ts            tone maps, expiryInfo, getDocumentAlerts,
                           getUnresolvedIncidents, sortTrips, incidentRef, …
    store.ts               localStorage-backed external store + all mutations
    cx.ts                  class name joiner
  components/
    Layout.tsx             sidebar (lg+) / sticky tab header (mobile), quick
                           search trigger, PWA "Install app" button (when
                           `beforeinstallprompt` fires), backup export/import +
                           confirm dialogs, reset flow
    TripFormModal.tsx      shared Add/Edit trip form modal (route templates +
                           saved-site picker that fills destination/notes;
                           optional `prefill` for AI-extracted trips)
    CsvImportModal.tsx     reusable CSV picker + preview + confirm modal
    ExpensesManager.tsx    Expenses & tolls tab: filters, totals, CSV, CRUD modal
    SitesManager.tsx       Customer/sites directory tab: cards, CSV, CRUD modal
    QuickSearch.tsx        Ctrl+K command palette across all modules
    ReportPrintSheet.tsx   printable monthly report (portal to document.body)
    FleetLogModals.tsx     Fuel and maintenance add/edit modals
    RouteTemplatesModal.tsx saved route template manager
    PrintSheet.tsx         daily dispatch print sheet
    ui.tsx                 Badge, Button, InlineStatusSelect, PageHeader, Modal,
                           ConfirmDialog, EmptyState, Card
    Form.tsx               Input, Select, Textarea, Field, FormAlert
  pages/
    Dashboard.tsx          today's counts, today's schedule, alert panel
    DispatchBoard.tsx      trips table/cards, search, filters, CSV export/import
    FleetDrivers.tsx       vehicles/drivers/fuel/maintenance/expenses/sites tabs
    IncidentsHandover.tsx  incident log + CSV, shift handover composer and
                           Copy handover summary
    Reports.tsx            monthly KPIs, CSS charts, CSV export + print
    AiAssistant.tsx        optional Gemini assistant: connection/model, quick
                           actions, chat, trip extraction preview
```

### Data and persistence rules

- Domain shapes live in `src/types.ts`; status/category option lists are `as const`
  arrays exported from there (e.g. `TRIP_STATUSES`). Do not duplicate literals.
- Persistence key: `transport-assistant:data:v1` (constant `STORAGE_KEY` in
  `src/lib/store.ts`). One JSON blob holds `{ version, trips, vehicles, drivers,
  incidents, handovers, routeTemplates, fuelLogs, maintenanceItems, routineTasks,
  routineChecksByDate, expenses, sites, … }`. `DATA_VERSION` is in
  `src/data/seed.ts`.
- If you change the seed shape or stored schema, bump `DATA_VERSION` and the
  key suffix together so stale browser data is replaced by fresh seed data.
- All writes go through store actions (`addTrip`, `updateTrip`, `deleteTrip`,
  `setTripStatus`, `addVehicle`, …, `addHandover`, `resetDemoData`,
  `replaceAppData`, `importTrips` / `importVehicles` / `importDrivers`). Each
  action derives the next immutable state, persists it, then notifies
  subscribers. Components never write to `localStorage` directly.
- Backup metadata is the only other persisted value: `lastBackupAt` lives under
  `transport-assistant:backup-meta:v1`, owned by `src/lib/backup.ts`
  (`useBackupMeta` / `markBackupExported`), never inside the main data blob.
- AI preferences (non-secret `model` and `enabled`) live under
  `transport-assistant:ai-settings:v1`, owned by `src/lib/gemini.ts`
  (`useAiSettings` / `updateAiSettings`), never inside the main data blob or
  backups. Cached per-model availability check results live under
  `transport-assistant:ai-model-status:v1` (`useModelStatuses` /
  `setModelStatus`), also separate from backups. The Gemini API key is never
  stored in the browser: `vite.config.ts` reads `GEMINI_API_KEY` via `loadEnv`
  (no `VITE_` prefix) and injects it only in the dev/preview proxy.
- Importing a backup must first pass `parseBackup()` in `src/lib/backup.ts`
  (marker `application: 'transport-assistant'`, `kind: 'backup'`, matching
  `DATA_VERSION`, field/enum/date validation and duplicate ID/code/plate checks).
  Only after explicit confirmation may `replaceAppData()` run. Invalid files show
  a friendly error and must never modify existing state.
- Backup file shape: `{ application, kind, version, exportedAt, trips, vehicles,
  drivers, incidents, handovers, routeTemplates, fuelLogs, maintenanceItems,
  routineTasks, routineChecksByDate, expenses, sites }`, filename
  `transport-assistant-backup-YYYY-MM-DD.json` (the `exportedAt` is an ISO
  timestamp; domain dates in the payload stay local strings). Old v1 backups
  without `expenses`/`sites` are accepted and default to empty arrays.
- Bulk CSV import actions never overwrite existing records: `importTrips`
  assigns the next free code when a requested one is taken, `importVehicles`
  skips existing plates (case-insensitive, stored uppercased), `importDrivers`
  generates ids. Validate and preview rows before calling them.
- All import UIs go through `CsvImportModal` (`src/components/CsvImportModal.tsx`):
  choose file → preview valid/invalid/duplicates → confirm adds only valid rows
  via `importTrips` / `importVehicles` / `importDrivers`, then shows a transient
  `role="status"` notice.
- File reading is client-only (`file.text()`, 2 MB cap); unsupported or malformed
  files show an inline error and leave data untouched.
- Deleting a vehicle or driver unlinks it from trips and incidents instead of
  deleting those records. Deleting a trip unlinks incidents that referenced it.
  Deleting a vehicle or trip also unlinks matching expenses (`vehicleId` /
  `tripId` set to `''`); deleting a site clears `siteId` on linked trips.
- Setting an incident to `Resolved` stamps `resolvedAt` (local
  `YYYY-MM-DDTHH:mm`); moving it back clears `resolvedAt`.
- Dates are **local** strings: `YYYY-MM-DD` for dates, `HH:MM` for times,
  `YYYY-MM-DDTHH:mm` for timestamps. Never use `toISOString()` for domain dates
  (timezone shifts break "today").
- Seed data must stay relative to today using `shiftedISO(days)` and
  `shiftedDateTime(days, hours, minutes)`. "Reset demo data" calls
  `createSeedData()` again so the demo is re-anchored to the current date.
- Demo set sizes to keep in mind for tests/examples: 11 trips (8 today), 8
  vehicles, 8 drivers, 6 incidents (4 unresolved), 3 handover notes, 3 route
  templates, 10 fuel logs, 6 maintenance items, 6 routine tasks, 8 expenses,
  5 sites.

### Second-wave daily-workflow upgrade (items 1–11)

This section documents the second-phase upgrade completed on 2026-12-20, adding
daily-workflow features to the existing Transport Assistant MVP.

#### Item 1 — Driver/Vehicle Conflict Warning

- **New field**: `Trip.endTime?` (optional; defaults to 2 hours for overlap checks).
- **Implementation**: `findAssignmentConflicts()` in `src/lib/trips.ts` checks
  whether the selected driver or vehicle is on another active (non-Completed)
  trip overlapping the same date/time. Conflict appears as a non-blocking
  warning banner in the Trip Form modal, naming the conflicting Trip ID and
  time. Users can confirm to override.
- **Files changed**: `src/lib/trips.ts`, `src/components/TripFormModal.tsx`.

#### Item 2 — Auto-overdue Highlighting

- **Active trips overdue**: `Scheduled` trips whose date/time has passed, and
  `In Transit` trips whose expected end time has passed. `getOverdueTrips()`
  in `src/lib/trips.ts` computes this; overdue trips get a red `Overdue` badge
  on Dispatch Board rows/cards and in the Dashboard alert group.
- **Overdue filter**: Dispatch Board has an "Overdue" toggle button that shows
  only overdue trips; count displays in the results header.
- **Dashboard**: Overdue trips appear in a dedicated "Overdue trips" Alert Group
  with navigation to the Dispatch Board.
- **Files changed**: `src/lib/trips.ts`, `src/pages/DispatchBoard.tsx`,
  `src/pages/Dashboard.tsx`.

#### Item 3 — One-click Dispatch Message per Trip

- **Copy message button**: Per trip row/card in Dispatch Board and Dashboard.
  Uses `buildDispatchMessage()` from `src/lib/trips.ts` to generate a
  plain-text WhatsApp/SMS format with: Trip ID, date/time, pickup/drop-off
  route, vehicle plate/type, driver name, notes. Brief "Copied!" state.
- **Fallback modal**: If Clipboard API + execCommand both fail, a read-only
  textarea modal lets users select-all and copy manually.
- **Files changed**: `src/lib/trips.ts`, `src/lib/clipboard.ts`,
  `src/pages/DispatchBoard.tsx`, `src/pages/Dashboard.tsx`.

#### Item 4 — Route Templates Manager

- **Save/edit/delete**: "Route Templates" manager modal (`RouteTemplatesModal.tsx`)
  with name, From, To, default start/end time, default vehicle type, default
  notes. CRUD via store actions `addRouteTemplate`/`updateRouteTemplate`/`deleteRouteTemplate`.
- **"From template" picker**: In the New Trip / Edit Trip modal, a "From template"
  select pre-fills the form in one click from saved templates, matching vehicle
  type.
- **"Save as template"**: When creating or editing a trip, users can save the
  current route/time/notes as a new template.
- **Files changed**: `src/components/RouteTemplatesModal.tsx`,
  `src/components/TripFormModal.tsx`, `src/pages/DispatchBoard.tsx`,
  `src/pages/App.tsx`.

#### Item 5 — Paperwork / POD Checklist per Trip

- **Trip.documents**: `Waybill`, `Gate pass`, `Signed POD`, `Invoice` booleans,
  default `false`. Displayed as a `2/4 docs` progress badge on rows/cards.
- **Quick toggles**: In the Trip Form modal, checkboxes for each document type.
- **Completed-missing-paperwork warning**: When a trip's status is `Completed`
  and any document is unchecked, a subtle amber warning badge appears.
- **Files changed**: `src/lib/tripDocs.ts`, `src/components/TripFormModal.tsx`,
  `src/pages/DispatchBoard.tsx`, `src/pages/Dashboard.tsx`.

#### Item 6 — Fuel & Mileage Log

- **New "Fuel" tab** in Fleet & Drivers section. Enriched fuel logs showing:
  Date, Vehicle, Odometer (km), Liters, Total Cost, Station/Notes.
- **Distance since previous refuel**: For the same vehicle, computed from
  consecutive odometer readings.
- **Average L/100 km and cost/km**: Shown when ≥2 odometer entries exist for a
  vehicle (via `computeVehicleFuelStats()` / `enrichFuelLogs()`).
- **High-consumption warning badge**: Entries >25% above the vehicle's average
  L/100 km get an amber TriangleAlert badge.
- **Vehicle filter** and **CSV export** (`downloadCsv('fuel-log-YYYY-MM-DD', ...)`).
- **Add/edit/delete** FuelFormModal with live preview of distance/L/100km/cost.
- **Files changed**: `src/lib/fuel.ts`, `src/components/FleetLogModals.tsx`,
  `src/pages/FleetDrivers.tsx`, `src/pages/DispatchBoard.tsx`.

#### Item 7 — Maintenance Reminders

- **New "Maintenance" tab** in Fleet & Drivers. Service types:
  `Oil change`, `Tires`, `Brakes`, `Inspection`, `Other`. Optional Due Date,
  optional Due Odometer km, Status (`Upcoming`, `Overdue`, `Done`, `Due soon`).
- **Auto-compute Overdue/Due soon**: Within 30 days of due date OR within 1,000 km
  of the vehicle's latest fuel-log odometer. Uses `maintenanceInfo()` and
  `getMaintenanceAlerts()` from `src/lib/maintenance.ts`.
- **Dashboard alerts**: Overdue and due-soon items surface in the Dashboard
  "Maintenance" Alert Group with navigation to the Fleet page.
- **Add/edit/delete** MaintenanceFormModal with optional dueOdometer.
- **Files changed**: `src/lib/maintenance.ts`, `src/components/FleetLogModals.tsx`,
  `src/pages/FleetDrivers.tsx`, `src/pages/Dashboard.tsx`.

#### Item 8 — Daily Routine Checklist

- **Dashboard card**: "Daily routine" card showing progress (checked/{total})
  with a progress bar. Tasks reset automatically when the calendar date changes
  (while remembering which tasks were checked on previous days).
- **Seed defaults**: Morning vehicle check, Confirm driver attendance, Check
  overdue trips, Follow up open incidents, Export JSON backup, Send shift
  handover summary.
- **Add/delete/check tasks**: Users can add new tasks, check them off, and
  delete them. Per-date check state is stored in `routineChecksByDate`.
- **Files changed**: `src/lib/store.ts`, `src/lib/insights.ts`,
  `src/pages/Dashboard.tsx`.

#### Item 9 — Printable Daily Dispatch Sheet

- **"Print sheet" button** on Dispatch Board and Dashboard opens a
  `window.print()`-friendly one-page layout.
- **Print styles** (`@media print` in `src/index.css`): hides `.app-shell`,
  sidebar, nav, and buttons; shows `.print-sheet` in A4 format with today's
  date, summary counts, today's dispatch table (with Docs column), open
  incidents, and handover notes.
- **PrintSheet component** (`src/components/PrintSheet.tsx`) renders a hidden
  article element with `.print-sheet hidden print:block` that becomes visible
  only during printing.
- **Files changed**: `src/components/PrintSheet.tsx`, `src/index.css`,
  `src/App.tsx`.

#### Item 10 — Backup/Data-Safety Compatibility

- **New collections in backup**: `routeTemplates`, `fuelLogs`, `maintenanceItems`,
  `routineTasks`, `routineChecksByDate` added to `BackupFile` interface and
  `createBackupFile()`.
- **parseBackup backward compatibility**: Accepts old v1 backups missing new
  collections/fields and defaults them (empty arrays, empty objects).
- **Trip endTime/documents**: Validated optionaly; old backups without these
  fields backfill with `''` / `emptyTripDocuments()`.
- **normalizeAppData**: Backfills missing collections (`routeTemplates: []`,
  `fuelLogs: []`, `maintenanceItems: []`, `routineTasks: DEFAULT_ROUTINE_TASKS`,
  `routineChecksByDate: {}`) for legacy data.
- **Reset demo data** re-anchors everything to current date via `createSeedData()`.
- **Files changed**: `src/data/seed.ts`, `src/lib/store.ts`,
  `src/lib/backup.ts`, `src/lib/backup.ts`.

#### Item 11 — Verification + Docs

- **Build**: `npm run build` passes with zero errors/warnings (`tsc -b &&
  vite build`).
- **Lint**: `npm run lint` passes with zero warnings (oxlint).
- **Legacy syntax scan**: No `forwardRef`, `bg-gradient-to-`, `outline-none`,
  `tailwind.config`, or `postcss.config` found in source.
- **E2E tests**: All 58 cdp-verify tests pass, including updated Dashboard
  alerts badge expectation (22 = 9 document + 4 open incidents + 5 overdue
  trips + 4 maintenance alerts). All 72 cdp-upgrade-verify tests pass, including
  backup restore with new collections, CSV import, and mobile 390px overflow
  sanity.
- **AGENTS.md and README.md**: Updated to document all new features, schema
  compatibility, tabs, print sheet, and routine checklist.

### Third-wave feature packs (analytics, expenses/sites, search/PWA)

Completed 2026-12-21. All new modal forms follow the `useUnsavedChanges`
pattern: `initialForm` is a `useMemo` snapshot from the editing prop (never
`[form]`), and `handleClose` calls
`confirmDiscard(() => { reset(); onClose() }, () => {})`.

#### Pack 1 — Analytics & Monthly Reports

- **New `reports` page** (`src/pages/Reports.tsx`) in the sidebar/mobile nav
  and `Page` union. Month selector (`type="month"`, defaults to current month)
  and optional vehicle filter ("Whole fleet" by default).
- **KPIs**: Total Trips, On-Time Rate % (completed / (completed + delayed)),
  Delayed Count, Total Fuel Cost, Avg Fleet Fuel Consumption (L/100 km, from
  `enrichFuelLogs()` measured fills), Maintenance & Expenses Cost.
- **Charts** (pure CSS/SVG-free bars): trips by status incl. `Cancelled`, top
  drivers bar chart, fuel & expense cost per vehicle stacked bar chart.
- **Export Monthly CSV** (`monthly-report-YYYY-MM[-PLATE].csv` flattening via
  `buildMonthlyReportCsvRows`) and **Print Monthly Report** (`ReportPrintSheet`
  portalled to `document.body`; daily `PrintSheet` is skipped on the Reports
  page so only the monthly sheet prints).
- **New Trip status `Cancelled`** added to `TRIP_STATUSES`, `TRIP_STATUS_TONE`
  (red) and `countTripsByStatus()`; existing backups with other statuses remain
  valid.
- **Logic** lives in `src/lib/analytics.ts` (`buildMonthlyReport`,
  `formatCurrency`, `formatMonthLabel`, `currentMonth`, `parseMonth`).

#### Pack 2 — Expenses & Tolls Log + Customer/Site Directory

- **Expenses tab** in Fleet & Drivers (`src/components/ExpensesManager.tsx`):
  fields Date, Category (`EXPENSE_CATEGORIES`: Toll, Parking, Repair, Loading,
  Fine, Wash, Other), optional Vehicle, optional Trip, Amount, Receipt / Ref #,
  Notes. Search (shared Fleet search), category + vehicle filters, total spend
  summary cards, CSV export (`expenses-YYYY-MM-DD.csv`), full add/edit/delete
  with confirmation. Store actions: `addExpense`, `updateExpense`,
  `deleteExpense`.
- **Sites tab** in Fleet & Drivers (`src/components/SitesManager.tsx`):
  fields Site/Customer Name, Address/City, Contact Name, Contact Phone,
  Gate/Delivery Instructions, Notes. Search, card grid with linked-trip count,
  CSV export (`sites-YYYY-MM-DD.csv`), full CRUD. Store actions: `addSite`,
  `updateSite`, `deleteSite`.
- **Trip integration**: `Trip.siteId` optional link; selecting a saved site in
  `TripFormModal` sets `to` to the site name and appends address, contact and
  gate instructions to notes (without duplicating). `buildDispatchMessage()`
  includes site name, address, contact and instructions when a linked site
  exists (Dispatch Board copy message passes `data.sites`).
- **Seed/backup**: 8 seed expenses and 5 seed sites; `AppData` gains `expenses`
  and `sites`; `normalizeAppData` and `parseBackup` backfill missing arrays to
  `[]`; backup export includes both collections and validation rejects
  malformed rows with duplicate-ID checks.

#### Pack 3 — Global Quick Search + Installable Offline PWA

- **Quick Search** (`src/components/QuickSearch.tsx`): opened with `Ctrl+K` /
  `Cmd+K` from anywhere (or the sidebar/mobile search button). Live searches
  Trips (ID, route, notes), Vehicles (plate, model, type), Drivers (name,
  phone), Sites (name, address, contact), Incidents (ref, title, category,
  description) and Expenses (category, ref, notes, vehicle, trip). `↑`/`↓`
  moves the highlight, `Enter` navigates to the item's page, `Esc` closes.
  With an empty query it shows page shortcuts.
- **PWA (zero third-party plugins)**: `public/manifest.webmanifest`
  (standalone, theme `#101f45`, 192/512 PNG + SVG icons in `public/icons/`),
  `public/sw.js` (precaches app shell, network-first navigations with cached
  `index.html` fallback, cache-first static assets, cleans old caches), and
  `<link rel="manifest">` + theme/apple metas in `index.html`. `src/main.tsx`
  registers `/sw.js` only in production (`import.meta.env.PROD`), so dev is
  unaffected.
- **Install app button**: `Layout.tsx` listens for `beforeinstallprompt`,
  stores the event, and shows a subtle "Install app" button in the sidebar and
  mobile header (hidden until the browser offers installation). Clears on
  `appinstalled`.

#### Verification (third wave)

- `npm run build` and `npm run lint` pass with zero errors and zero warnings.
- `vite.config.ts` sets `build.chunkSizeWarningLimit: 600` so the single
  offline PWA bundle stays warning-free (previously 500 kB default notice).
- Legacy syntax scan (`forwardRef`, `bg-gradient-to-`, `outline-none`,
  `tailwind.config`, `postcss.config`) remains clean.

### Fourth wave — Optional AI Assistant (Google Gemini)

Completed 2026-12-21. The AI Assistant is an optional module; the rest of the
app works without any API key.

#### Setup

1. Create a Gemini API key at <https://aistudio.google.com/apikey>.
2. Copy `.env.example` to `.env.local` (gitignored) and set
   `GEMINI_API_KEY=...` (optionally `GEMINI_MODEL`, default
   `gemini-3.5-flash-lite`).
3. Restart `start-app.bat` or `npm.cmd run dev` so `vite.config.ts` reloads the
   proxy key. `npm run preview` uses the same proxy.

#### Security and API plumbing

- `vite.config.ts` uses `loadEnv(mode, process.cwd(), '')` and configures
  `server.proxy` + `preview.proxy` for `/gemini-api` →
  `https://generativelanguage.googleapis.com`, rewriting the prefix and adding
  `x-goog-api-key` server-side. The key is never exposed as a `VITE_*`
  variable, never bundled, and never stored in `localStorage`.
- `src/lib/gemini.ts` calls the proxy with native `fetch` + `AbortController`
  timeouts. `checkGeminiStatus()` (`GET /gemini-api/v1beta/models`) reports
  `Connected`, `Missing API key` or `Offline` and discovers compatible
  `generateContent` chat models. `chatWithGemini()` posts to
  `/gemini-api/v1beta/models/<model>:generateContent` with
  `system_instruction`, a role-mapped `contents` history (ensuring the last
  turn is `role: "user"`), and reads `candidates[0].content.parts[0].text`.
  Errors map to actionable messages for 400/401/403 (missing/invalid key),
  429 (quota/rate limit), 5xx/offline, timeouts, aborts and blocked prompts.
- `parseJsonObjectFromText()` strips markdown code fences and prose around a
  JSON object before parsing.
- Non-secret preferences (`model`, `enabled`) persist under
  `transport-assistant:ai-settings:v1` via `useAiSettings` /
  `updateAiSettings`; built-in presets are `gemini-3.5-flash-lite` (default)
  and `gemini-3.8-flash`, plus models discovered from the API.
- **Model picker filtering**: `extractModels()` keeps only models whose
  `supportedGenerationMethods` includes `generateContent`, excludes
  non-chat/specialized ID patterns (`transcribe`, `tts`, `image`, `live`,
  `nano-banana`, `embedding`, `aqa`, `imagen`, `veo`, `deep-research`,
  `antigravity`, `customtools`, `robotics`, `computer-use`, plus `audio`,
  `learnlm`, `lyria`, `gemma-*3n`) and deprecated IDs (`gemini-2.5-flash`,
  `gemini-4-argon`), deduplicates IDs, and parses real `inputTokenLimit` /
  `outputTokenLimit` from the API. `mergeGeminiModels()` merges presets with
  discovered models (discovered metadata wins, no duplicate IDs).
  `filterGeminiModels()` hides `-preview` models by default only when a
  non-preview base version exists (toggle `Show preview models`), and hides
  models cached as unavailable when `Hide unavailable` is checked.
- **Limits & availability testing**: Each `<option>` and the compact badge
  under the selector show real limits formatted like `1M in · 64K out`
  (`formatModelLimits()`), next to a `View live RPM/RPD limits` link to
  `https://aistudio.google.com/rate-limit` (the Models API exposes no live
  per-key RPM/RPD quotas). **Test availability** (on-demand only, never on
  page load) pings the filtered models sequentially with a 300 ms pause using
  `pingGeminiModel()` (`"hi"`, `maxOutputTokens: 1`, 15 s `AbortController`
  timeout) and caches per-model results (`available` / `quota_exceeded` /
  `unavailable` / `error` + timestamp) under
  `transport-assistant:ai-model-status:v1`. 403/404 and paid-only replies are
  marked `Unavailable`, 429 as `Rate limited (429)`. Real chat/extraction
  failures with 429/403/404 also update this cache via `chatWithGemini()`.

#### Grounding, UI and features

- `src/lib/aiContext.ts`: `buildAiSystemPrompt()` combines strict grounding
  rules ("answer only from the snapshot, never invent trip IDs, plates, phones,
  dates, amounts") with a compact plain-text live snapshot: today's trip counts
  incl. overdue, today's + delayed/overdue trips (ID, time, route, driver,
  vehicle, status, missing docs), open incidents, expiring/expired documents,
  overdue/due-soon maintenance, current month fuel/expense totals by vehicle,
  recent handover notes and saved sites. `buildTripExtractionPrompt()` asks for
  one JSON object with trip fields matching known drivers/vehicles/sites.
- `src/pages/AiAssistant.tsx` (sidebar + mobile nav "AI Assistant", also in
  Ctrl+K quick search; `Page` union gains `'assistant'`): connection badge
  (`Connected` / `Missing API key` / `Offline`), **Refresh models** button,
  model selector, enable toggle, privacy notice ("Uses Google Gemini API —
  prompts are sent to Google's servers. Do not paste confidential secrets."),
  quick actions (**Daily ops briefing**, **Overdue & risk check**, **Polish
  handover summary**, **Cost & fuel insights**), chat history with Enter-to-send
  / Shift+Enter newline, **Stop** while generating, **Clear chat**,
  **Copy response** (reuses `copyTextToClipboard`), plain-text rendering only
  (no `dangerouslySetInnerHTML`).
- **Extract trip from message** card: paste a dispatch message → **Extract trip
  details** → JSON response parsed safely → preview (matched driver/vehicle/site
  flags) → **Open in New Trip** pre-fills `TripFormModal` via its optional
  `prefill` prop; nothing is saved until the dispatcher reviews and saves.
  Unmatched driver/vehicle names are appended to notes instead of invented IDs.
- `TripFormModal` accepts optional `prefill?: TripPrefill | null` (validated
  against existing drivers/vehicles/sites, only used when creating a new trip).
- `public/sw.js` bypasses `/gemini-api/*` so the offline cache never serves or
  caches API calls. Daily `PrintSheet` is skipped on the assistant page.

#### Verification (fourth wave)

- `npm run build` and `npm run lint` pass with zero errors and zero warnings.
- Legacy syntax scan remains clean.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server at http://localhost:5173 |
| `npm run build` | `tsc -b && vite build` (must pass cleanly) |
| `npm run typecheck` | `tsc -b` only |
| `npm run lint` | `oxlint` (must pass with no warnings) |
| `npm run preview` | Serve the production build locally |
| `start-app.bat` | Windows one-click dev launcher (portable Node at `C:\Users\hp\tools\node-v26.15.1-win-x64`, runs `npm.cmd run dev`, pauses on error) |

## Before finishing any change

1. `npm run build` and `npm run lint` pass with zero errors/warnings.
2. Check both desktop (sidebar, tables) and mobile (<640px, cards, sticky header)
   layouts; no horizontal overflow at 390px width.
3. No deprecated/legacy syntax was introduced (search for `forwardRef`,
   `bg-gradient-to-`, `outline-none`, `tailwind.config`, `postcss.config`).
4. If you added a package, it was installed `@latest`, its version is recorded
   above, and it is actually used.
5. For backup/import/copy/shortcut changes, exercise the flows end-to-end:
   backup export → invalid JSON rejected (data unchanged) → valid restore with
   confirmation; CSV template → preview (valid/invalid/duplicate reasons) →
   confirm; handover copy plus clipboard-failure fallback; quick New trip and
   `N` shortcut guard while typing.
6. Second-wave upgrade items 1–11 are all verified and passing.
7. For AI Assistant changes, never expose the Gemini key client-side (no
   `VITE_` variable, no hardcoded key, no key in localStorage/backups); keep
   model replies rendered as plain text and keep trip extraction non-saving
   until the user confirms the New Trip form.
