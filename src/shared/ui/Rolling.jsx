import { useState } from 'react'
import { roll } from './rolling'
import './ui.css'

/**
 * A number whose digits turn like the drums of an altimeter when it changes. `text` is the number
 * as it should look, such as "2,949" or "23.810°". Screen readers get `spoken` instead, for a
 * number that changes more often than anyone wants to hear.
 */
export default function Rolling({ text, spoken = text }) {
  const [drums, setDrums] = useState(() => roll(null, text))
  if (drums.text !== text) setDrums(roll(drums, text))

  return (
    <span className="rolling">
      <span className="visually-hidden">{spoken}</span>
      <span aria-hidden="true">
        {drums.cells.map(({ place, char, digit, turn }) =>
          turn == null
            ? <span key={place}>{char}</span>
            : <span key={place} className="drum" style={{ '--digit': digit, '--turn': turn }} />,
        )}
      </span>
    </span>
  )
}
