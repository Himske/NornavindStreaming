import axios from 'axios'

export const api = axios.create({ baseURL: '/api' })

async function getTitles(endpoint, signal, type) {
  const { data } = await api.get(endpoint, { signal })
  if (!Array.isArray(data?.results)) {
    throw new Error(`Invalid ${type} list response`)
  }
  const titles = data.results.map((item) => (
    type === 'TV show' && item
      ? { ...item, title: item.name, release_date: item.first_air_date }
      : item
  ))
  if (titles.some((movie) => (
    !movie || typeof movie.id !== 'number' || typeof movie.title !== 'string'
    || (movie.poster_path != null && typeof movie.poster_path !== 'string')
    || (movie.backdrop_path != null && typeof movie.backdrop_path !== 'string')
    || (movie.release_date != null && typeof movie.release_date !== 'string')
    || (movie.overview != null && typeof movie.overview !== 'string')
  ))) {
    throw new Error(`Invalid ${type} list response`)
  }
  return titles
}

export function getMovies(endpoint, signal) {
  return getTitles(endpoint, signal, 'movie')
}

export function getTvShows(endpoint, signal) {
  return getTitles(endpoint, signal, 'TV show')
}

export async function getMovieDetails(id, signal) {
  const { data } = await api.get(`/movies/${id}`, { signal })
  if (!data || typeof data.id !== 'number' || typeof data.title !== 'string') {
    throw new Error('Invalid movie details response')
  }
  return {
    ...data,
    genres: Array.isArray(data.genres) ? data.genres : [],
  }
}

export async function getMovieCast(id, signal) {
  const { data } = await api.get(`/movies/${id}/cast`, { signal })
  if (!Array.isArray(data?.cast)) {
    throw new Error('Invalid movie cast response')
  }
  return data.cast
}

export function imageUrl(path, size) {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null
}
