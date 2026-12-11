import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getTitleDetails } from '../services/api'
import { getHistory } from '../services/playback'
import ErrorMessage from './ErrorMessage'
import LoadingSpinner from './LoadingSpinner'
import MovieCard from './MovieCard'

export default function WatchHistory({ token }) {
  const [state, setState] = useState({ loading: true, entries: [], error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      try {
        const history = await getHistory(token, controller.signal)
        const seen = new Set()
        const latest = history.filter((entry) => {
          const key = `${entry.media_type}:${entry.tmdb_id}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        const details = await Promise.allSettled(latest.map((entry) => (
          getTitleDetails(entry.media_type, entry.tmdb_id, controller.signal)
        )))
        if (!controller.signal.aborted) {
          setState({
            loading: false,
            entries: latest.map((entry, index) => ({
              ...entry, movie: details[index].status === 'fulfilled' ? details[index].value : null,
            })),
            error: '',
          })
        }
      } catch {
        if (!controller.signal.aborted) {
          setState({ loading: false, entries: [], error: 'Unable to load your watch history. Please try again.' })
        }
      }
    }

    void load()
    return () => controller.abort()
  }, [token, attempt])

  function retry() {
    setState((current) => ({ ...current, loading: true, error: '' }))
    setAttempt((value) => value + 1)
  }

  return (
    <section className="watch-history" aria-labelledby="watch-history-heading">
      <h2 id="watch-history-heading">Watch history</h2>
      {state.loading ? <LoadingSpinner label="Loading watch history..." />
        : state.error ? <ErrorMessage message={state.error} onRetry={retry} />
          : state.entries.length === 0 ? <p className="row-state">You have not watched anything yet.</p>
            : (
              <ul className="search-grid">
                {state.entries.map((entry) => {
                  const title = entry.movie?.title || `${entry.media_type} ${entry.tmdb_id}`
                  const path = `/player/${entry.media_type}/${entry.tmdb_id}`
                  const completed = entry.duration_seconds > 0 && entry.position_seconds > 0
                    && entry.position_seconds >= entry.duration_seconds - 1
                  const canResume = entry.source_key !== 'legacy' && entry.position_seconds > 0
                    && entry.duration_seconds > 0 && !completed
                  const position = completed ? entry.duration_seconds : entry.position_seconds
                  const percentage = entry.duration_seconds > 0
                    ? completed ? 100 : Math.min(99, Math.round(position / entry.duration_seconds * 100)) : null
                  return (
                    <li className="history-card" key={`${entry.media_type}:${entry.tmdb_id}`}>
                      <MovieCard movie={entry.movie || { id: entry.tmdb_id, title }}
                        detailsPath={entry.media_type === 'tv' ? '/tv' : '/movie'} />
                      {!entry.movie && (
                        <div className="history-detail-error" role="alert">
                          <span>Unable to load title details.</span>
                          <button type="button" onClick={retry}>Try again</button>
                        </div>
                      )}
                      {percentage !== null && (
                        <div className="history-progress">
                          <progress value={position} max={entry.duration_seconds} aria-label={`${title} progress`} />
                          <span>{percentage}% watched</span>
                        </div>
                      )}
                      <div className="history-actions">
                        {canResume && (
                          <Link to={path} state={{ sourceKey: entry.source_key }} aria-label={`Continue watching ${title}`}>
                            Continue watching
                          </Link>
                        )}
                        <Link className="history-watch-again" to={path}
                          state={{ restart: true, sourceKey: entry.source_key === 'legacy' ? undefined : entry.source_key }}
                          aria-label={`Watch ${title} again`}>Watch again</Link>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
    </section>
  )
}
