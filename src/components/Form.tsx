import { ChevronDown } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cx } from '../lib/cx'

const FIELD_BASE =
  'w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs transition-colors placeholder:text-slate-400 hover:border-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-hidden disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 aria-invalid:border-red-400'

export function Input({
  className,
  ...props
}: ComponentProps<'input'>) {
  return <input {...props} className={cx(FIELD_BASE, 'h-10', className)} />
}

interface SelectProps extends ComponentProps<'select'> {
  wrapperClassName?: string
}

export function Select({
  className,
  wrapperClassName,
  ...props
}: SelectProps) {
  return (
    <div className={cx('relative', wrapperClassName)}>
      <select
        {...props}
        className={cx(
          FIELD_BASE,
          'h-10 cursor-pointer appearance-none truncate pr-9',
          className,
        )}
      />
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-400"
      />
    </div>
  )
}

export function Textarea({
  className,
  ...props
}: ComponentProps<'textarea'>) {
  return (
    <textarea
      {...props}
      className={cx(FIELD_BASE, 'min-h-24 resize-y py-2.5 leading-relaxed', className)}
    />
  )
}

interface FieldProps {
  label: string
  htmlFor?: string
  hint?: string
  error?: string
  required?: boolean
  className?: string
  children: ReactNode
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cx('min-w-0', className)}>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-sm font-medium text-slate-700"
      >
        {label}
        {required && (
          <span className="ml-0.5 text-red-500" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  )
}

/** Inline validation banner shown at the top of a form inside a modal. */
export function FormAlert({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
    >
      {message}
    </p>
  )
}
