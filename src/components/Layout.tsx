import {
  BarChart3,
  Bus,
  CalendarClock,
  CircleAlert,
  ClipboardList,
  Database,
  Download,
  FileJson,
  HardDriveDownload,
  LayoutDashboard,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Upload,
  type LucideIcon,
} from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react'
import {
  downloadBackup,
  formatBackupTimestamp,
  markBackupExported,
  parseBackup,
  useBackupMeta,
} from '../lib/backup'
import { cx } from '../lib/cx'
import { pluralize } from '../lib/insights'
import {
  replaceAppData,
  resetDemoData,
  useAppData,
} from '../lib/store'
import type { AppData, Page } from '../types'
import { Badge, Button, ConfirmDialog, Modal } from './ui'

interface NavItem {
  id: Page
  label: string
  shortLabel: string
  icon: LucideIcon
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'dispatch',
    label: 'Dispatch Board',
    shortLabel: 'Dispatch',
    icon: CalendarClock,
  },
  {
    id: 'fleet',
    label: 'Fleet & Drivers',
    shortLabel: 'Fleet',
    icon: Bus,
  },
  {
    id: 'incidents',
    label: 'Incidents & Handover',
    shortLabel: 'Incidents',
    icon: ClipboardList,
  },
  {
    id: 'reports',
    label: 'Reports',
    shortLabel: 'Reports',
    icon: BarChart3,
  },
  {
    id: 'assistant',
    label: 'AI Assistant',
    shortLabel: 'AI',
    icon: Sparkles,
  },
]

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-950/50">
        <Bus className="size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[15px] leading-tight font-bold tracking-tight text-white">
          Transport Assistant
        </p>
        <p className="mt-0.5 truncate text-xs text-brand-200/70">
          Northline Transit · demo
        </p>
      </div>
    </div>
  )
}

interface PendingBackup {
  fileName: string
  exportedAt: string
  data: AppData
}

interface LayoutProps {
  page: Page
  onNavigate: (page: Page) => void
  onNewTrip: () => void
  onOpenSearch: () => void
  children: ReactNode
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function Layout({
  page,
  onNavigate,
  onNewTrip,
  onOpenSearch,
  children,
}: LayoutProps) {
  const data = useAppData()
  const backupMeta = useBackupMeta()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [confirmReset, setConfirmReset] = useState(false)
  const [pendingBackup, setPendingBackup] = useState<PendingBackup | null>(null)
  const [backupError, setBackupError] = useState<string | null>(null)
  const [backupNotice, setBackupNotice] = useState<string | null>(null)
  const [justExported, setJustExported] = useState(false)
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      // Keep the event so the "Install app" button can trigger it later.
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }
    const handleInstalled = () => setInstallPrompt(null)
    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  const handleInstall = async () => {
    if (!installPrompt) return
    const promptEvent = installPrompt
    setInstallPrompt(null)
    await promptEvent.prompt()
    await promptEvent.userChoice
  }

  useEffect(() => {
    if (!justExported) return
    const timer = window.setTimeout(() => setJustExported(false), 2400)
    return () => window.clearTimeout(timer)
  }, [justExported])

  useEffect(() => {
    if (!backupNotice) return
    const timer = window.setTimeout(() => setBackupNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [backupNotice])

  const handleReset = () => {
    resetDemoData()
    setConfirmReset(false)
  }

  const handleExport = () => {
    const filename = downloadBackup(data)
    markBackupExported()
    setJustExported(true)
    setBackupNotice(`Backup saved as ${filename}.`)
  }

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // Reset the input so picking the same file again still triggers change.
    event.target.value = ''
    if (!file) return

    if (file.size > 10 * 1024 * 1024) {
      setBackupError(
        'That file is larger than 10 MB, so it does not look like a Transport Assistant backup. Your current data was not changed.',
      )
      return
    }

    let text: string
    try {
      text = await file.text()
    } catch {
      setBackupError(
        'The file could not be read. Choose a JSON backup exported from Transport Assistant. Your current data was not changed.',
      )
      return
    }

    const result = parseBackup(text)
    if (!result.ok) {
      setBackupError(`${result.error} Your current data was not changed.`)
      return
    }

    setPendingBackup({
      fileName: file.name,
      exportedAt: result.exportedAt,
      data: result.data,
    })
  }

  const confirmRestore = () => {
    if (!pendingBackup) return
    replaceAppData(pendingBackup.data)
    const counts = `${pluralize(pendingBackup.data.trips.length, 'trip')}, ${pluralize(pendingBackup.data.vehicles.length, 'vehicle')}, ${pluralize(pendingBackup.data.drivers.length, 'driver')}, ${pluralize(pendingBackup.data.incidents.length, 'incident')}, ${pluralize(pendingBackup.data.expenses.length, 'expense')}, ${pluralize(pendingBackup.data.sites.length, 'site')} and ${pluralize(pendingBackup.data.handovers.length, 'handover note')}`
    setPendingBackup(null)
    setBackupNotice(`Backup restored: ${counts}.`)
  }

  const backupStatus = backupMeta
    ? `Last backup: ${formatBackupTimestamp(backupMeta.lastBackupAt)}`
    : 'No backup exported yet'

  return (
    <div className="app-shell min-h-dvh bg-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-700 focus:shadow-pop"
      >
        Skip to main content
      </a>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Choose backup JSON file"
        onChange={(event) => {
          void handleImportFile(event)
        }}
      />

      {/* ---------------------------------------------------- Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-hidden bg-brand-950 lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-20 size-72 rounded-full bg-brand-600/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 bottom-10 size-64 rounded-full bg-brand-500/15 blur-3xl"
        />
        <div className="scroll-slim relative flex h-full flex-col overflow-y-auto px-4 py-6">
          <div className="px-2">
            <Brand />
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            title="Search everything (Ctrl+K)"
            className="mt-6 flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left text-sm font-medium text-brand-100/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Search className="size-4 shrink-0 text-brand-200/70" aria-hidden="true" />
            <span className="flex-1 truncate">Quick search</span>
            <kbd className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] leading-none font-bold text-brand-100/70">
              Ctrl K
            </kbd>
          </button>

          <p className="mt-6 mb-2 px-3 text-[11px] font-semibold tracking-[0.14em] text-brand-200/55 uppercase">
            Workspace
          </p>
          <nav aria-label="Primary" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = page === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cx(
                    'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors',
                    active
                      ? 'bg-white/10 text-white shadow-xs'
                      : 'text-brand-100/70 hover:bg-white/5 hover:text-white',
                  )}
                >
                  <item.icon
                    aria-hidden="true"
                    className={cx(
                      'size-4.5 shrink-0 transition-colors',
                      active
                        ? 'text-brand-300'
                        : 'text-brand-200/55 group-hover:text-brand-200',
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="ml-auto size-1.5 rounded-full bg-brand-300"
                    />
                  )}
                </button>
              )
            })}
          </nav>

          <div className="mt-auto space-y-3 pt-6">
            <button
              type="button"
              onClick={onNewTrip}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand-500 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-400"
            >
              <Plus className="size-4" aria-hidden="true" />
              New trip
              <kbd className="ml-1 rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] leading-none font-bold">
                N
              </kbd>
            </button>

            {installPrompt && (
              <button
                type="button"
                onClick={() => void handleInstall()}
                title="Install Transport Assistant as an app"
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <Smartphone className="size-4" aria-hidden="true" />
                Install app
              </button>
            )}

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Database className="size-4 text-brand-300" aria-hidden="true" />
                Stored on this device
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-brand-100/60">
                Changes are saved in this browser&apos;s localStorage. Nothing
                leaves your device.
              </p>

              <div
                className={cx(
                  'mt-3 flex items-start gap-2 rounded-lg px-2.5 py-2 text-[11px] leading-snug',
                  backupMeta
                    ? 'bg-white/5 text-brand-100/70'
                    : 'bg-amber-400/10 text-amber-200',
                )}
              >
                {backupMeta ? (
                  <HardDriveDownload
                    className="mt-0.5 size-3.5 shrink-0 text-brand-300"
                    aria-hidden="true"
                  />
                ) : (
                  <ShieldAlert
                    className="mt-0.5 size-3.5 shrink-0 text-amber-300"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {backupStatus}
                  {!backupMeta && (
                    <span className="mt-0.5 block text-amber-200/70">
                      Export a JSON copy to keep your data safe.
                    </span>
                  )}
                </span>
              </div>

              <div className="mt-3 grid gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-white/10 text-xs font-semibold text-white transition-colors hover:bg-white/15"
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  {justExported ? 'Backup exported' : 'Export backup (JSON)'}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <Upload className="size-3.5" aria-hidden="true" />
                  Import backup (JSON)
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Reset demo data
                </button>
                {/* Auto-save status indicator */}
                <div
                  className={cx(
                    'mt-2 rounded-xl border px-3 py-2 text-[10px] font-medium transition-colors',
                    data.saveStatus === 'saved' && 'bg-green-100 text-green-800',
                    data.saveStatus === 'saving' && 'bg-amber-100 text-amber-800',
                    data.saveStatus === 'error' && 'bg-red-100 text-red-800',
                  )}
                >
                  <span className="mr-1 text-[11px] font-normal">
                    {data.saveStatus === 'saved'
                      ? `Saved • ${data.lastSaveTimestamp
                          ? new Date(data.lastSaveTimestamp).toLocaleTimeString('en-GB', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}`
                      : data.saveStatus === 'saving'
                        ? 'Saving…'
                        : 'Error saving'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* ----------------------------------------------------- Mobile header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-brand-500 to-brand-700 text-white shadow-xs">
              <Bus className="size-4.5" aria-hidden="true" />
            </div>
            <p className="truncate text-sm font-bold tracking-tight text-slate-900">
              Transport Assistant
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Quick search"
              title="Quick search (Ctrl+K)"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Search className="size-4.5" aria-hidden="true" />
            </button>
            {installPrompt && (
              <button
                type="button"
                onClick={() => void handleInstall()}
                aria-label="Install app"
                title="Install app"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-brand-700 transition-colors hover:bg-brand-50"
              >
                <Smartphone className="size-4.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onNewTrip}
              aria-label="New trip"
              title="New trip (keyboard shortcut: N)"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-brand-700 transition-colors hover:bg-brand-50"
            >
              <Plus className="size-4.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleExport}
              aria-label="Export backup (JSON)"
              title="Export backup (JSON)"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Download className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Import backup (JSON)"
              title="Import backup (JSON)"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Upload className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              aria-label="Reset demo data"
              title="Reset demo data"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <nav
          aria-label="Primary"
          className="scroll-slim flex gap-1.5 overflow-x-auto px-3 pb-2.5"
        >
          {NAV_ITEMS.map((item) => {
            const active = page === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:gap-2 sm:px-3.5',
                  active
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900',
                )}
              >
                <item.icon className="size-3.5" aria-hidden="true" />
                {item.shortLabel}
              </button>
            )
          })}
        </nav>
        <p
          className={cx(
            'flex items-center gap-1.5 border-t px-4 py-1.5 text-[11px] leading-snug',
            backupMeta
              ? 'border-slate-100 bg-slate-50/70 text-slate-500'
              : 'border-amber-100 bg-amber-50/70 text-amber-800',
          )}
        >
          {backupMeta ? (
            <HardDriveDownload
              className="size-3.5 shrink-0 text-slate-400"
              aria-hidden="true"
            />
          ) : (
            <ShieldAlert
              className="size-3.5 shrink-0 text-amber-600"
              aria-hidden="true"
            />
          )}
          <span className="truncate">
            {backupMeta
              ? backupStatus
              : 'No backup exported yet — tap the download icon to save a JSON copy.'}
          </span>
          {/* Auto-save status */}
          <span className="ml-2 text-[10px] font-medium whitespace-nowrap">
            {data.saveStatus === 'saved'
              ? `Saved • ${data.lastSaveTimestamp
                  ? new Date(data.lastSaveTimestamp).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '—'}`
              : data.saveStatus === 'saving'
                ? 'Saving…'
                : 'Error saving'}
          </span>
        </p>
      </header>

      {/* ----------------------------------------------------------- Content */}
      <div className="lg:pl-64">
        <main
          id="main-content"
          className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          <div key={page} className="animate-fade-in">
            {children}
          </div>
        </main>
      </div>

      {backupNotice && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-medium text-emerald-800 shadow-pop"
        >
          <Download className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{backupNotice}</span>
          <button
            type="button"
            onClick={() => setBackupNotice(null)}
            className="ml-auto shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            Dismiss
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmReset}
        title="Reset demo data?"
        message="This replaces all trips, vehicles, drivers, incidents, handover notes, route templates, fuel logs, maintenance items, expenses, sites and the routine checklist with a fresh demo dataset dated today. Your current changes will be lost."
        confirmLabel="Reset data"
        onConfirm={handleReset}
        onCancel={() => setConfirmReset(false)}
      />

      {/* ------------------------------------------------- Import error dialog */}
      <Modal
        open={backupError !== null}
        onClose={() => setBackupError(null)}
        size="sm"
        title="Backup not imported"
        description="Nothing was changed — your current data is safe."
        footer={
          <Button onClick={() => setBackupError(null)}>Close</Button>
        }
      >
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 text-xs leading-relaxed break-words">
            {backupError}
          </p>
        </div>
      </Modal>

      {/* ---------------------------------------------- Restore confirmation */}
      <Modal
        open={pendingBackup !== null}
        onClose={() => setPendingBackup(null)}
        size="sm"
        title="Restore this backup?"
        description="Compare what is in the file before replacing the data on this device."
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingBackup(null)}>
              Cancel
            </Button>
            <Button onClick={confirmRestore}>
              <Upload className="size-4" aria-hidden="true" />
              Restore backup
            </Button>
          </>
        }
      >
        {pendingBackup && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
              <FileJson
                className="mt-0.5 size-4 shrink-0 text-brand-600"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-800">
                  {pendingBackup.fileName}
                </p>
                <p className="mt-0.5">
                  Exported {formatBackupTimestamp(pendingBackup.exportedAt)}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Records to restore
              </p>
              <ul className="mt-2 grid grid-cols-2 gap-2 text-sm">
                <RestoreCount
                  label="Trips"
                  value={pendingBackup.data.trips.length}
                />
                <RestoreCount
                  label="Vehicles"
                  value={pendingBackup.data.vehicles.length}
                />
                <RestoreCount
                  label="Drivers"
                  value={pendingBackup.data.drivers.length}
                />
                <RestoreCount
                  label="Incidents"
                  value={pendingBackup.data.incidents.length}
                />
                <RestoreCount
                  label="Handover notes"
                  value={pendingBackup.data.handovers.length}
                />
                <RestoreCount
                  label="Route templates"
                  value={pendingBackup.data.routeTemplates.length}
                />
                <RestoreCount
                  label="Fuel logs"
                  value={pendingBackup.data.fuelLogs.length}
                />
                <RestoreCount
                  label="Maintenance"
                  value={pendingBackup.data.maintenanceItems.length}
                />
                <RestoreCount
                  label="Expenses"
                  value={pendingBackup.data.expenses.length}
                />
                <RestoreCount
                  label="Sites"
                  value={pendingBackup.data.sites.length}
                />
                <RestoreCount
                  label="Routine tasks"
                  value={pendingBackup.data.routineTasks.length}
                />
                <RestoreCount
                  label="Current trips"
                  value={data.trips.length}
                  tone="slate"
                />
              </ul>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
              <ShieldAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Restoring replaces every trip, vehicle, driver, incident,
                handover note, route template, fuel log, maintenance item,
                expense, site and routine checklist currently on this device
                with the contents of this backup. This cannot be undone.
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

function RestoreCount({
  label,
  value,
  tone = 'brand',
}: {
  label: string
  value: number
  tone?: 'brand' | 'slate'
}) {
  return (
    <li
      className={cx(
        'flex items-center justify-between gap-2 rounded-xl border px-3 py-2',
        tone === 'brand'
          ? 'border-brand-100 bg-brand-50/60'
          : 'border-slate-200 bg-white',
      )}
    >
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <Badge tone={tone === 'brand' ? 'blue' : 'slate'}>{value}</Badge>
    </li>
  )
}
