import { Link } from 'react-router'
import { imageUrl } from '../services/api'

export default function MovieCard({ movie, linkToDetails = false }) {
  const poster = imageUrl(movie.poster_path, 'w342')
  const year = movie.release_date?.slice(0, 4)
  const content = (
    <>
      <div className="movie-poster">
        {poster
          ? <img src={poster} alt="" loading="lazy" />
          : <span>Poster unavailable</span>}
      </div>
      <h3>{movie.title}</h3>
      {year && <p>{year}</p>}
    </>
  )

  return (
    <article className="movie-card">
      {linkToDetails
        ? <Link className="movie-card-link" to={`/movie/${movie.id}`}>{content}</Link>
        : content}
    </article>
  )
}
