// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../services/api'
import { AuthContext } from '../auth/authContext'
import WatchlistProvider from '../watchlist/WatchlistProvider'
import TitleDetails from './TitleDetails'

let root
let container

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
})

async function renderAt(path, status = 'anonymous') {
  await act(async () => {
    root.render(
      <AuthContext.Provider value={{ status, token: status === 'authenticated' ? 'test-token' : undefined }}><WatchlistProvider><MemoryRouter initialEntries={[path]}>
        <Routes>\n          <Route path="/movie/:movieId" element={<TitleDetails />} />\n          <Route path="/tv/:tvId" element={<TitleDetails kind="tv" />} />\n        </Routes>
      </MemoryRouter></WatchlistProvider></AuthContext.Provider>,
    )
  })
}

it.each([
  ['/movie/7', '/movies/7', 'movie', 'Seven'],
  ['/tv/7', '/tv/7', 'tv', 'Seven'],
])('shows play and watchlist controls only for signed-in users on %s', async (path, endpoint, kind, title) => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [] }
    if (url.endsWith('/cast')) return { data: { cast: [] } }
    if (url === endpoint) return { data: { id: 7, title, name: title } }
    throw new Error(`Unexpected request: ${url}`)
  })
  await renderAt(path)
  expect(container.querySelector(`a[href="/player/${kind}/7"]`)).toBeNull()
  expect(container.querySelector('.watchlist-control')).toBeNull()
  expect(container.textContent).toContain(title)
  await renderAt(path, 'authenticated')
  expect(container.querySelector(`a[href="/player/${kind}/7"]`)).not.toBeNull()
  expect(container.querySelector(`[aria-label="Add ${title} to Watchlist"]`)).not.toBeNull()
})

it('shows details, genres, rating and cast', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (endpoint) => (
    endpoint === '/movies/7/cast'
      ? { data: { cast: [{ id: 1, credit_id: 'a', name: 'Ann Actor', character: 'Hero' }] } }
      : { data: { id: 7, title: 'Seven', overview: 'A story.', vote_average: 8.26, vote_count: 10, genres: [{ id: 1, name: 'Drama' }], release_date: '2020-05-01', runtime: 125 } }
  ))

  await renderAt('/movie/7')

  const text = container.textContent
  expect(text).toContain('Seven')
  expect(text).toContain('A story.')
  expect(text).toContain('Drama')
  expect(text).toContain('8.3')
  expect(text).toContain('2h 5m')
  expect(text).toContain('Ann Actor')
  expect(text).toContain('Hero')
})

it('still shows the movie when the cast request fails', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (endpoint) => {
    if (endpoint.endsWith('/cast')) throw new Error('Network error')
    return { data: { id: 7, title: 'Seven' } }
  })

  await renderAt('/movie/7')

  expect(container.textContent).toContain('Seven')
  expect(container.textContent).toContain('Unable to load the cast.')
})

it('shows not found for a 404', async () => {
  vi.spyOn(api, 'get').mockRejectedValue({ response: { status: 404 } })

  await renderAt('/movie/999')

  expect(container.textContent).toContain('Movie not found.')
})

it('rejects a non-numeric id without requesting', async () => {
  const get = vi.spyOn(api, 'get')

  await renderAt('/movie/abc')

  expect(get).not.toHaveBeenCalled()
  expect(container.textContent).toContain('Movie not found')
})

it('shows TV show details with seasons and cast from the tv endpoints', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (endpoint) => (
    endpoint === '/tv/5/cast'
      ? { data: { cast: [{ id: 2, credit_id: 'b', name: 'Bo Star', character: 'Lead' }] } }
      : { data: { id: 5, name: 'Show Five', overview: 'Plot.', first_air_date: '2019-02-03', episode_run_time: [45], number_of_seasons: 2, number_of_episodes: 1, genres: [{ id: 3, name: 'Comedy' }] } }
  ))

  await renderAt('/tv/5')

  const text = container.textContent
  expect(get).toHaveBeenCalledWith('/tv/5', expect.anything())
  expect(text).toContain('Show Five')
  expect(text).toContain('2019')
  expect(text).toContain('45m')
  expect(text).toContain('2 seasons')
  expect(text).toContain('1 episode')
  expect(text).toContain('Comedy')
  expect(text).toContain('Bo Star')
})

it('lists seasons and episodes and loads another season on selection', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (endpoint) => {
    if (endpoint === '/tv/5/cast') return { data: { cast: [] } }
    if (endpoint === '/tv/5/seasons/1') {
      return { data: { episodes: [{ id: 11, episode_number: 1, name: 'Pilot', air_date: '2019-02-03', runtime: 44, overview: 'It begins.' }] } }
    }
    if (endpoint === '/tv/5/seasons/2') return { data: { episodes: [{ id: 21, episode_number: 1, name: 'Return' }] } }
    return {
      data: {
        id: 5,
        name: 'Show Five',
        seasons: [
          { season_number: 0, name: 'Specials', episode_count: 1 },
          { season_number: 1, name: 'Season 1', episode_count: 1 },
          { season_number: 2, name: 'Season 2', episode_count: 1 },
        ],
      },
    }
  })

  await renderAt('/tv/5')

  const select = container.querySelector('#season-select')
  expect(select.value).toBe('1')
  expect(container.textContent).toContain('Pilot')
  expect(container.textContent).toContain('It begins.')
  expect(container.textContent).toContain('44m')

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, '2')
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })

  expect(get).toHaveBeenCalledWith('/tv/5/seasons/2', expect.anything())
  expect(container.textContent).toContain('Return')
  expect(container.textContent).not.toContain('Pilot')
})

it('shows an episode error without hiding the show', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (endpoint) => {
    if (endpoint.includes('/seasons/')) throw new Error('Network error')
    if (endpoint.endsWith('/cast')) return { data: { cast: [] } }
    return { data: { id: 5, name: 'Show Five', seasons: [{ season_number: 1, name: 'Season 1' }] } }
  })

  await renderAt('/tv/5')

  expect(container.textContent).toContain('Show Five')
  expect(container.textContent).toContain('Unable to load the episodes.')
})

it('shows a TV specific not found message', async () => {
  vi.spyOn(api, 'get').mockRejectedValue({ response: { status: 404 } })

  await renderAt('/tv/999')

  expect(container.textContent).toContain('TV show not found.')
})