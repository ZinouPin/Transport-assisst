# Transport Assistant

A modern, client-only operations dashboard for a fictional bus and shuttle
operator, **Northline Transit**. It covers day-to-day dispatch work: trip
scheduling, fleet and driver compliance, fuel and maintenance tracking, expense
and site directories, incident logging, shift handovers, monthly analytics,
global quick search, CSV imports and exports, JSON backups, and offline PWA
installation. Everything is saved in the browser (`localStorage`) and starts
from realistic demo data dated relative to today.

## Features

- **Operations dashboard** — today's counts (Scheduled, In Transit, Delayed,
  Completed), today's schedule, and alerts for vehicle/driver documents expiring
  within 30 days, expired documents and unresolved incidents.
- **Quick New trip** — add a trip from anywhere with the **New trip** button
  (Dashboard header, desktop sidebar, mobile header) or the `N` keyboard
  shortcut when you are not typing in a field.
- **Dispatch Board** — add, edit, delete, search and filter trips (Trip ID,
  date/time, from/to route, driver, vehicle, status, notes); change a trip's
  status directly from the board; export the trips currently shown to CSV.
- **Global Quick Search** — press `Ctrl+K` (or `Cmd+K` on macOS) or use the
  **Quick search** button in the sidebar/mobile header to search trips,
  vehicles, drivers, sites, incidents and expenses from one palette. Use
  `↑`/`↓` to move, `Enter` to jump to the matching page, and `Esc` to close.
- **Fleet & Drivers** — manage vehicles (plate, make/model, type, status,
  insurance and inspection expiry) and drivers (name, phone, licence expiry,
  status) with one-click status changes and document-expiry badges. Additional
  tabs cover **Fuel**, **Maintenance**, **Expenses** (tolls, parking, repairs,
  loading, fines, washes with per-vehicle/trip links, filters, totals and CSV
  export) and **Sites** (customer/site directory with address, contact, gate
  instructions and CSV export).
- **Saved site picker on trips** — choose a saved site/customer in the trip
  form to fill the destination, append contact and gate instructions to notes,
  and include those details in copied dispatch messages.
- **Analytics & Monthly Reports** — pick a month and optional vehicle to see
  KPIs (total trips, on-time rate, delayed count, fuel cost, average L/100 km,
  maintenance & expenses cost), trips-by-status, trips-per-driver and
  fuel/expense-cost-per-vehicle bar charts, plus **Export Monthly CSV** and
  **Print Monthly Report** (A4-friendly print layout).
- **AI Assistant (optional, Google Gemini)** — a grounded helper page with a
  connection badge (`Connected` / `Missing API key` / `Offline`),
  **Refresh models**, a model selector (default `gemini-3.5-flash-lite`, plus
  `gemini-3.8-flash` and compatible models from the API), quick actions
  (**Daily ops briefing**, **Overdue & risk check**, **Polish handover
  summary**, **Cost & fuel insights**), chat with **Stop** / **Clear chat** /
  **Copy response**, and an **Extract trip from message** tool that previews
  parsed trip details and opens them pre-filled in the New Trip form (never
  auto-saved). Answers are grounded only in a live snapshot of app data; the
  Gemini API key stays server-side in `.env.local` behind the Vite dev/preview
  proxy. Prompts are sent to Google's servers — do not paste confidential
  secrets.
- **Incidents & Handover** — log delays, breakdowns, accidents and route changes
  with category, severity and resolution status (resolution time is recorded
  automatically); export the incident log to CSV; write daily shift handover
  notes and **Copy handover summary** to build a plain-text report ready for
  WhatsApp or email (with a manual-copy fallback).
- **CSV import with preview** — Dispatch Board (trips) and Fleet & Drivers
  (vehicles, drivers) can import CSV files. Each area offers a blank CSV
  template with the right headers; the preview separates valid rows, invalid
  rows (with clear reasons) and duplicates (existing Trip IDs / vehicle plates
  and repeated rows are skipped). Only valid rows are added when you confirm.
- **JSON backup & restore** — **Export backup (JSON)** downloads the full
  dataset with a schema version; **Import backup (JSON)** validates the file,
  shows the record counts it will restore, and asks for confirmation before
  replacing anything. Bad files never touch existing data. A subtle "Last
  backup" indicator (and a reminder before the first export) lives in the
  sidebar and mobile header.
- **Local persistence** — changes survive reloads and sync across open tabs. Use
  **Reset demo data** in the sidebar/mobile header to restore (or re-date) the
  demo dataset.
- **Installable offline PWA** — the production build ships a web app manifest
  and service worker (`public/manifest.webmanifest`, `public/sw.js`) that cache
  the app shell and static assets, so the app keeps working offline after the
  first load. When the browser offers installation, a subtle **Install app**
  button appears in the sidebar and mobile header. The service worker is
  registered only in production builds (`npm run build` + `npm run preview`);
  `npm run dev` is unaffected.

## Tech stack

React 19 · Vite 8 · TypeScript 7 (strict) · Tailwind CSS v4 (`@tailwindcss/vite`,
CSS-first `@theme` config) · lucide-react · oxlint. Exact versions are recorded
in [AGENTS.md](./AGENTS.md).

## Requirements

- Node.js `^20.19.0` or `>=22.12.0` (developed and verified on Node 26.15.1 LTS)
- npm (verified with npm 11.21.3)

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (default http://localhost:5173).

**Windows launcher:** double-click `start-app.bat` in the project folder. It
prepends the portable Node 26.15.1 install at
`C:\Users\hp\tools\node-v26.15.1-win-x64` to `PATH`, runs `npm.cmd run dev`, and
keeps the window open if the server exits with an error. Edit the `NODE_HOME`
line at the top of the file if Node lives somewhere else.

Other scripts:

```bash
npm run build      # type-check with tsc and build to dist/
npm run preview    # serve the production build locally
npm run lint       # oxlint
npm run typecheck  # tsc -b only
```

## Optional: enable the AI Assistant (Google Gemini)

The AI Assistant is optional — everything else works without it.

1. Create a Gemini API key at <https://aistudio.google.com/apikey>.
2. Copy `.env.example` to `.env.local` and set your key:

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

3. Restart the dev server (`start-app.bat` or `npm.cmd run dev`) so the Vite
   proxy reloads the key. For `npm run preview`, the same server-side proxy is
   used.

`.env.local` is gitignored. The key is read server-side by `vite.config.ts`
and injected as the `x-goog-api-key` header on `/gemini-api` proxy requests —
it is never exposed to the browser bundle or stored in `localStorage`. The AI
Assistant page shows **Missing API key** when the key is absent or rejected and
**Offline** when the proxy/network is unreachable.

## Demo data & storage

- Demo data is seeded on first visit from `src/data/seed.ts` (8 vehicles,
  8 drivers, 11 trips, 6 incidents, 3 handover notes, 3 route templates,
  10 fuel logs, 6 maintenance items, 6 routine tasks, 8 expenses, 5 sites)
  with dates relative to the day you first open the app.
- State is persisted under the `localStorage` key
  `transport-assistant:data:v1`. Nothing is sent to a server.
- Backup metadata (the last export time only) is stored separately under
  `transport-assistant:backup-meta:v1`, so it never mixes with operational data.
- Non-secret AI preferences (selected model, enabled toggle) are stored under
  `transport-assistant:ai-settings:v1`. They are separate from backups. Chat
  messages are not persisted; they live only in page memory.
- Model availability test results are cached under
  `transport-assistant:ai-model-status:v1` with a timestamp per model.
- Clearing site data, or using **Reset demo data**, restores the original demo
  set anchored to today.
- CSV exports (Dispatch Board and Incident Log) include only the rows currently
  visible after search and filters, and open cleanly in Excel.
- **Backups** download as `transport-assistant-backup-YYYY-MM-DD.json`. The file
  holds the schema version, export timestamp and the full trips, vehicles,
  drivers, incidents, handovers, route templates, fuel logs, maintenance,
  routine tasks, expenses and sites collections. Import validates everything
  before offering to restore, so an invalid or unrelated JSON file is rejected
  without changing your data; older v1 backups without expenses/sites are
  accepted with those collections defaulted to empty.
- **CSV imports** accept UTF-8 CSV (BOM optional) with quoted fields and CRLF or
  LF line endings. Start from the blank template offered in each import modal:
  trips (`Trip ID, Date, Time, From, To, Driver, Vehicle, Status, Notes`),
  vehicles (`Plate, Type, Status, Model, Insurance Expiry, Inspection Expiry`)
  and drivers (`Name, Phone, Licence Expiry, Status`). Dates use `YYYY-MM-DD`,
  times use 24-hour `HH:MM`; leave Trip ID blank for an automatic code and leave
  Driver/Vehicle blank for unassigned. Existing Trip IDs and vehicle plates
  (and repeats inside the same file) are flagged as duplicates and skipped.
- **Copy handover summary** creates a plain-text report with today's shift,
  trip counts, open incidents, documents expiring within 30 days and today's
  handover notes. If clipboard access is blocked, a dialog shows the text
  preselected for manual copying.

## Project structure

```
public/
  manifest.webmanifest   PWA manifest
  sw.js                  offline service worker (production only)
  icons/                 192×192 and 512×512 PWA icons
src/
  App.tsx                page switching, quick New trip modal, N and Ctrl+K shortcuts
  index.css              Tailwind v4 entry + @theme design tokens + print rules
  types.ts               domain models and option lists
  data/seed.ts           date-relative demo dataset
  lib/                   date, CSV parse/export, CSV import validation, backup,
                         handover summary, clipboard, insights, analytics,
                         Gemini client + AI context builder, store, cx
  components/            Layout, shared UI primitives, form controls,
                         TripFormModal, CsvImportModal, ExpensesManager,
                         SitesManager, QuickSearch, ReportPrintSheet
  pages/                 Dashboard, DispatchBoard, FleetDrivers,
                         IncidentsHandover, Reports, AiAssistant
vite.config.ts           Vite plugins + /gemini-api proxy injecting the key
.env.example             Template for .env.local (GEMINI_API_KEY, GEMINI_MODEL)
start-app.bat            Windows launcher (portable Node + npm run dev)
```

See [AGENTS.md](./AGENTS.md) for stack versions, conventions and contribution
rules.
