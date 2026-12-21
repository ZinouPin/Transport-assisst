import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { cx } from '../lib/cx'
import {
  addRouteTemplate,
  deleteRouteTemplate,
  updateRouteTemplate,
  type RouteTemplateInput,
} from '../lib/store'
import { isValidTime } from '../lib/trips'
import { useUnsavedChanges } from '../lib/useUnsavedChanges'
import type { RouteTemplate, VehicleType } from '../types'
import { VEHICLE_TYPES } from '../types'
import { Field, FormAlert, Input, Select, Textarea } from './Form'
import { Badge, Button, ConfirmDialog, Modal } from './ui'

type TemplateErrors = Partial<
  Record<'name' | 'from' | 'to' | 'startTime' | 'endTime' | 'general', string>
>

const EMPTY_FORM: RouteTemplateInput = {
  name: '',
  from: '',
  to: '',
  startTime: '08:00',
  endTime: '',
  vehicleType: 'City Bus' as VehicleType,
  notes: '',
}

export function RouteTemplatesModal({
  templates,
  onClose,
}: {
  templates: readonly RouteTemplate[]
  onClose: () => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<RouteTemplateInput>(() => ({
    ...EMPTY_FORM,
  }))
  const [errors, setErrors] = useState<TemplateErrors>({})
  const [deleting, setDeleting] = useState<RouteTemplate | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Baseline snapshot: EMPTY_FORM for a new template, or the saved template
  // currently being edited. Never derived from `form`, so typing stays dirty.
  const initialForm = useMemo<RouteTemplateInput>(() => {
    const template = editingId
      ? templates.find((entry) => entry.id === editingId)
      : undefined
    if (!template) return { ...EMPTY_FORM }
    return {
      name: template.name,
      from: template.from,
      to: template.to,
      startTime: template.startTime,
      endTime: template.endTime,
      vehicleType: template.vehicleType,
      notes: template.notes,
    }
  }, [editingId, templates])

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

  const setField = <K extends keyof RouteTemplateInput>(
    key: K,
    value: RouteTemplateInput[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setNotice(null)
    setErrors((previous) => {
      if (key in previous) {
        const next = { ...previous }
        delete next[key as keyof TemplateErrors]
        return next
      }
      return previous
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setForm({ ...EMPTY_FORM })
    setErrors({})
  }

  const startEdit = (template: RouteTemplate) => {
    setEditingId(template.id)
    setForm({
      name: template.name,
      from: template.from,
      to: template.to,
      startTime: template.startTime,
      endTime: template.endTime,
      vehicleType: template.vehicleType,
      notes: template.notes,
    })
    setErrors({})
    setNotice(null)
  }

  const handleSaveTemplate = (payload: RouteTemplateInput) => {
    addRouteTemplate(payload)
    setNotice('Route template saved.')
  }

  const handleUpdateTemplate = (id: string, payload: RouteTemplateInput) => {
    updateRouteTemplate(id, payload)
    setNotice('Route template updated.')
  }

  const handleDeleteTemplate = (id: string) => {
    deleteRouteTemplate(id)
    if (editingId === id) {
      setEditingId(null)
      setForm({ ...EMPTY_FORM })
      setErrors({})
    }
    setNotice('Route template deleted.')
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: TemplateErrors = {}
    const name = form.name.trim()
    const from = form.from.trim()
    const to = form.to.trim()

    if (!name) nextErrors.name = 'Template name is required.'
    if (!from) nextErrors.from = 'Origin is required.'
    if (!to) nextErrors.to = 'Destination is required.'

    if (!form.startTime) {
      nextErrors.startTime = 'Start time is required.'
    } else if (!isValidTime(form.startTime)) {
      nextErrors.startTime = 'Enter a valid time (HH:MM).'
    }

    if (form.endTime) {
      if (!isValidTime(form.endTime)) {
        nextErrors.endTime = 'Enter a valid time (HH:MM).'
      } else if (isValidTime(form.startTime) && form.endTime <= form.startTime) {
        nextErrors.endTime = 'End time must be after the start time.'
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors({
        ...nextErrors,
        general: 'Please fix the highlighted fields and try again.',
      })
      return
    }

    const payload: RouteTemplateInput = {
      name,
      from,
      to,
      startTime: form.startTime,
      endTime: form.endTime,
      vehicleType: form.vehicleType,
      notes: form.notes.trim(),
    }

    if (editingId) handleUpdateTemplate(editingId, payload)
    else handleSaveTemplate(payload)

    reset()
    setEditingId(null)
    setForm({ ...EMPTY_FORM })
    setErrors({})
  }

  return (
    <>
      <Modal
        open
        onClose={handleClose}
        size="lg"
        title="Route templates"
        description="Save frequent routes and reuse them when creating trips."
        footer={
          <>
            <Button variant="secondary" onClick={handleClose}>
              Close
            </Button>
            <Button type="submit" form="template-form">
              <Plus className="size-4" aria-hidden="true" />
              {editingId ? 'Update template' : 'Save template'}
            </Button>
          </>
        }
      >
        {notice && (
          <p
            role="status"
            className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700"
          >
            {notice}
          </p>
        )}

        <section aria-label="Saved route templates" className="mb-6">
          <h3 className="mb-2 text-sm font-semibold text-slate-900">
            Saved templates
          </h3>
          {templates.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-500">
              No route templates yet. Fill in the form below to create your
              first template.
            </p>
          ) : (
            <ul className="space-y-2">
              {templates.map((template) => {
                const isEditing = editingId === template.id
                return (
                  <li
                    key={template.id}
                    className={cx(
                      'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors',
                      isEditing
                        ? 'border-brand-300 bg-brand-50'
                        : 'border-slate-200 bg-white',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <span className="truncate">{template.name}</span>
                        {isEditing && <Badge tone="blue">Editing</Badge>}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {template.from} → {template.to} · {template.startTime}
                        {template.endTime ? `–${template.endTime}` : ''} ·{' '}
                        {template.vehicleType}
                      </p>
                      {template.notes && (
                        <p className="mt-1 text-xs text-slate-500">
                          {template.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => startEdit(template)}
                        aria-label={`Edit ${template.name}`}
                        title="Edit template"
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setDeleting(template)}
                        aria-label={`Delete ${template.name}`}
                        title="Delete template"
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <form id="template-form" onSubmit={handleSubmit} noValidate>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900">
              {editingId ? 'Edit template' : 'New template'}
            </h3>
            {editingId && (
              <Button variant="ghost" size="sm" onClick={cancelEdit}>
                Cancel edit
              </Button>
            )}
          </div>

          {errors.general && <FormAlert message={errors.general} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Template name"
              htmlFor="template-name"
              required
              error={errors.name}
              className="sm:col-span-2"
            >
              <Input
                id="template-name"
                value={form.name}
                onChange={(event) => setField('name', event.target.value)}
                placeholder="e.g. Depot to City Centre"
                aria-invalid={errors.name ? true : undefined}
              />
            </Field>

            <Field
              label="From"
              htmlFor="template-from"
              required
              error={errors.from}
            >
              <Input
                id="template-from"
                value={form.from}
                onChange={(event) => setField('from', event.target.value)}
                placeholder="e.g. North Terminal"
                aria-invalid={errors.from ? true : undefined}
              />
            </Field>

            <Field label="To" htmlFor="template-to" required error={errors.to}>
              <Input
                id="template-to"
                value={form.to}
                onChange={(event) => setField('to', event.target.value)}
                placeholder="e.g. South Station"
                aria-invalid={errors.to ? true : undefined}
              />
            </Field>

            <Field
              label="Default start time"
              htmlFor="template-start-time"
              required
              error={errors.startTime}
            >
              <Input
                id="template-start-time"
                type="time"
                value={form.startTime}
                onChange={(event) => setField('startTime', event.target.value)}
                aria-invalid={errors.startTime ? true : undefined}
              />
            </Field>

            <Field
              label="Default end time"
              htmlFor="template-end-time"
              hint="Optional — defaults to 2 hours when left blank."
              error={errors.endTime}
            >
              <Input
                id="template-end-time"
                type="time"
                value={form.endTime}
                onChange={(event) => setField('endTime', event.target.value)}
                aria-invalid={errors.endTime ? true : undefined}
              />
            </Field>

            <Field
              label="Vehicle type"
              htmlFor="template-vehicle-type"
              required
            >
              <Select
                id="template-vehicle-type"
                value={form.vehicleType}
                onChange={(event) =>
                  setField('vehicleType', event.target.value as VehicleType)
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
              label="Notes"
              htmlFor="template-notes"
              hint="Optional — route notes, special instructions…"
              className="sm:col-span-2"
            >
              <Textarea
                id="template-notes"
                value={form.notes}
                onChange={(event) => setField('notes', event.target.value)}
                rows={3}
                placeholder="Pickup bay, accessibility notes, toll reminders…"
              />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete route template?"
        message={
          deleting
            ? `Remove “${deleting.name}” from the saved templates? Trips already created from it are not affected.`
            : ''
        }
        confirmLabel="Delete template"
        cancelLabel="Keep template"
        tone="danger"
        onConfirm={() => {
          if (deleting) handleDeleteTemplate(deleting.id)
          setDeleting(null)
        }}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}
