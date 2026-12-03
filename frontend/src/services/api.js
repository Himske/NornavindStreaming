import axios from 'axios'

export const api = axios.create({ baseURL: '/api' })

export async function getMovies(endpoint, signal) {
  const { data } = await api.get(endpoint, { signal })
  if (!Array.isArray(data?.results) || data.results.some((movie) => (
    !movie || typeof movie.id !== 'number' || typeof movie.title !== 'string'
    || (movie.poster_path != null && typeof movie.poster_path !== 'string')
    || (movie.backdrop_path != null && typeof movie.backdrop_path !== 'string')
    || (movie.release_date != null && typeof movie.release_date !== 'string')
    || (movie.overview != null && typeof movie.overview !== 'string')
  ))) {
    throw new Error('Invalid movie list response')
  }
  return data.results
}

export function imageUrl(path, size) {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null
}
