import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import { getMovieCast, getMovieDetails, imageUrl } from '../services/api'

function errorMessage(error) {
  if (error.response?.status === 404) return 'Movie not found.'
  return typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Unable to load this movie. Please try again.'
}

function formatRuntime(minutes) {
  if (!minutes) return null
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? `${hours}h ${rest}m` : `${rest}m`
}

export default function MovieDetails() {
  const { movieId } = useParams()
  const id = /^\d+$/.test(movieId) ? Number(movieId) : null
  const [state, setState] = useState({ movie: null, cast: [], castError: false, loading: true, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (id === null) return undefined
    const controller = new AbortController()

    Promise.allSettled([getMovieDetails(id, controller.signal), getMovieCast(id, controller.signal)])
      .then(([details, cast]) => {
        if (controller.signal.aborted) return
        if (details.status === 'rejected') {
          setState({ movie: null, cast: [], castError: false, loading: false, error: errorMessage(details.reason) })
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
  }, [id, attempt])

  function retry() {
    setState({ movie: null, cast: [], castError: false, loading: true, error: '' })
    setAttempt((value) => value + 1)
  }

  if (id === null) {
    return <section className="auth-page"><h1>Movie not found</h1><Link to="/">Back to home</Link></section>
  }

  const { movie, cast, castError, loading, error } = state

  if (loading) return <section className="details-page"><LoadingSpinner label="Loading movie..." /></section>
  if (error) {
    return (
      <section className="details-page">
        <ErrorMessage message={error} onRetry={error === 'Movie not found.' ? undefined : retry} />
        <Link className="details-back" to="/">Back to home</Link>
      </section>
    )
  }

  const backdrop = imageUrl(movie.backdrop_path, 'original')
  const poster = imageUrl(movie.poster_path, 'w500')
  const year = movie.release_date?.slice(0, 4)
  const runtime = formatRuntime(movie.runtime)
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
          {movie.tagline && <p className="details-tagline">{movie.tagline}</p>}
          <p className="details-meta">
            {rating && <span className="details-rating" aria-label={`Rating ${rating} out of 10 from ${movie.vote_count} votes`}>&#9733; {rating}</span>}
            {year && <span>{year}</span>}
            {runtime && <span>{runtime}</span>}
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
                  <div className="cast-photo">
                    {photo ? <img src={photo} alt="" loading="lazy" /> : <span aria-hidden="true">?</span>}
                  </div>
                  <strong>{member.name}</strong>
                  {member.character && <span>{member.character}</span>}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </article>
  )
}
