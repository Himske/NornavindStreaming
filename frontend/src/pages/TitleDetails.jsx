import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import SeasonsSection from '../components/SeasonsSection'
import WatchlistButton from '../components/WatchlistButton'
import { getTitleCast, getTitleDetails, imageUrl } from '../services/api'

function errorMessage(error, label) {
  if (error.response?.status === 404) return `${label} not found.`
  return typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : `Unable to load this ${label.toLowerCase()}. Please try again.`
}

function formatRuntime(minutes) {
  if (!minutes) return null
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? `${hours}h ${rest}m` : `${rest}m`
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export default function TitleDetails({ kind = 'movie' }) {
  const params = useParams()
  const rawId = params.movieId ?? params.tvId
  return <TitleDetailsContent key={`${kind}:${rawId}`} kind={kind} rawId={rawId} />
}

function TitleDetailsContent({ kind, rawId }) {
  const { status } = useAuth()
  const label = kind === 'tv' ? 'TV show' : 'Movie'
  const id = /^\d+$/.test(rawId) ? Number(rawId) : null
  const [state, setState] = useState({ movie: null, cast: [], castError: false, loading: true, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (id === null) return undefined
    const controller = new AbortController()

    Promise.allSettled([getTitleDetails(kind, id, controller.signal), getTitleCast(kind, id, controller.signal)])
      .then(([details, cast]) => {
        if (controller.signal.aborted) return
        if (details.status === 'rejected') {
          setState({ movie: null, cast: [], castError: false, loading: false, error: errorMessage(details.reason, label) })
          return
        }
        setState({
          movie: details.value,
          cast: cast.status === 'fulfilled' ? cast.value : [],
          castError: cast.status === 'rejected',
          loading: false,
          error: '',
        })
      })

    return () => controller.abort()
  }, [id, kind, label, attempt])

  function retry() {
    setState({ movie: null, cast: [], castError: false, loading: true, error: '' })
    setAttempt((value) => value + 1)
  }

  if (id === null) {
    return <section className="auth-page"><h1>{label} not found</h1><Link to="/">Back to home</Link></section>
  }

  const { movie, cast, castError, loading, error } = state

  if (loading) return <section className="details-page"><LoadingSpinner label={`Loading ${label.toLowerCase()}...`} /></section>
  if (error) {
    return (
      <section className="details-page">
        <ErrorMessage message={error} onRetry={error === `${label} not found.` ? undefined : retry} />
        <Link className="details-back" to="/">Back to home</Link>
      </section>
    )
  }

  const backdrop = imageUrl(movie.backdrop_path, 'original')
  const poster = imageUrl(movie.poster_path, 'w500')
  const year = movie.release_date?.slice(0, 4)
  const runtime = formatRuntime(movie.runtime)
  const seasons = kind === 'tv' && movie.number_of_seasons ? plural(movie.number_of_seasons, 'season') : null
  const episodes = kind === 'tv' && movie.number_of_episodes ? plural(movie.number_of_episodes, 'episode') : null
  const rating = typeof movie.vote_average === 'number' && movie.vote_count > 0 ? movie.vote_average.toFixed(1) : null

  return (
    <article className="details-page" aria-labelledby="details-heading">
      <div
        className="details-backdrop"
        style={backdrop ? { backgroundImage: `url("${backdrop}")` } : undefined}
        role="img"
        aria-label={backdrop ? `${movie.title} backdrop` : 'No backdrop available'}
      />
      <div className="details-main">
        <div className="details-poster">
          {poster ? <img src={poster} alt={`${movie.title} poster`} /> : <span>Poster unavailable</span>}
        </div>
        <div className="details-info">
          <Link className="details-back" to="/">&larr; Back to home</Link>
          <h1 id="details-heading">{movie.title}</h1>
          {status === 'authenticated' && (
            <Link className="hero-action hero-action-play" to={`/player/${kind}/${movie.id}`}>Play</Link>
          )}
          <WatchlistButton tmdbId={movie.id} mediaType={kind} title={movie.title} />
          {movie.tagline && <p className="details-tagline">{movie.tagline}</p>}
          <p className="details-meta">
            {rating && <span className="details-rating" aria-label={`Rating ${rating} out of 10 from ${movie.vote_count} votes`}>&#9733; {rating}</span>}
            {year && <span>{year}</span>}
            {runtime && <span>{runtime}</span>}
            {seasons && <span>{seasons}</span>}
            {episodes && <span>{episodes}</span>}
          </p>
          {movie.genres.length > 0 && (
            <ul className="details-genres" aria-label="Genres">
              {movie.genres.map((genre) => <li key={genre.id}>{genre.name}</li>)}
            </ul>
          )}
          <h2>Overview</h2>
          <p className="details-overview">{movie.overview || 'No overview available.'}</p>
        </div>
      </div>
      {kind === 'tv' && Array.isArray(movie.seasons) && (
        <SeasonsSection key={movie.id} tvId={movie.id} seasons={movie.seasons} />
      )}
      <section className="details-cast" aria-labelledby="cast-heading">
        <h2 id="cast-heading">Cast</h2>
        {castError ? (
          <p className="row-state">Unable to load the cast.</p>
        ) : cast.length === 0 ? (
          <p className="row-state">No cast information available.</p>
        ) : (
          <ul className="cast-list">
            {cast.slice(0, 20).map((member) => {
              const photo = imageUrl(member.profile_path, 'w185')
              return (
                <li className="cast-member" key={member.credit_id || member.id}>
                  <Link className="movie-card-link" to={`/person/${member.id}`}>
                    <div className="cast-photo">
                      {photo ? <img src={photo} alt="" loading="lazy" /> : <span aria-hidden="true">?</span>}
                    </div>
                    <strong>{member.name}</strong>
                    {member.character && <span>{member.character}</span>}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </article>
  )
}
