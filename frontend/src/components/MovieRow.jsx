import ErrorMessage from './ErrorMessage'
import LoadingSpinner from './LoadingSpinner'
import MovieCard from './MovieCard'

export default function MovieRow({ id, title, movies, loading, error, retry, emptyMessage = 'No movies available right now.', linkToDetails = false }) {
  return (
    <section className="movie-row" id={id} aria-labelledby={`${id}-heading`}>
      <div className="row-heading">
        <h2 id={`${id}-heading`}>{title}</h2>
        {!loading && !error && movies.length > 0 && <span>Scroll to explore &rarr;</span>}
      </div>
      {loading ? (
        <LoadingSpinner label={`Loading ${title.toLowerCase()}...`} />
      ) : error ? (
        <ErrorMessage message={error} onRetry={retry} />
      ) : movies.length === 0 ? (
        <p className="row-state">{emptyMessage}</p>
      ) : (
        <div className="movie-carousel" tabIndex={0} role="region" aria-label={`${title} carousel`}>
          {movies.map((movie) => <MovieCard key={movie.id} movie={movie} linkToDetails={linkToDetails} />)}
        </div>
      )}
    </section>
  )
}
