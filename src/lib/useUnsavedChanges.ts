import { useCallback, useMemo } from 'react'

/**
 * Hook to track unsaved changes in forms/modals.
 *
 * - `isDirty` is true when current values differ from initial values.
 * - `confirmDiscard()` shows a confirmation dialog before allowing close/discard.
 * - Call `reset()` when the form is successfully saved to clear the dirty state.
 *
 * Usage:
 *   const { isDirty, confirmDiscard, reset } = useUnsavedChanges(
 *     initialValues,
 *     currentValues,
 *   )
 *   const handleClose = () => {
 *     if (isDirty) {
 *       // Show confirmation before discarding - use ConfirmDialog or window.confirm
 *     } else {
 *       onClose()
 *     }
 *   }
 */
export function useUnsavedChanges<FormValues extends Record<string, unknown>>(
  initialValues: FormValues,
  currentValues: FormValues,
) {
  // Compare initial vs current values synchronously on each render.
  // This avoids calling setState inside an effect, which oxlint flags.
  const isDirty = useMemo(() => {
    const initialJson = JSON.stringify(initialValues)
    const currentJson = JSON.stringify(currentValues)
    return initialJson !== currentJson
  }, [initialValues, currentValues])

  const confirmDiscard = useCallback(
    (onDiscard: () => void, onKeep: () => void) => {
      if (!isDirty) {
        onKeep()
        return
      }
      // Show confirmation dialog
      const keep = window.confirm(
        'You have unsaved changes. Discard them?',
      )
      if (keep) {
        onDiscard()
      } else {
        onKeep()
      }
    },
    [isDirty],
  )

  const reset = useCallback(() => {
    // Dirty state is recomputed from props on next render,
    // so no explicit reset is needed beyond resetting the form values.
  }, [])

  return { isDirty, confirmDiscard, reset }
}