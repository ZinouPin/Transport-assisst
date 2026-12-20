import {
  CircleAlert,
  Download,
  FileSpreadsheet,
  TriangleAlert,
  Upload,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { cx } from '../lib/cx'
import { downloadCsvTemplate } from '../lib/csv'
import type {
  CsvImportPreview,
  CsvPreviewProblem,
} from '../lib/csvImport'
import { pluralize } from '../lib/insights'
import { Badge, Button, Modal } from './ui'

interface CsvImportModalProps<T> {
  /** e.g. "Import trips from CSV" */
  title: string
  description: string
  /** Singular noun used in buttons and status copy, e.g. "trip". */
  entityLabel: string
  templateFileName: string
  templateHeaders: readonly string[]
  parse: (text: string) => CsvImportPreview<T>
  onConfirm: (rows: T[]) => void
  onClose: () => void
}

export function CsvImportModal<T>({
  title,
  description,
  entityLabel,
  templateFileName,
  templateHeaders,
  parse,
  onConfirm,
  onClose,
}: CsvImportModalProps<T>) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [preview, setPreview] = useState<CsvImportPreview<T> | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // Reset so choosing the same file again after fixing it still fires change.
    event.target.value = ''
    if (!file) return

    setFileName(file.name)
    setError(null)
    setPreview(null)

    if (file.size > 2 * 1024 * 1024) {
      setError(
        'That file is larger than 2 MB. Split it into smaller CSV files and try again.',
      )
      return
    }

    try {
      const text = await file.text()
      setPreview(parse(text))
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'The file could not be read as CSV. Save it as a UTF-8 CSV and try again.',
      )
    }
  }

  const handleConfirm = () => {
    if (!preview || preview.valid.length === 0) return
    onConfirm(preview.valid.map((item) => item.data))
  }

  const validCount = preview?.valid.length ?? 0

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={validCount === 0}>
            <Upload className="size-4" aria-hidden="true" />
            {validCount > 0
              ? `Import ${pluralize(validCount, entityLabel)}`
              : 'Import'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* ------------------------------------------------------ File picker */}
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileSpreadsheet
                  className="size-4 shrink-0 text-brand-600"
                  aria-hidden="true"
                />
                CSV file
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Columns: {templateHeaders.join(', ')}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  downloadCsvTemplate(templateFileName, templateHeaders)
                }
              >
                <Download className="size-3.5" aria-hidden="true" />
                Blank template
              </Button>
              <Button
                variant="soft"
                size="sm"
                onClick={() => inputRef.current?.click()}
              >
                <Upload className="size-3.5" aria-hidden="true" />
                {preview ? 'Choose another file' : 'Choose CSV file'}
              </Button>
            </div>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            aria-label={`Choose ${entityLabel} CSV file`}
            onChange={handleFileChange}
          />
          {fileName && (
            <p className="mt-3 truncate text-xs text-slate-500">
              Selected file:{' '}
              <span className="font-semibold text-slate-700">{fileName}</span>
            </p>
          )}
        </div>

        {!preview && !error && (
          <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-500">
            <li>Download the blank template and keep the header row.</li>
            <li>
              Add one {entityLabel} per row; leave a cell empty to use its
              default or &ldquo;Unassigned&rdquo;.
            </li>
            <li>
              Choose the saved CSV file to preview every row before anything is
              saved.
            </li>
          </ol>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
          >
            <CircleAlert
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="font-semibold">Could not read this CSV</p>
              <p className="mt-0.5 text-xs leading-relaxed text-red-700">
                {error}
              </p>
            </div>
          </div>
        )}

        {preview && (
          <div className="space-y-5" aria-live="polite">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={preview.valid.length > 0 ? 'green' : 'slate'}>
                {preview.valid.length} ready
              </Badge>
              <Badge tone={preview.invalid.length > 0 ? 'red' : 'slate'}>
                {preview.invalid.length} need attention
              </Badge>
              <Badge tone={preview.duplicates.length > 0 ? 'amber' : 'slate'}>
                {preview.duplicates.length} duplicate
                {preview.duplicates.length === 1 ? '' : 's'} skipped
              </Badge>
              <span className="ml-auto text-xs text-slate-500">
                {pluralize(preview.totalRows, 'row')} in file
              </span>
            </div>

            {preview.valid.length === 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                <TriangleAlert
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Nothing can be imported yet. Fix the rows below and choose
                  the file again.
                </span>
              </div>
            )}

            {preview.valid.length > 0 && (
              <section aria-label="Rows ready to import">
                <h3 className="text-sm font-semibold text-slate-900">
                  Ready to import{' '}
                  <span className="font-medium text-slate-400">
                    ({preview.valid.length})
                  </span>
                </h3>
                <ul className="mt-2 space-y-2">
                  {preview.valid.map((item) => (
                    <li
                      key={item.row}
                      className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3 py-2.5"
                    >
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-[11px] font-semibold tracking-wide text-emerald-700/80 uppercase">
                          Row {item.row}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {item.subtitle}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <ProblemGroup
              title="Needs attention"
              description="These rows have missing or invalid fields and will not be imported until fixed."
              tone="red"
              items={preview.invalid}
            />

            <ProblemGroup
              title="Duplicates skipped"
              description="These rows match records already on file or earlier rows in this file."
              tone="amber"
              items={preview.duplicates}
            />
          </div>
        )}
      </div>
    </Modal>
  )
}

function ProblemGroup({
  title,
  description,
  tone,
  items,
}: {
  title: string
  description: string
  tone: 'red' | 'amber'
  items: readonly CsvPreviewProblem[]
}) {
  if (items.length === 0) return null

  return (
    <section aria-label={title}>
      <h3 className="text-sm font-semibold text-slate-900">
        {title}{' '}
        <span className="font-medium text-slate-400">({items.length})</span>
      </h3>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
        {description}
      </p>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <li
            key={`${item.row}-${item.title}`}
            className={cx(
              'rounded-xl border px-3 py-2.5',
              tone === 'red'
                ? 'border-red-200 bg-red-50/60'
                : 'border-amber-200 bg-amber-50/60',
            )}
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span
                className={cx(
                  'text-[11px] font-semibold tracking-wide uppercase',
                  tone === 'red' ? 'text-red-700/80' : 'text-amber-800/80',
                )}
              >
                Row {item.row}
              </span>
              <span className="text-sm font-semibold text-slate-900">
                {item.title}
              </span>
            </div>
            {item.subtitle && (
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                {item.subtitle}
              </p>
            )}
            <ul
              className={cx(
                'mt-1.5 list-disc space-y-0.5 pl-4 text-xs leading-relaxed',
                tone === 'red' ? 'text-red-700' : 'text-amber-900',
              )}
            >
              {item.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}
