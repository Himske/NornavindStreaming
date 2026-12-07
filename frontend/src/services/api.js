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

export async function getPerson(id, signal) {
  const { data } = await api.get(`/people/${id}`, { signal })
  if (!data || typeof data.id !== 'number' || typeof data.name !== 'string') {
    throw new Error('Invalid person response')
  }
  return data
}

export async function getPersonCredits(id, signal) {
  const { data } = await api.get(`/people/${id}/credits`, { signal })
  if (!Array.isArray(data?.cast)) {
    throw new Error('Invalid credits response')
  }
  const seen = new Set()
  return data.cast
    .filter((item) => item && typeof item.id === 'number' && (item.media_type === 'movie' || item.media_type === 'tv'))
    .map((item) => ({
      id: item.id,
      mediaType: item.media_type,
      title: item.title || item.name || 'Untitled',
      date: item.release_date || item.first_air_date || '',
      character: item.character || '',
      poster_path: item.poster_path,
    }))
    .filter((item) => !seen.has(`${item.mediaType}-${item.id}`) && seen.add(`${item.mediaType}-${item.id}`))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
}

export async function searchContent(query, page, signal) {
  const { data } = await api.get('/content/search', { params: { q: query, page }, signal })
  if (!Array.isArray(data?.results)) {
    throw new Error('Invalid search response')
  }
  const results = data.results
    .filter((item) => item && typeof item.id === 'number' && ['movie', 'tv', 'person'].includes(item.media_type))
    .map((item) => ({
      id: item.id,
      mediaType: item.media_type,
      title: item.title || item.name || 'Untitled',
      date: item.release_date || item.first_air_date || '',
      image: item.media_type === 'person' ? item.profile_path : item.poster_path,
      subtitle: item.media_type === 'person' ? item.known_for_department || '' : '',
    }))
  return {
    results,
    page: typeof data.page === 'number' ? data.page : page,
    totalPages: typeof data.total_pages === 'number' ? Math.min(data.total_pages, 500) : 1,
  }
}

export async function getTvSeason(id, seasonNumber, signal) {
  const { data } = await api.get(`/tv/${id}/seasons/${seasonNumber}`, { signal })
  if (!Array.isArray(data?.episodes)) {
    throw new Error('Invalid season response')
  }
  return data.episodes.filter((episode) => episode && typeof episode.id === 'number')
}

export function imageUrl(path, size) {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null
}
