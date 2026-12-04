import { useContext } from 'react'
import { createPortal } from 'react-dom'
import { HudSlotContext } from './layerContext'

/**
 * Content for the bottom-left readout over the globe. Render it only while your layer
 * owns the selection, so two layers never fill it at once.
 */
export default function Hud({ children }) {
  const slot = useContext(HudSlotContext)
  return slot ? createPortal(children, slot) : null
}
