import { ChevronDown, X } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import type { Tone } from '../types'
import { cx } from '../lib/cx'

/* ------------------------------------------------------------------ Badge */

const TONE_BADGE: Record<Tone, string> = {
  slate: 'border-slate-200 bg-slate-100 text-slate-700',
  blue: 'border-blue-200 bg-blue-50 text-blue-700',
  green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  red: 'border-red-200 bg-red-50 text-red-700',
  violet: 'border-violet-200 bg-violet-50 text-violet-700',
  teal: 'border-teal-200 bg-teal-50 text-teal-700',
  critical: 'border-red-700 bg-red-600 text-white',
}

const TONE_DOT: Record<Tone, string> = {
  slate: 'bg-slate-400',
  blue: 'bg-blue-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  violet: 'bg-violet-500',
  teal: 'bg-teal-500',
  critical: 'bg-white',
}

interface BadgeProps {
  tone: Tone
  children: ReactNode
  dot?: boolean
  className?: string
}

export function Badge({ tone, children, dot = false, className }: BadgeProps) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        TONE_BADGE[tone],
        className,
      )}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cx('size-1.5 rounded-full', TONE_DOT[tone])}
        />
      )}
      {children}
    </span>
  )
}

/* ------------------------------------------------------ InlineStatusSelect */

const TONE_SELECT: Record<Tone, string> = {
  slate: 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200',
  blue: 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100',
  green: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
  amber: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
  red: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
  violet: 'border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100',
  teal: 'border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100',
  critical: 'border-red-700 bg-red-600 text-white hover:bg-red-700',
}

interface InlineStatusSelectProps<T extends string> {
  value: T
  options: readonly T[]
  /** Maps each possible value to a semantic tone (same map used for badges). */
  tones: Record<T, Tone>
  onChange: (value: T) => void
  ariaLabel: string
  title?: string
}

/** A compact, colour-coded pill select for changing a record's status in place. */
export function InlineStatusSelect<T extends string>({
  value,
  options,
  tones,
  onChange,
  ariaLabel,
  title = 'Change status',
}: InlineStatusSelectProps<T>) {
  return (
    <div className="relative inline-flex shrink-0">
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        aria-label={ariaLabel}
        title={title}
        className={cx(
          'cursor-pointer appearance-none rounded-full border py-1 pr-7 pl-3 text-xs font-semibold transition-colors focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-hidden',
          TONE_SELECT[tones[value]],
        )}
      >
        {options.map((option) => (
          <option
            key={option}
            value={option}
            className="bg-white text-slate-900"
          >
            {option}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 opacity-70"
      />
    </div>
  )
}

/* ----------------------------------------------------------------- Button */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft'
type ButtonSize = 'sm' | 'md' | 'icon' | 'icon-sm'

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-600 text-white shadow-xs hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-300',
  secondary:
    'border border-slate-300 bg-white text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  danger: 'bg-red-600 text-white shadow-xs hover:bg-red-700 active:bg-red-800',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 rounded-lg px-3 text-sm',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  icon: 'size-10 rounded-xl',
  'icon-sm': 'size-8 rounded-lg',
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
}

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex shrink-0 items-center justify-center font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-60',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    />
  )
}

/* -------------------------------------------------------------- PageHeader */

interface PageHeaderProps {
  title: string
  description: string
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  )
}

/* ------------------------------------------------------------------- Modal */

const MODAL_WIDTHS = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-3xl',
} as const

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  size?: keyof typeof MODAL_WIDTHS
}

/**
 * Accessible dialog rendered in a portal. Closes on Escape or backdrop click,
 * locks background scrolling and focuses the first field (or the panel).
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: ModalProps) {
  const titleId = useId()
  const descriptionId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', handleKeyDown)

    const panel = panelRef.current
    const focusTarget =
      panel?.querySelector<HTMLElement>('[data-autofocus]') ??
      panel?.querySelector<HTMLElement>(
        'input:not([type="hidden"]), select, textarea',
      ) ??
      panel
    focusTarget?.focus({ preventScroll: true })

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto p-0 sm:items-center sm:p-6"
      role="presentation"
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 animate-fade-in bg-slate-950/55 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cx(
          'relative z-10 flex max-h-[92dvh] w-full animate-rise flex-col overflow-hidden rounded-t-3xl bg-white shadow-pop outline-hidden sm:rounded-2xl',
          MODAL_WIDTHS[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              {title}
            </h2>
            {description && (
              <p
                id={descriptionId}
                className="mt-0.5 text-sm text-slate-500"
              >
                {description}
              </p>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close dialog"
            className="-mt-1 -mr-1.5"
          >
            <X className="size-4.5" aria-hidden="true" />
          </Button>
        </div>

        <div className="scroll-slim min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {children}
        </div>

        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

/* ----------------------------------------------------------- ConfirmDialog */

interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            data-autofocus
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-slate-600">{message}</p>
    </Modal>
  )
}

/* -------------------------------------------------------------- EmptyState */

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        {icon}
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------- Card */

interface CardProps {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article'
}

export function Card({ children, className, as: Tag = 'section' }: CardProps) {
  return (
    <Tag
      className={cx(
        'rounded-2xl border border-slate-200/80 bg-white shadow-card',
        className,
      )}
    >
      {children}
    </Tag>
  )
}
