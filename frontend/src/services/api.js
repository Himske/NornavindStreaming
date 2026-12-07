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

export async function getTitleDetails(kind, id, signal) {
  const { data } = await api.get(`${kind === 'tv' ? '/tv' : '/movies'}/${id}`, { signal })
  const raw = kind === 'tv' && data
    ? {
      ...data,
      title: data.name,
      release_date: data.first_air_date,
      runtime: Array.isArray(data.episode_run_time) ? data.episode_run_time[0] : undefined,
    }
    : data
  if (!raw || typeof raw.id !== 'number' || typeof raw.title !== 'string') {
    throw new Error('Invalid details response')
  }
  return {
    ...raw,
    genres: Array.isArray(raw.genres) ? raw.genres : [],
  }
}

export async function getTitleCast(kind, id, signal) {
  const { data } = await api.get(`${kind === 'tv' ? '/tv' : '/movies'}/${id}/cast`, { signal })
  if (!Array.isArray(data?.cast)) {
    throw new Error('Invalid cast response')
  }
  return data.cast
}

export function imageUrl(path, size) {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null
}
