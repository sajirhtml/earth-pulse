// The drums behind Rolling.jsx: how far each digit of a number has turned. No React here.

const mod = (value, size) => ((value % size) + size) % size // like %, but never negative
const onlyDigits = (text) => Number(text.replace(/\D/g, ''))

/**
 * The drums once they show `text`. `previous` is how they stood before, or null to start.
 *
 * A drum counts on past 9 (10 shows a 0 again, 11 a 1) and below 0. So it keeps turning in the
 * direction the number went, 9 rolls on to 0 instead of all the way back, and no drum ever makes
 * a full turn, however far the number jumps.
 */
export function roll(previous, text) {
  const goesUp = onlyDigits(text) >= onlyDigits(previous?.text ?? '')
  const characters = [...text]
  const cells = characters.map((char, index) => {
    const place = characters.length - 1 - index // from the right, so thousands stay thousands
    if (!/\d/.test(char)) return { place, char }

    const digit = Number(char)
    const before = previous?.cells.find((cell) => cell.place === place)?.turn
    if (before == null) return { place, digit, turn: digit }
    const turn = goesUp ? before + mod(digit - before, 10) : before - mod(before - digit, 10)
    return { place, digit, turn }
  })
  return { text, cells }
}
