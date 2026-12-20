/** Local-date helpers. All dates are stored as local YYYY-MM-DD strings so that
 * a trip at 08:00 stays at 08:00 regardless of the browser's timezone. */

const pad = (value: number) => String(value).padStart(2, '0')

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Today's local date as YYYY-MM-DD. */
export function todayISO(): string {
  return toISODate(new Date())
}

/** Local date shifted by `offsetDays` from today, as YYYY-MM-DD. */
export function shiftedISO(offsetDays: number): string {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + offsetDays)
  return toISODate(date)
}

/** Local date-time string (YYYY-MM-DDTHH:mm) for `offsetDays` from today. */
export function shiftedDateTime(
  offsetDays: number,
  hours: number,
  minutes = 0,
): string {
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  date.setDate(date.getDate() + offsetDays)
  return `${toISODate(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Current local date-time as YYYY-MM-DDTHH:mm (for datetime-local inputs). */
export function nowDateTime(): string {
  const now = new Date()
  return `${toISODate(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`
}

/** Parses a YYYY-MM-DD string as local midnight. Returns null when invalid. */
export function parseISODate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date
}

/**
 * Whole days from today (local midnight) until `isoDate`.
 * Negative when the date is already in the past.
 */
export function daysUntil(isoDate: string): number {
  const target = parseISODate(isoDate)
  if (!target) return Number.NaN
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - today.getTime()) / 86_400_000)
}

// The UI copy is English, so dates use a fixed English locale for consistency.
const DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const LONG_DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** "20 Dec 2026" */
export function formatDate(isoDate: string): string {
  const date = parseISODate(isoDate)
  return date ? DATE_FMT.format(date) : isoDate
}

/** "Sun, 20 Dec 2026" */
export function formatLongDate(isoDate: string): string {
  const date = parseISODate(isoDate)
  return date ? LONG_DATE_FMT.format(date) : isoDate
}

/** "Today, 20 Dec 2026" / "Tomorrow, 21 Dec 2026" / "Yesterday, 19 Dec 2026" */
export function formatRelativeDate(isoDate: string): string {
  const diff = daysUntil(isoDate)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  return LONG_DATE_FMT.format(parseISODate(isoDate) ?? new Date(0))
}

/** "08:30" (kept 24h, locale-independent) */
export function formatTime(time: string): string {
  return time
}

/** Formats a local datetime (YYYY-MM-DDTHH:mm). */
export function formatDateTime(dateTime: string): string {
  const [datePart, timePart = ''] = dateTime.split('T')
  if (!datePart) return dateTime
  const day = formatDate(datePart)
  return timePart ? `${day} · ${timePart}` : day
}

/** Relative "x min ago" / "in x h" style label for local datetimes. */
export function formatRelativeDateTime(dateTime: string): string {
  const timestamp = new Date(dateTime).getTime()
  if (Number.isNaN(timestamp)) return dateTime
  const diffMinutes = Math.round((Date.now() - timestamp) / 60_000)
  const abs = Math.abs(diffMinutes)
  if (abs < 1) return 'just now'
  if (abs < 60) return diffMinutes > 0 ? `${abs} min ago` : `in ${abs} min`
  const hours = Math.round(abs / 60)
  if (hours < 24) return diffMinutes > 0 ? `${hours} h ago` : `in ${hours} h`
  const days = Math.round(hours / 24)
  return diffMinutes > 0 ? `${days} d ago` : `in ${days} d`
}
