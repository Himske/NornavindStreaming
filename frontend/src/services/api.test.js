import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, getMovies, imageUrl } from './api'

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
})
