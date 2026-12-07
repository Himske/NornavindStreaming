import { useEffect, useState } from 'react'
import ErrorMessage from './ErrorMessage'
import LoadingSpinner from './LoadingSpinner'
import { getTvSeason, imageUrl } from '../services/api'

function seasonLabel(season) {
  return season.name || (season.season_number === 0 ? 'Specials' : `Season ${season.season_number}`)
}

export default function SeasonsSection({ tvId, seasons }) {
  const valid = seasons.filter((season) => Number.isInteger(season?.season_number) && season.season_number >= 0)
  const initial = (valid.find((season) => season.season_number >= 1) || valid[0])?.season_number
  const [selected, setSelected] = useState(initial)
  const [state, setState] = useState({ episodes: [], loading: true, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (selected === undefined) return undefined
    const controller = new AbortController()

    getTvSeason(tvId, selected, controller.signal)
      .then((episodes) => {
        if (!controller.signal.aborted) setState({ episodes, loading: false, error: '' })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setState({
          episodes: [],
          loading: false,
          error: typeof error.response?.data?.detail === 'string'
            ? error.response.data.detail
            : 'Unable to load the episodes. Please try again.',
        })
      })

    return () => controller.abort()
  }, [tvId, selected, attempt])

  if (valid.length === 0) return null

  function choose(event) {
    setState({ episodes: [], loading: true, error: '' })
    setSelected(Number(event.target.value))
  }

  function retry() {
    setState({ episodes: [], loading: true, error: '' })
    setAttempt((value) => value + 1)
  }

  const current = valid.find((season) => season.season_number === selected)
  const { episodes, loading, error } = state

  return (
    <section className="details-seasons" aria-labelledby="seasons-heading">
      <div className="seasons-heading">
        <h2 id="seasons-heading">Seasons and episodes</h2>
        <label className="visually-hidden" htmlFor="season-select">Season</label>
        <select id="season-select" value={selected} onChange={choose}>
          {valid.map((season) => (
            <option key={season.season_number} value={season.season_number}>
              {seasonLabel(season)}{season.episode_count ? ` (${season.episode_count})` : ''}
            </option>
          ))}
        </select>
      </div>
      {current?.overview && <p className="details-overview">{current.overview}</p>}
      {loading ? (
        <LoadingSpinner label="Loading episodes..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={retry} />
      ) : episodes.length === 0 ? (
        <p className="row-state">No episodes available.</p>
      ) : (
        <ol className="episode-list">
          {episodes.map((episode) => {
            const still = imageUrl(episode.still_path, 'w300')
            return (
              <li className="episode" key={episode.id}>
                <div className="episode-still">
                  {still ? <img src={still} alt="" loading="lazy" /> : <span aria-hidden="true">{episode.episode_number}</span>}
                </div>
                <div className="episode-info">
                  <h3>{episode.episode_number}. {episode.name || `Episode ${episode.episode_number}`}</h3>
                  <p className="episode-meta">
                    {[episode.air_date, episode.runtime ? `${episode.runtime}m` : null].filter(Boolean).join(' · ')}
                  </p>
                  {episode.overview && <p>{episode.overview}</p>}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
