import { Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useUnsavedChanges } from '../lib/useUnsavedChanges'
import type { RouteTemplate, VehicleType } from '../types'
import { VEHICLE_TYPES } from '../types'
import {
  addRouteTemplate,
  deleteRouteTemplate,
  updateRouteTemplate,
} from '../lib/store'
import { isValidTime } from '../lib/trips'
import { Field, FormAlert, Input, Select, Textarea } from './Form'
import { Badge, Button, ConfirmDialog, Modal } from './ui'

type TemplateErrors = Partial<
  Record<'name' | 'from' | 'to' | 'startTime' | 'endTime' | 'general', string>
>

const EMPTY_FORM = {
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
  const initialForm = useMemo(() => ({ ...EMPTY_FORM }), [EMPTY_FORM])

  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState<TemplateErrors>({})
  const [deleting, setDeleting] = useState<RouteTemplate | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Unsaved changes tracking
  const { isDirty, reset } = useUnsavedChanges(initialForm, form)

  const handleClose = () => {
    if (isDirty) {
      const keep = window.confirm(
        'You have unsaved changes. Discard them and close?',
      )
      if (keep) {
        reset()
        onClose()
      }
      return
    }
    onClose()
  }

  const handleSaveTemplate = () => {
    // Save current route as a template
    const { from, to, startTime, endTime, vehicleType, notes } = form
    const templateInput: RouteTemplateInput = {
      name: `${from} to ${to}`,
      from,
      to,
      defaultStartTime: startTime,
      defaultEndTime: endTime,
      vehicleType,
      notes,
    }
    addRouteTemplate(templateInput)
  }

  const handleDeleteTemplate = (id: string) => {
    deleteRouteTemplate(id)
  }

  const handleUpdateTemplate = (id: string, updated: Partial<RouteTemplate>) => {
    updateRouteTemplate(id, updated)
  }

  return (
    <>
      <Modal
        open
        onClose={handleClose}
        title="Route Templates Manager"
        description="Save and manage route templates for quick trip creation."
        footer={
          <>
            <Button variant="secondary" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" form="template-form">
              Save template
            </Button>
          </>
        }
      >
        <form id="template-form" noValidate>
          {errors.general && <FormAlert message={errors.general} />}
          <div className="grid gap-4 sm:grid-cols-6">
            <Field
              label="Name"
              htmlFor="template-name"
              required
              error={errors.name}
            >
              <Input
                id="template-name"
                value={form.name}
                onChange={(event) => setForm((previous) => ({ ...previous, name: event.target.value }))}
                placeholder="e.g. Depot to City Center"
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
                onChange={(event) => setForm((previous) => ({ ...previous, from: event.target.value }))}
                placeholder="e.g. North Terminal"
              />
            </Field>

            <Field
              label="To"
              htmlFor="template-to"
              required
              error={errors.to}
            >
              <Input
                id="template-to"
                value={form.to}
                onChange={(event) => setForm((previous) => ({ ...previous, to: event.target.value }))}
                placeholder="e.g. South Station"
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
                onChange={(event) => setForm((previous) => ({ ...previous, startTime: event.target.value }))}
              />
            </Field>

            <Field
              label="Default end time"
              htmlFor="template-end-time"
              error={errors.endTime}
            >
              <Input
                id="template-end-time"
                type="time"
                value={form.endTime}
                onChange={(event) => setForm((previous) => ({ ...previous, endTime: event.target.value }))}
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
                onChange={(event) => setForm((previous) => ({ ...previous, vehicleType: event.target.value as VehicleType }))}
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
              hint="Optional"
            >
              <Textarea
                id="template-notes"
                value={form.notes}
                onChange={(event) => setForm((previous) => ({ ...previous, notes: event.target.value }))}
                rows={3}
                placeholder="Optional — route notes, special instructions..."
              />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={false}
        title="Discard changes?"
        message="You have unsaved changes. Discard them?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        tone="secondary"
        onConfirm={() => {
          reset()
        }}
        onCancel={() => {}}
      />
    </>
  )
}
