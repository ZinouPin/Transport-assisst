export interface CsvColumn<Row> {
  header: string
  value: (row: Row) => string | number | undefined | null
}

function escapeCell(value: string | number | undefined | null): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return String(value)
  let text = value
  // Neutralise spreadsheet formula injection in free-text fields.
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`
  }
  return text
}

/** Builds an RFC 4180 CSV string with a UTF-8 BOM so Excel opens it cleanly. */
export function buildCsv<Row>(
  columns: readonly CsvColumn<Row>[],
  rows: readonly Row[],
): string {
  const lines = [columns.map((column) => escapeCell(column.header)).join(',')]
  for (const row of rows) {
    lines.push(
      columns.map((column) => escapeCell(column.value(row))).join(','),
    )
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

/**
 * Parses CSV text (RFC 4180-style) into rows of trimmed cells.
 * Handles a UTF-8 BOM, quoted fields, escaped quotes (""), commas and line
 * breaks inside quotes, and both CRLF and LF line endings. Blank lines are
 * ignored. Throws a plain `Error` with a friendly message on malformed quotes.
 */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let fieldWasQuoted = false
  let index = 0

  const pushRow = () => {
    row.push(field)
    field = ''
    fieldWasQuoted = false
    if (!(row.length === 1 && row[0] === '')) {
      rows.push(row.map((cell) => cell.trim()))
    }
    row = []
  }

  while (index < text.length) {
    const char = text.charAt(index)

    if (inQuotes) {
      if (char === '"') {
        if (text.charAt(index + 1) === '"') {
          field += '"'
          index += 2
        } else {
          inQuotes = false
          index += 1
        }
        continue
      }
      field += char
      index += 1
      continue
    }

    if (char === '"' && field.length === 0 && !fieldWasQuoted) {
      inQuotes = true
      fieldWasQuoted = true
      index += 1
      continue
    }

    if (char === ',') {
      row.push(field)
      field = ''
      fieldWasQuoted = false
      index += 1
      continue
    }

    if (char === '\r' || char === '\n') {
      if (char === '\r' && text.charAt(index + 1) === '\n') index += 1
      pushRow()
      index += 1
      continue
    }

    field += char
    index += 1
  }

  if (inQuotes) {
    throw new Error(
      'CSV format error: a quoted value is missing its closing quote.',
    )
  }

  if (field.length > 0 || row.length > 0 || fieldWasQuoted) pushRow()
  return rows
}

/** Downloads a header-only CSV template so import column names are unambiguous. */
export function downloadCsvTemplate(
  filename: string,
  headers: readonly string[],
): void {
  const columns: CsvColumn<never>[] = headers.map((header) => ({
    header,
    value: () => '',
  }))
  downloadCsv(filename, columns, [])
}

/** Triggers a client-side download of `rows` as a CSV file. */
export function downloadCsv<Row>(
  filename: string,
  columns: readonly CsvColumn<Row>[],
  rows: readonly Row[],
): void {
  const csv = buildCsv(columns, rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  // Revoke on the next tick so Safari/Firefox have started the download.
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
