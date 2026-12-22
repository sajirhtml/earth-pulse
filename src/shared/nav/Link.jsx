import { go } from './path'

/** A link to one of our own pages. It opens without reloading the app. */
export default function Link({ to, ...props }) {
  const open = (event) => {
    // Ctrl, Shift or Command click still opens a new tab or window, as with any link.
    if (event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    go(to)
  }
  return <a href={to} onClick={open} {...props} />
}
