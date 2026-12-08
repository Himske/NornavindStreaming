import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import WatchlistButton from '../components/WatchlistButton'
import { imageUrl, searchContent } from '../services/api'

const TYPE_LABELS = { movie: 'Movie', tv: 'TV show', person: 'Person' }

export default function SearchResults() {
  const [params, setParams] = useSearchParams()
  const query = (params.get('q') || '').trim()
  const rawPage = Number(params.get('page'))
  const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 500 ? rawPage : 1
  const [state, setState] = useState({ results: [], totalPages: 1, loading: Boolean(query), error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!query) return undefined
    const controller = new AbortController()

    searchContent(query, page, controller.signal)
      .then(({ results, totalPages }) => {
        if (!controller.signal.aborted) setState({ results, totalPages, loading: false, error: '' })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setState({
          results: [],
          totalPages: 1,
          loading: false,
          error: typeof error.response?.data?.detail === 'string'
            ? error.response.data.detail
            : 'Unable to search right now. Please try again.',
        })
      })

    return () => controller.abort()
  }, [query, page, attempt])

  function retry() {
    setState({ results: [], totalPages: 1, loading: true, error: '' })
    setAttempt((value) => value + 1)
  }

  function goToPage(next) {
    setState((current) => ({ ...current, loading: true, error: '' }))
    setParams({ q: query, page: String(next) })
  }

  if (!query) {
    return (
      <section className="search-page">
        <h1>Search</h1>
        <p className="row-state">Enter a title or a name in the search bar.</p>
      </section>
    )
  }

  const { results, totalPages, loading, error } = state

  return (
    <section className="search-page" aria-labelledby="search-heading">
      <h1 id="search-heading">Results for &ldquo;{query}&rdquo;</h1>
      {loading ? (
        <LoadingSpinner label="Searching..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={retry} />
      ) : results.length === 0 ? (
        <p className="row-state">No results found for &ldquo;{query}&rdquo;.</p>
      ) : (
        <>
          <ul className="search-grid">
            {results.map((item) => {
              const image = imageUrl(item.image, 'w342')
              return (
                <li className="movie-card" key={`${item.mediaType}-${item.id}`}>
                  <Link className="movie-card-link" to={`/${item.mediaType}/${item.id}`}>
                    <div className="movie-poster">
                      {image ? <img src={image} alt="" loading="lazy" /> : <span>No image</span>}
                    </div>
                    <h3>{item.title}</h3>
                    <p>
                      {TYPE_LABELS[item.mediaType]}
                      {item.date && ` · ${item.date.slice(0, 4)}`}
                      {item.subtitle && ` · ${item.subtitle}`}
                    </p>
                  </Link>
                  {item.mediaType !== 'person' && (
                    <WatchlistButton tmdbId={item.id} mediaType={item.mediaType} title={item.title} />
                  )}
                </li>
              )
            })}
          </ul>
          {totalPages > 1 && (
            <nav className="search-pagination" aria-label="Search pages">
              <button type="button" disabled={page <= 1} onClick={() => goToPage(page - 1)}>Previous</button>
              <span>Page {page} of {totalPages}</span>
              <button type="button" disabled={page >= totalPages} onClick={() => goToPage(page + 1)}>Next</button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
