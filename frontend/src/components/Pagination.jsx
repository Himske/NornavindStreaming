const WINDOW = 2

function pageNumbers(page, totalPages) {
  const start = Math.max(1, Math.min(page - WINDOW, totalPages - WINDOW * 2))
  const end = Math.min(totalPages, start + WINDOW * 2)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}

export default function Pagination({ page, totalPages, onPageChange, disabled = false, label = 'Pages', className = '' }) {
  if (totalPages <= 1) return null

  const go = (next) => () => onPageChange(next)

  return (
    <nav className={`pagination ${className}`.trim()} aria-label={label}>
      <button type="button" aria-label="First page" disabled={disabled || page <= 1} onClick={go(1)}>&laquo;</button>
      <button type="button" aria-label="Previous page" disabled={disabled || page <= 1} onClick={go(page - 1)}>&lsaquo;</button>
      {pageNumbers(page, totalPages).map((number) => (
        <button
          type="button"
          key={number}
          className={number === page ? 'pagination-current' : undefined}
          aria-label={`Page ${number}`}
          aria-current={number === page ? 'page' : undefined}
          disabled={disabled}
          onClick={go(number)}
        >
          {number}
        </button>
      ))}
      <button type="button" aria-label="Next page" disabled={disabled || page >= totalPages} onClick={go(page + 1)}>&rsaquo;</button>
      <button type="button" aria-label="Last page" disabled={disabled || page >= totalPages} onClick={go(totalPages)}>&raquo;</button>
      <span className="pagination-summary">Page {page} of {totalPages}</span>
    </nav>
  )
}
