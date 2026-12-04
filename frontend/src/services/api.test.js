import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, getMovies, getTvShows, imageUrl } from './api'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('movie API', () => {
  it('uses the relative API base and returns movie results', async () => {
    const signal = new AbortController().signal
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { results: [{ id: 1, title: 'Movie' }] } })

    expect(api.getUri({ url: '/movies/trending' })).toBe('/api/movies/trending')
    await expect(getMovies('/movies/trending', signal)).resolves.toEqual([{ id: 1, title: 'Movie' }])
    expect(get).toHaveBeenCalledWith('/movies/trending', { signal })
  })

  it('rejects invalid responses and propagates request errors', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValueOnce({ data: {} })
      .mockResolvedValueOnce({ data: { results: [null] } })
      .mockRejectedValueOnce(new Error('Network error'))

    await expect(getMovies('/movies/popular')).rejects.toThrow('Invalid movie list response')
    await expect(getMovies('/movies/popular')).rejects.toThrow('Invalid movie list response')
    await expect(getMovies('/movies/popular')).rejects.toThrow('Network error')
    expect(get).toHaveBeenCalledTimes(3)
  })

  it('returns no image URL when an image is unavailable', () => {
    expect(imageUrl(null, 'w342')).toBeNull()
  })

  it('adapts TV show names and first air dates for movie cards', async () => {
    const show = { id: 2, name: 'A Show', first_air_date: '2024-01-02', poster_path: '/show.jpg' }
    vi.spyOn(api, 'get').mockResolvedValue({ data: { results: [show] } })

    await expect(getTvShows('/tv/popular')).resolves.toEqual([
      { ...show, title: 'A Show', release_date: '2024-01-02' },
    ])
  })

  it('rejects malformed TV results', async () => {
    const get = vi.spyOn(api, 'get')
      .mockResolvedValueOnce({ data: { results: [{ id: 2, name: 'A Show', first_air_date: 42 }] } })
      .mockResolvedValueOnce({ data: { results: [{ id: 2, title: 'Not a show' }] } })

    await expect(getTvShows('/tv/popular')).rejects.toThrow('Invalid TV show list response')
    await expect(getTvShows('/tv/popular')).rejects.toThrow('Invalid TV show list response')
    expect(get).toHaveBeenCalledTimes(2)
  })
})
