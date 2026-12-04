import { createContext, useCallback, useContext, useEffect } from 'react'

export const LayerIdContext = createContext(null)
export const SelectionContext = createContext(null)
export const StatusContext = createContext(null)
export const HudSlotContext = createContext(null)

function useLayerId() {
  const id = useContext(LayerIdContext)
  if (!id) throw new Error('Layer hooks must be used inside a layer component')
  return id
}

/**
 * One thing on the globe is selected at a time, across all layers.
 * Returns:
 *   selectedId: the id selected in *your* layer, or null if nothing (or another layer's item) is selected
 *   select(id): select one of your items (pass null to clear)
 *   isFree:     true when nothing at all is selected, so it is polite to auto-select something
 */
export function useSelection() {
  const layerId = useLayerId()
  const { selection, setSelection } = useContext(SelectionContext)
  const select = useCallback(
    (id) => setSelection(id == null ? null : { layer: layerId, id }),
    [setSelection, layerId],
  )
  return {
    selectedId: selection?.layer === layerId ? selection.id : null,
    isFree: selection == null,
    select,
  }
}

/**
 * Tell the shell how your data feed is doing. It shows as a dot on your toggle button
 * and, for `message`, a notice in the top bar.
 *   state:     'live' | 'demo' | 'loading' | 'error' | 'idle'
 *   updatedAt: Date of your last successful update (optional)
 *   message:   short problem description, or '' when fine (optional)
 */
export function useReportStatus({ state, updatedAt = null, message = '' }) {
  const layerId = useLayerId()
  const setStatus = useContext(StatusContext)
  const time = updatedAt?.getTime() ?? null

  useEffect(() => {
    setStatus(layerId, { state, updatedAt: time, message })
  }, [setStatus, layerId, state, time, message])

  useEffect(() => () => setStatus(layerId, null), [setStatus, layerId])
}
