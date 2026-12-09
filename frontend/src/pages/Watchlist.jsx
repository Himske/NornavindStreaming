import { useEffect, useState } from 'react'
import { useAuth } from '../auth/authContext'
import MovieCard from '../components/MovieCard'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import WatchHistory from '../components/WatchHistory'
import { getTitleDetails } from '../services/api'
import { useWatchlist } from '../watchlist/watchlistContext'

export default function Watchlist() {
  const { token } = useAuth()
  const { entries, loading, error, retry } = useWatchlist()
  const [details, setDetails] = useState({})
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    entries.forEach((entry) => {
      getTitleDetails(entry.media_type, entry.tmdb_id, controller.signal)
        .then((movie) => {
          if (!controller.signal.aborted) setDetails((current) => ({ ...current, [`${entry.media_type}:${entry.tmdb_id}`]: { movie } }))
        })
        .catch(() => {
          if (!controller.signal.aborted) setDetails((current) => ({ ...current, [`${entry.media_type}:${entry.tmdb_id}`]: { error: true } }))
        })
    })
    return () => controller.abort()
  }, [entries, attempt])

  return (
    <section className="search-page" aria-labelledby="watchlist-heading">
      <h1 id="watchlist-heading">Watchlist</h1>
      {loading ? <LoadingSpinner label="Loading Watchlist..." />
        : error ? <ErrorMessage message={error} onRetry={retry} />
          : entries.length === 0 ? <p className="row-state">Your watchlist is empty.</p>
            : (
              <ul className="search-grid">
                {entries.map((entry) => {
                  const key = `${entry.media_type}:${entry.tmdb_id}`
                  const detail = details[key]
                  return (
                    <li key={entry.id}>
                      {!detail ? <LoadingSpinner label="Loading title..." />
                        : detail.error ? (
                          <div>
                            <ErrorMessage message={`Unable to load ${entry.media_type} ${entry.tmdb_id}.`} onRetry={() => {
                              setDetails((current) => {
                                const next = { ...current }
                                delete next[key]
                                return next
                              })
                              setAttempt((value) => value + 1)
                            }} />
                            <MovieCard movie={{ id: entry.tmdb_id, title: `${entry.media_type} ${entry.tmdb_id}` }} detailsPath={entry.media_type === 'tv' ? '/tv' : '/movie'} />
                          </div>
                        ) : <MovieCard movie={detail.movie} detailsPath={entry.media_type === 'tv' ? '/tv' : '/movie'} />}
                    </li>
                  )
                })}
              </ul>
            )}
      <WatchHistory key={token} token={token} />
    </section>
  )
}
