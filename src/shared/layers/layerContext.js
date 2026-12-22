import { createContext, useCallback, useContext, useEffect, useEffectEvent } from 'react'

export const LayerIdContext = createContext(null)
export const SelectionContext = createContext(null)
export const OpenRequestContext = createContext(null)
export const StatusContext = createContext(null)
export const HudSlotContext = createContext(null)

function useLayerId() {
  const id = useContext(LayerIdContext)
  if (!id) throw new Error('Layer hooks must be used inside a layer component')
  return id
}

const itemIn = (layer, id) => (id == null ? null : { layer, id })

/**
 * One thing on the globe is selected at a time, across all layers.
 * Returns:
 *   selectedId: the id selected in *your* layer, or null if nothing (or another layer's item) is selected
 *   select(id): select one of your items (pass null to clear)
 *   isFree:     true when nothing at all is selected, so it is polite to auto-select something
 *   autoSelect(id): select something nobody asked for. Unlike select, it does nothing if the
 *               selection has changed since your last render, so it can't undo what the user just chose.
 */
export function useSelection() {
  const layerId = useLayerId()
  const { selection, setSelection } = useContext(SelectionContext)
  const select = useCallback((id) => setSelection(itemIn(layerId, id)), [setSelection, layerId])
  const autoSelect = useCallback(
    (id) => setSelection((current) => (current === selection ? itemIn(layerId, id) : current)),
    [setSelection, layerId, selection],
  )
  return {
    selectedId: selection?.layer === layerId ? selection.id : null,
    isFree: selection == null,
    select,
    autoSelect,
  }
}

/**
 * Runs `answer(target, signal)` when someone presses one of your module's notifications, or something
 * of yours on the home page. `target` is what you gave notify() on the server
 * (server/src/shared/notifications.js), or onOpen() in your Dashboard:
 *   useOpenRequest((mmsi) => select(mmsi))
 * Your layer may have been turned on for this, so nothing may be loaded yet. `answer` can be
 * async; `signal` is aborted if the layer is turned off before it's done.
 */
export function useOpenRequest(answer) {
  const layerId = useLayerId()
  const { openRequest, setOpenRequest } = useContext(OpenRequestContext)
  const request = openRequest?.layer === layerId ? openRequest : null
  const onRequest = useEffectEvent(answer)

  useEffect(() => {
    if (!request) return
    const controller = new AbortController()
    async function run() {
      await onRequest(request.target, controller.signal)
      // Only cleared once it's answered. In development React starts a new layer, stops it and
      // starts it again, and the request has to survive that.
      if (!controller.signal.aborted) setOpenRequest((current) => (current === request ? null : current))
    }
    run()
    return () => controller.abort()
  }, [request, setOpenRequest])
}

/**
 * Tell the shell how your data feed is doing. It shows as a dot on your toggle button
 * and, for `message`, a notice in the top bar.
 *   state:     'live' | 'demo' | 'loading' | 'error' | 'idle'
 *   updatedAt: Date of your last successful update (optional)
 *   message:   short problem description, or '' when fine (optional)
 *   summary:   what you have to show, such as '38 ships in view', for the home page (optional)
 */
export function useReportStatus({ state, updatedAt = null, message = '', summary = '' }) {
  const layerId = useLayerId()
  const setStatus = useContext(StatusContext)
  const time = updatedAt?.getTime() ?? null

  useEffect(() => {
    setStatus(layerId, { state, updatedAt: time, message, summary })
  }, [setStatus, layerId, state, time, message, summary])

  useEffect(() => () => setStatus(layerId, null), [setStatus, layerId])
}
