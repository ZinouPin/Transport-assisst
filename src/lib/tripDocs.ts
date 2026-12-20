import { TRIP_DOCUMENTS, type TripDocuments } from '../types'

/** Fresh paperwork / POD checklist with every item unchecked. */
export function emptyTripDocuments(): TripDocuments {
  return {
    Waybill: false,
    'Gate pass': false,
    'Signed POD': false,
    Invoice: false,
  }
}

/**
 * Coerces a stored or imported documents value into a complete checklist.
 * Older records without a `documents` field cleanly default to all false.
 */
export function normalizeTripDocuments(value: unknown): TripDocuments {
  const docs = emptyTripDocuments()
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return docs
  }
  const record = value as Record<string, unknown>
  for (const key of TRIP_DOCUMENTS) {
    if (record[key] === true) docs[key] = true
  }
  return docs
}

export function countTripDocuments(
  documents: TripDocuments | undefined,
): number {
  if (!documents) return 0
  let count = 0
  for (const key of TRIP_DOCUMENTS) {
    if (documents[key]) count += 1
  }
  return count
}
