// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthContext } from '../auth/authContext'
import { api } from '../services/api'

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

function renderApp(path, auth = { status: 'authenticated', token: 'token-a', user: { id: 1 } }) {
  return act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider value={auth}><App /></AuthContext.Provider>
      </MemoryRouter>,
    )
  })
}

it('adds and removes a movie and updates every matching card', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [] }
    if (url === '/tv/popular') return { data: { results: [] } }
    return { data: { results: [{ id: 42, title: 'Film' }] } }
  })
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { id: 4, tmdb_id: 42, media_type: 'movie' } })
  const remove = vi.spyOn(api, 'delete').mockResolvedValue({})
  await renderApp('/')
  const add = container.querySelector('[aria-label="Add Film to Watchlist"]')
  expect(add).not.toBeNull()
  await act(async () => add.click())
  expect(post).toHaveBeenCalledWith('/watchlist', { tmdb_id: 42, media_type: 'movie' }, expect.objectContaining({
    headers: { Authorization: 'Bearer token-a' },
  }))
  expect(container.querySelectorAll('[aria-label="Remove Film from Watchlist"]')).toHaveLength(3)
  await act(async () => container.querySelector('[aria-label="Remove Film from Watchlist"]').click())
  expect(remove).toHaveBeenCalledWith('/watchlist/4', expect.anything())
  expect(container.querySelectorAll('[aria-label="Add Film to Watchlist"]')).toHaveLength(3)
})

it('loads saved TV details and allows removal if details fail', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [{ id: 8, tmdb_id: 42, media_type: 'tv' }] }
    if (url === '/tv/42') throw new Error('unavailable')
    throw new Error(`Unexpected request: ${url}`)
  })
  vi.spyOn(api, 'delete').mockResolvedValue({})
  await renderApp('/watchlist')
  expect(container.textContent).toContain('Unable to load tv 42.')
  await act(async () => container.querySelector('[aria-label="Remove tv 42 from Watchlist"]').click())
  expect(container.textContent).toContain('Your watchlist is empty.')
})

it('shows mutation errors without falsely marking the title saved', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [] }
    if (url === '/movies/42/cast') return { data: { cast: [] } }
    return { data: { id: 42, title: 'Film' } }
  })
  vi.spyOn(api, 'post').mockRejectedValue(new Error('offline'))
  await renderApp('/movie/42')
  await act(async () => container.querySelector('[aria-label="Add Film to Watchlist"]').click())
  expect(container.textContent).toContain('Unable to update your watchlist.')
  expect(container.querySelector('[aria-label="Add Film to Watchlist"]')).not.toBeNull()
})

it('shows saved details and clears a previous user’s list when the session changes', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/watchlist') {
      return { data: config.headers.Authorization === 'Bearer token-a'
        ? [{ id: 8, tmdb_id: 42, media_type: 'tv' }]
        : [] }
    }
    if (url === '/tv/42') return { data: { id: 42, name: 'Saved Show' } }
    throw new Error(`Unexpected request: ${url}`)
  })
  await renderApp('/watchlist')
  expect(container.textContent).toContain('Saved Show')
  expect(container.querySelector('a[href="/tv/42"]')).not.toBeNull()
  await renderApp('/watchlist', { status: 'authenticated', token: 'token-b', user: { id: 2 } })
  expect(container.textContent).toContain('Your watchlist is empty.')
  expect(container.textContent).not.toContain('Saved Show')
})

it('marks search results as saved by both media type and TMDB ID', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [{ id: 8, tmdb_id: 42, media_type: 'tv' }] }
    if (url === '/content/search') return { data: { results: [
      { id: 42, media_type: 'movie', title: 'Film' },
      { id: 42, media_type: 'tv', name: 'Show' },
      { id: 42, media_type: 'person', name: 'Actor' },
    ] } }
    throw new Error(`Unexpected request: ${url}`)
  })
  await renderApp('/search?q=test')
  expect(container.querySelector('[aria-label="Add Film to Watchlist"]')).not.toBeNull()
  expect(container.querySelector('[aria-label="Remove Show from Watchlist"]')).not.toBeNull()
  expect(container.querySelector('[aria-label="Add Actor to Watchlist"]')).toBeNull()
})

it('offers a retry when the saved list cannot be loaded', async () => {
  const get = vi.spyOn(api, 'get')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: [] })
  await renderApp('/watchlist')
  expect(container.textContent).toContain('Unable to load your watchlist.')
  await act(async () => container.querySelector('.retry-button').click())
  expect(container.textContent).toContain('Your watchlist is empty.')
  expect(get).toHaveBeenCalledTimes(2)
})
