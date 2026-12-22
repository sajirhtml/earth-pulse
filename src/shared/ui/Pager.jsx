/** "Page 2 of 5", with buttons to the pages next to it. Shows nothing if there is only one. */
export default function Pager({ page, pages, onPage }) {
  if (pages === 1) return null
  return (
    <nav className="pager" aria-label="Pages">
      <button type="button" className="ghost-button" disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button type="button" className="ghost-button" disabled={page === pages} onClick={() => onPage(page + 1)}>Next</button>
    </nav>
  )
}
