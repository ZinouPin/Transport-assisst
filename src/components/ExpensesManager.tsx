import {
  Check,
  CircleCheck,
  Download,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { formatCurrency } from '../lib/analytics'
import { cx } from '../lib/cx'
import { downloadCsv, type CsvColumn } from '../lib/csv'
import { formatDate, parseISODate, todayISO } from '../lib/date'
import { indexById, pluralize } from '../lib/insights'
import {
  addExpense,
  deleteExpense,
  updateExpense,
  useAppData,
  type ExpenseInput,
} from '../lib/store'
import { useUnsavedChanges } from '../lib/useUnsavedChanges'
import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseCategory,
  type Trip,
  type Vehicle,
} from '../types'
import { Field, FormAlert, Input, Select, Textarea } from './Form'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
} from './ui'

const CATEGORY_TONE: Record<
  ExpenseCategory,
  'slate' | 'blue' | 'amber' | 'red' | 'violet' | 'teal' | 'green'
> = {
  Toll: 'blue',
  Parking: 'violet',
  Repair: 'amber',
  Loading: 'teal',
  Fine: 'red',
  Wash: 'green',
  Other: 'slate',
}

type ExpenseErrors = Partial<
  Record<'date' | 'category' | 'amount' | 'general', string>
>

function expenseCsvColumns(
  vehiclesById: Map<string, { plate: string; type: string }>,
  tripsById: Map<string, { code: string }>,
): CsvColumn<Expense>[] {
  return [
    { header: 'Date', value: (expense) => expense.date },
    { header: 'Category', value: (expense) => expense.category },
    {
      header: 'Vehicle',
      value: (expense) => {
        const vehicle = vehiclesById.get(expense.vehicleId)
        return vehicle ? `${vehicle.plate} (${vehicle.type})` : 'Unassigned'
      },
    },
    {
      header: 'Trip',
      value: (expense) => tripsById.get(expense.tripId)?.code ?? '',
    },
    { header: 'Amount', value: (expense) => expense.amount.toFixed(2) },
    { header: 'Receipt / Ref #', value: (expense) => expense.reference },
    { header: 'Notes', value: (expense) => expense.notes },
  ]
}

export function ExpensesManager({ query }: { query: string }) {
  const data = useAppData()
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>(
    'all',
  )
  const [vehicleFilter, setVehicleFilter] = useState('all')
  const [form, setForm] = useState<{ expense: Expense | null } | null>(null)
  const [deleting, setDeleting] = useState<Expense | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const vehiclesById = useMemo(
    () => indexById(data.vehicles),
    [data.vehicles],
  )
  const tripsById = useMemo(() => indexById(data.trips), [data.trips])
  const needle = query.trim().toLowerCase()

  const visibleExpenses = useMemo(() => {
    return data.expenses
      .filter((expense) => {
        if (categoryFilter !== 'all' && expense.category !== categoryFilter) {
          return false
        }
        if (vehicleFilter !== 'all' && expense.vehicleId !== vehicleFilter) {
          return false
        }
        if (!needle) return true
        const vehicle = vehiclesById.get(expense.vehicleId)
        const trip = tripsById.get(expense.tripId)
        return [
          expense.date,
          expense.category,
          expense.reference,
          expense.notes,
          expense.amount.toFixed(2),
          vehicle?.plate ?? '',
          vehicle?.type ?? '',
          trip?.code ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle)
      })
      .toSorted(
        (a, b) =>
          b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
      )
  }, [
    data.expenses,
    categoryFilter,
    vehicleFilter,
    needle,
    vehiclesById,
    tripsById,
  ])

  const totalSpend = useMemo(
    () => visibleExpenses.reduce((sum, expense) => sum + expense.amount, 0),
    [visibleExpenses],
  )

  const sortedVehicles = useMemo(
    () => data.vehicles.toSorted((a, b) => a.plate.localeCompare(b.plate)),
    [data.vehicles],
  )

  const handleExport = () => {
    downloadCsv(
      `expenses-${todayISO()}`,
      expenseCsvColumns(vehiclesById, tripsById),
      visibleExpenses,
    )
    setNotice(
      `Exported ${pluralize(visibleExpenses.length, 'expense')} to CSV.`,
    )
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteExpense(deleting.id)
    setDeleting(null)
    setNotice('Expense deleted.')
  }

  return (
    <>
      <div role="tabpanel" aria-label="Expenses & tolls">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-end gap-2">
            <Field
              label="Category"
              htmlFor="expense-category-filter"
              className="w-40"
            >
              <Select
                id="expense-category-filter"
                value={categoryFilter}
                onChange={(event) =>
                  setCategoryFilter(
                    event.target.value as 'all' | ExpenseCategory,
                  )
                }
              >
                <option value="all">All categories</option>
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Vehicle"
              htmlFor="expense-vehicle-filter"
              className="w-48"
            >
              <Select
                id="expense-vehicle-filter"
                value={vehicleFilter}
                onChange={(event) => setVehicleFilter(event.target.value)}
              >
                <option value="all">All vehicles</option>
                {sortedVehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.plate} · {vehicle.type}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={handleExport}
              disabled={visibleExpenses.length === 0}
              title={`Download the ${visibleExpenses.length} expense${visibleExpenses.length === 1 ? '' : 's'} currently shown as a CSV file`}
            >
              <Download className="size-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button onClick={() => setForm({ expense: null })}>
              <Plus className="size-4" aria-hidden="true" />
              Add expense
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

        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Total spend shown
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {formatCurrency(totalSpend)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Records shown
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {visibleExpenses.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              of {pluralize(data.expenses.length, 'expense')}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Categories used
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {new Set(visibleExpenses.map((expense) => expense.category)).size}
            </p>
          </div>
        </div>

        {visibleExpenses.length === 0 ? (
          <Card>
            {data.expenses.length === 0 ? (
              <EmptyState
                icon={<Receipt className="size-5" aria-hidden="true" />}
                title="No expenses recorded yet"
                description="Log tolls, parking, repairs and other road costs to track spend per vehicle and trip."
                action={
                  <Button onClick={() => setForm({ expense: null })}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add expense
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Search className="size-5" aria-hidden="true" />}
                title="No expenses match those filters"
                description="Try a different category, vehicle or search term."
              />
            )}
          </Card>
        ) : (
          <>
            <Card>
              <div className="scroll-slim overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] tracking-wide text-slate-500 uppercase">
                      <th className="px-5 py-3 font-semibold">Date</th>
                      <th className="px-3 py-3 font-semibold">Category</th>
                      <th className="px-3 py-3 font-semibold">Vehicle</th>
                      <th className="px-3 py-3 font-semibold">Trip</th>
                      <th className="px-3 py-3 text-right font-semibold">
                        Amount
                      </th>
                      <th className="px-3 py-3 font-semibold">Receipt / Ref</th>
                      <th className="px-5 py-3 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleExpenses.map((expense) => {
                      const vehicle = vehiclesById.get(expense.vehicleId)
                      const trip = tripsById.get(expense.tripId)
                      return (
                        <tr key={expense.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3.5 whitespace-nowrap text-slate-700">
                            {formatDate(expense.date)}
                          </td>
                          <td className="px-3 py-3.5">
                            <Badge tone={CATEGORY_TONE[expense.category]}>
                              {expense.category}
                            </Badge>
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap text-slate-700">
                            {vehicle ? vehicle.plate : '—'}
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap text-slate-700">
                            {trip ? trip.code : '—'}
                          </td>
                          <td className="px-3 py-3.5 text-right font-semibold tabular-nums whitespace-nowrap text-slate-900">
                            {formatCurrency(expense.amount)}
                          </td>
                          <td className="px-3 py-3.5 text-slate-600">
                            <span className="block max-w-[12rem] truncate">
                              {expense.reference || '—'}
                            </span>
                            {expense.notes && (
                              <span className="mt-0.5 block max-w-[16rem] truncate text-xs text-slate-500">
                                {expense.notes}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Edit ${expense.category} expense on ${formatDate(expense.date)}`}
                                title="Edit expense"
                                onClick={() => setForm({ expense })}
                              >
                                <Pencil className="size-4" aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Delete ${expense.category} expense on ${formatDate(expense.date)}`}
                                title="Delete expense"
                                className="text-slate-500 hover:bg-red-50 hover:text-red-600"
                                onClick={() => setDeleting(expense)}
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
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

            {/* Mobile cards */}
            <ul className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
              {visibleExpenses.map((expense) => {
                const vehicle = vehiclesById.get(expense.vehicleId)
                const trip = tripsById.get(expense.tripId)
                return (
                  <li
                    key={expense.id}
                    className={cx(
                      'rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {formatCurrency(expense.amount)} ·{' '}
                          {expense.category}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDate(expense.date)}
                          {vehicle ? ` · ${vehicle.plate}` : ''}
                          {trip ? ` · ${trip.code}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit ${expense.category} expense on ${formatDate(expense.date)}`}
                          onClick={() => setForm({ expense })}
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${expense.category} expense on ${formatDate(expense.date)}`}
                          className="text-slate-500 hover:bg-red-50 hover:text-red-600"
                          onClick={() => setDeleting(expense)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                    {(expense.reference || expense.notes) && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {expense.reference && (
                          <span className="font-semibold">
                            {expense.reference}
                            {expense.notes ? ' · ' : ''}
                          </span>
                        )}
                        {expense.notes}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>

      {form && (
        <ExpenseFormModal
          expense={form.expense}
          vehicles={data.vehicles}
          trips={data.trips}
          onClose={() => setForm(null)}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete expense?"
        message={
          deleting
            ? `${deleting.category} expense of ${formatCurrency(deleting.amount)} on ${formatDate(deleting.date)} will be removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete expense"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}

/* ------------------------------------------------------------ Expense modal */

function ExpenseFormModal({
  expense,
  vehicles,
  trips,
  onClose,
}: {
  expense: Expense | null
  vehicles: readonly Vehicle[]
  trips: readonly Trip[]
  onClose: () => void
}) {
  const isEdit = expense !== null

  const initialForm = useMemo(
    () => ({
      date: expense?.date ?? todayISO(),
      category: expense?.category ?? ('Toll' as ExpenseCategory),
      vehicleId: expense?.vehicleId ?? '',
      tripId: expense?.tripId ?? '',
      amount: expense ? String(expense.amount) : '',
      reference: expense?.reference ?? '',
      notes: expense?.notes ?? '',
    }),
    [expense],
  )

  const [form, setForm] = useState<ExpenseInput>(() => ({
    date: initialForm.date,
    category: initialForm.category,
    vehicleId: initialForm.vehicleId,
    tripId: initialForm.tripId,
    amount: Number(initialForm.amount) || 0,
    reference: initialForm.reference,
    notes: initialForm.notes,
  }))
  const [amountText, setAmountText] = useState(initialForm.amount)
  const [referenceText, setReferenceText] = useState(initialForm.reference)
  const [notesText, setNotesText] = useState(initialForm.notes)
  const [errors, setErrors] = useState<ExpenseErrors>({})

  const currentValues = useMemo(
    () => ({
      date: form.date,
      category: form.category,
      vehicleId: form.vehicleId,
      tripId: form.tripId,
      amount: amountText,
      reference: referenceText,
      notes: notesText,
    }),
    [
      form.date,
      form.category,
      form.vehicleId,
      form.tripId,
      amountText,
      referenceText,
      notesText,
    ],
  )

  const { isDirty, confirmDiscard, reset } = useUnsavedChanges(
    initialForm,
    currentValues,
  )

  const sortedVehicles = useMemo(
    () => vehicles.toSorted((a, b) => a.plate.localeCompare(b.plate)),
    [vehicles],
  )
  const sortedTrips = useMemo(
    () =>
      trips.toSorted(
        (a, b) =>
          b.date.localeCompare(a.date) || a.code.localeCompare(b.code),
      ),
    [trips],
  )

  const setField = <K extends keyof ExpenseInput>(
    key: K,
    value: ExpenseInput[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => {
      if (key in previous) {
        const next = { ...previous }
        delete next[key as keyof ExpenseErrors]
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
    const nextErrors: ExpenseErrors = {}
    const amountValue = Number(amountText)

    if (!form.date) nextErrors.date = 'Date is required.'
    else if (!parseISODate(form.date)) nextErrors.date = 'Enter a valid date.'

    if (!amountText.trim() || !Number.isFinite(amountValue)) {
      nextErrors.amount = 'Amount is required.'
    } else if (amountValue <= 0) {
      nextErrors.amount = 'Amount must be greater than zero.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors({
        ...nextErrors,
        general: 'Please fix the highlighted fields and try again.',
      })
      return
    }

    const payload: ExpenseInput = {
      date: form.date,
      category: form.category,
      vehicleId: form.vehicleId,
      tripId: form.tripId,
      amount: Math.round(amountValue * 100) / 100,
      reference: referenceText.trim(),
      notes: notesText.trim(),
    }
    if (expense) updateExpense(expense.id, payload)
    else addExpense(payload)
    onClose()
    reset()
  }

  return (
    <Modal
      open
      onClose={handleClose}
      title={isEdit ? 'Edit expense' : 'Add expense'}
      description={
        isEdit
          ? 'Update this expense or toll record.'
          : 'Log a toll, parking, repair or other road cost.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" form="expense-form">
            {isEdit ? (
              <>
                <Check className="size-4" aria-hidden="true" />
                Save changes
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden="true" />
                Add expense
              </>
            )}
          </Button>
        </>
      }
    >
      <form id="expense-form" noValidate onSubmit={handleSubmit}>
        {errors.general && <FormAlert message={errors.general} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Date"
            htmlFor="expense-date"
            required
            error={errors.date}
          >
            <Input
              id="expense-date"
              type="date"
              value={form.date}
              onChange={(event) => setField('date', event.target.value)}
              aria-invalid={errors.date ? true : undefined}
            />
          </Field>

          <Field
            label="Category"
            htmlFor="expense-category"
            required
            error={errors.category}
          >
            <Select
              id="expense-category"
              value={form.category}
              onChange={(event) =>
                setField('category', event.target.value as ExpenseCategory)
              }
            >
              {EXPENSE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Vehicle" htmlFor="expense-vehicle" hint="Optional">
            <Select
              id="expense-vehicle"
              value={form.vehicleId}
              onChange={(event) => setField('vehicleId', event.target.value)}
            >
              <option value="">No vehicle</option>
              {sortedVehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.plate} · {vehicle.model || vehicle.type}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Trip" htmlFor="expense-trip" hint="Optional">
            <Select
              id="expense-trip"
              value={form.tripId}
              onChange={(event) => setField('tripId', event.target.value)}
            >
              <option value="">No trip</option>
              {sortedTrips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.code} · {formatDate(trip.date)} · {trip.from} →{' '}
                  {trip.to}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Amount"
            htmlFor="expense-amount"
            required
            error={errors.amount}
          >
            <Input
              id="expense-amount"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={amountText}
              onChange={(event) => {
                setAmountText(event.target.value)
                setField('amount', Number(event.target.value) || 0)
              }}
              placeholder="0.00"
              aria-invalid={errors.amount ? true : undefined}
            />
          </Field>

          <Field
            label="Receipt / Ref #"
            htmlFor="expense-reference"
            hint="Optional"
          >
            <Input
              id="expense-reference"
              value={referenceText}
              onChange={(event) => {
                setReferenceText(event.target.value)
                setField('reference', event.target.value)
              }}
              placeholder="e.g. TOL-88412"
            />
          </Field>

          <Field
            label="Notes"
            htmlFor="expense-notes"
            hint="Optional"
            className="sm:col-span-2"
          >
            <Textarea
              id="expense-notes"
              value={notesText}
              onChange={(event) => {
                setNotesText(event.target.value)
                setField('notes', event.target.value)
              }}
              rows={3}
              placeholder="What was this cost for?"
            />
          </Field>
        </div>
      </form>
    </Modal>
  )
}
