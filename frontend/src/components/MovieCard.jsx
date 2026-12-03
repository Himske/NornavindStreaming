import { imageUrl } from '../services/api'

export default function MovieCard({ movie }) {
  const poster = imageUrl(movie.poster_path, 'w342')
  const year = movie.release_date?.slice(0, 4)

  return (
    <article className="movie-card">
      <div className="movie-poster">
        {poster
          ? <img src={poster} alt="" loading="lazy" />
          : <span>Poster unavailable</span>}
      </div>
      <h3>{movie.title}</h3>
      {year && <p>{year}</p>}
    </article>
  )
}
