import {
  Check,
  CircleCheck,
  Download,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { downloadCsv, type CsvColumn } from '../lib/csv'
import { todayISO } from '../lib/date'
import { pluralize } from '../lib/insights'
import {
  addSite,
  deleteSite,
  updateSite,
  useAppData,
  type SiteInput,
} from '../lib/store'
import { useUnsavedChanges } from '../lib/useUnsavedChanges'
import type { Site } from '../types'
import { Field, FormAlert, Input, Textarea } from './Form'
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
} from './ui'

const SITE_CSV_COLUMNS: CsvColumn<Site>[] = [
  { header: 'Site / Customer', value: (site) => site.name },
  { header: 'Address / City', value: (site) => site.address },
  { header: 'Contact name', value: (site) => site.contactName },
  { header: 'Contact phone', value: (site) => site.contactPhone },
  { header: 'Gate / delivery instructions', value: (site) => site.instructions },
  { header: 'Notes', value: (site) => site.notes },
]

type SiteErrors = Partial<Record<'name' | 'general', string>>

export function SitesManager({ query }: { query: string }) {
  const data = useAppData()
  const [form, setForm] = useState<{ site: Site | null } | null>(null)
  const [deleting, setDeleting] = useState<Site | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const needle = query.trim().toLowerCase()

  const visibleSites = useMemo(() => {
    return data.sites
      .filter((site) => {
        if (!needle) return true
        return [
          site.name,
          site.address,
          site.contactName,
          site.contactPhone,
          site.instructions,
          site.notes,
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle)
      })
      .toSorted((a, b) => a.name.localeCompare(b.name))
  }, [data.sites, needle])

  const linkedTripCount = useMemo(() => {
    const counts = new Map<string, number>()
    for (const trip of data.trips) {
      if (!trip.siteId) continue
      counts.set(trip.siteId, (counts.get(trip.siteId) ?? 0) + 1)
    }
    return counts
  }, [data.trips])

  const handleExport = () => {
    downloadCsv(
      `sites-${todayISO()}`,
      SITE_CSV_COLUMNS,
      visibleSites,
    )
    setNotice(`Exported ${pluralize(visibleSites.length, 'site')} to CSV.`)
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteSite(deleting.id)
    setDeleting(null)
    setNotice('Site removed from the directory.')
  }

  return (
    <>
      <div role="tabpanel" aria-label="Customer & sites directory">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">
            Showing{' '}
            <span className="font-semibold text-slate-700 tabular-nums">
              {visibleSites.length}
            </span>{' '}
            of{' '}
            <span className="font-semibold text-slate-700 tabular-nums">
              {data.sites.length}
            </span>{' '}
            {data.sites.length === 1 ? 'site' : 'sites'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={handleExport}
              disabled={visibleSites.length === 0}
              title={`Download the ${visibleSites.length} site${visibleSites.length === 1 ? '' : 's'} currently shown as a CSV file`}
            >
              <Download className="size-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button onClick={() => setForm({ site: null })}>
              <Plus className="size-4" aria-hidden="true" />
              Add site
            </Button>
          </div>
        </div>

        {notice && (
          <p
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800"
          >
            <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
            {notice}
          </p>
        )}

        {visibleSites.length === 0 ? (
          <Card>
            {data.sites.length === 0 ? (
              <EmptyState
                icon={<MapPin className="size-5" aria-hidden="true" />}
                title="No saved sites yet"
                description="Save customer sites, terminals and delivery addresses so trips can be prefilled with contact details and gate instructions."
                action={
                  <Button onClick={() => setForm({ site: null })}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add site
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Search className="size-5" aria-hidden="true" />}
                title="No sites match your search"
                description="Try a site name, city, contact or phone number."
              />
            )}
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleSites.map((site) => {
              const tripCount = linkedTripCount.get(site.id) ?? 0
              return (
                <li
                  key={site.id}
                  className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <MapPin className="size-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {site.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {site.address || 'No address saved'}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${site.name}`}
                        title="Edit site"
                        onClick={() => setForm({ site })}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${site.name}`}
                        title="Delete site"
                        className="text-slate-500 hover:bg-red-50 hover:text-red-600"
                        onClick={() => setDeleting(site)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  {(site.contactName || site.contactPhone) && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <Phone className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      {site.contactName}
                      {site.contactName && site.contactPhone ? ' · ' : ''}
                      {site.contactPhone}
                    </p>
                  )}

                  {site.instructions && (
                    <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                      <p className="font-semibold text-slate-700">
                        Gate / delivery instructions
                      </p>
                      <p className="mt-1 whitespace-pre-line">
                        {site.instructions}
                      </p>
                    </div>
                  )}

                  {site.notes && (
                    <p className="mt-3 text-xs leading-relaxed text-slate-500">
                      {site.notes}
                    </p>
                  )}

                  <p className="mt-auto pt-3 text-[11px] text-slate-400">
                    {tripCount === 0
                      ? 'Not linked to any trip yet'
                      : `Linked to ${pluralize(tripCount, 'trip')}`}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {form && (
        <SiteFormModal
          site={form.site}
          onClose={() => setForm(null)}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? 'site'}?`}
        message={
          deleting
            ? `${deleting.name} will be removed from the directory. ${
                (linkedTripCount.get(deleting.id) ?? 0) > 0
                  ? `${pluralize(linkedTripCount.get(deleting.id) ?? 0, 'trip')} linked to it will keep their route text but lose the site link. `
                  : ''
              }This cannot be undone.`
            : ''
        }
        confirmLabel="Delete site"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}

/* --------------------------------------------------------------- Site modal */

function SiteFormModal({
  site,
  onClose,
}: {
  site: Site | null
  onClose: () => void
}) {
  const isEdit = site !== null

  const initialForm = useMemo<SiteInput>(
    () => ({
      name: site?.name ?? '',
      address: site?.address ?? '',
      contactName: site?.contactName ?? '',
      contactPhone: site?.contactPhone ?? '',
      instructions: site?.instructions ?? '',
      notes: site?.notes ?? '',
    }),
    [site],
  )

  const [form, setForm] = useState<SiteInput>(() => ({ ...initialForm }))
  const [errors, setErrors] = useState<SiteErrors>({})

  const { isDirty, confirmDiscard, reset } = useUnsavedChanges(
    initialForm,
    form,
  )

  const setField = <K extends keyof SiteInput>(
    key: K,
    value: SiteInput[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => {
      if (key in previous) {
        const next = { ...previous }
        delete next[key as keyof SiteErrors]
        return next
      }
      return previous
    })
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

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: SiteErrors = {}
    const name = form.name.trim()
    if (!name) nextErrors.name = 'Site or customer name is required.'

    if (Object.keys(nextErrors).length > 0) {
      setErrors({
        ...nextErrors,
        general: 'Please fix the highlighted fields and try again.',
      })
      return
    }

    const payload: SiteInput = {
      name,
      address: form.address.trim(),
      contactName: form.contactName.trim(),
      contactPhone: form.contactPhone.trim(),
      instructions: form.instructions.trim(),
      notes: form.notes.trim(),
    }
    if (site) updateSite(site.id, payload)
    else addSite(payload)
    onClose()
    reset()
  }

  return (
    <Modal
      open
      onClose={handleClose}
      title={isEdit ? 'Edit site' : 'Add site'}
      description={
        isEdit
          ? 'Update the contact details and delivery instructions for this site.'
          : 'Save a customer site, terminal or delivery address for reuse on trips.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" form="site-form">
            {isEdit ? (
              <>
                <Check className="size-4" aria-hidden="true" />
                Save changes
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden="true" />
                Add site
              </>
            )}
          </Button>
        </>
      }
    >
      <form id="site-form" noValidate onSubmit={handleSubmit}>
        {errors.general && <FormAlert message={errors.general} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Site / Customer name"
            htmlFor="site-name"
            required
            error={errors.name}
            className="sm:col-span-2"
          >
            <Input
              id="site-name"
              value={form.name}
              onChange={(event) => setField('name', event.target.value)}
              placeholder="e.g. Airport Terminal 2"
              autoComplete="off"
              aria-invalid={errors.name ? true : undefined}
            />
          </Field>

          <Field
            label="Address / City"
            htmlFor="site-address"
            hint="Optional"
            className="sm:col-span-2"
          >
            <Input
              id="site-address"
              value={form.address}
              onChange={(event) => setField('address', event.target.value)}
              placeholder="Street, building or terminal"
              autoComplete="off"
            />
          </Field>

          <Field label="Contact name" htmlFor="site-contact" hint="Optional">
            <Input
              id="site-contact"
              value={form.contactName}
              onChange={(event) => setField('contactName', event.target.value)}
              placeholder="e.g. Dispatch desk"
              autoComplete="off"
            />
          </Field>

          <Field label="Contact phone" htmlFor="site-phone" hint="Optional">
            <Input
              id="site-phone"
              value={form.contactPhone}
              onChange={(event) => setField('contactPhone', event.target.value)}
              placeholder="e.g. +1 (555) 014-2000"
              autoComplete="off"
            />
          </Field>

          <Field
            label="Gate / delivery instructions"
            htmlFor="site-instructions"
            hint="Optional — shown on dispatch messages"
            className="sm:col-span-2"
          >
            <Textarea
              id="site-instructions"
              value={form.instructions}
              onChange={(event) => setField('instructions', event.target.value)}
              rows={3}
              placeholder="Bay numbers, gate codes, check-in steps…"
            />
          </Field>

          <Field
            label="Notes"
            htmlFor="site-notes"
            hint="Optional"
            className="sm:col-span-2"
          >
            <Textarea
              id="site-notes"
              value={form.notes}
              onChange={(event) => setField('notes', event.target.value)}
              rows={2}
              placeholder="Anything else the team should know about this site"
            />
          </Field>
        </div>
      </form>
    </Modal>
  )
}
