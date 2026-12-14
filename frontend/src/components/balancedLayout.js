export function balancedLayout(itemCount) {
  const columns = itemCount < 10 ? itemCount : Math.ceil(itemCount / 2)
  if (columns === 0) return undefined

  return {
    '--search-grid-width': `calc(${columns * 150}px + ${(columns - 1) * 0.5}rem)`,
    '--search-card-width': `calc(${100 / columns}% - ${0.5 * (columns - 1) / columns}rem)`,
  }
}
