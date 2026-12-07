import { Link } from 'react-router'
import { imageUrl } from '../services/api'

export default function HeroBanner({ movie }) {
  const backdrop = imageUrl(movie?.backdrop_path, 'original')

  return (
    <section
      className="hero-banner"
      style={backdrop ? { backgroundImage: `url("${backdrop}")` } : undefined}
      aria-labelledby="hero-heading"
    >
      <div className="hero-content">
        <p className="eyebrow">{movie ? 'FEATURED MOVIE' : 'WELCOME TO NORNAVIND'}</p>
        <h1 id="hero-heading">{movie?.title || 'Stories worth staying in for.'}</h1>
        <p className="hero-description">
          {movie?.overview || 'Discover your next favorite movie, from the latest trending titles to timeless favorites.'}
        </p>
        {movie && (
          <>
            <div className="hero-actions">
              <button className="hero-action hero-action-play" type="button" disabled>Play</button>
              <Link className="hero-action hero-action-info" to={`/movie/${movie.id}`}>More info</Link>
            </div>
            <p className="hero-action-note">Playback coming soon.</p>
          </>
        )}
        <a className="primary-action" href="#browse">Explore movies <span aria-hidden="true">&nbsp;&rarr;</span></a>
      </div>
    </section>
  )
}
