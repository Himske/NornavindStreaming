import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

function SearchForm({ initial }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState(initial)

  function submit(event) {
    event.preventDefault()
    const trimmed = query.trim()
    if (trimmed) navigate(`/search?q=${encodeURIComponent(trimmed)}`)
  }

  return (
    <form className="search-bar" role="search" onSubmit={submit}>
      <label className="visually-hidden" htmlFor="site-search">Search movies, TV shows and people</label>
      <input
        id="site-search"
        type="search"
        value={query}
        maxLength={200}
        placeholder="Search"
        onChange={(event) => setQuery(event.target.value)}
      />
      <button type="submit" disabled={!query.trim()}>Search</button>
    </form>
  )
}

export default function SearchBar() {
  const [params] = useSearchParams()
  // Remount when the URL query changes so the input mirrors it.
  const current = params.get('q') || ''
  return <SearchForm key={current} initial={current} />
}
