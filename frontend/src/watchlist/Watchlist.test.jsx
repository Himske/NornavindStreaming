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
  expect(container.querySelector('a[href="/player/movie/42"]')).not.toBeNull()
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

it('hides home playback and watchlist controls when signed out or checking the session', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [] }
    if (url === '/tv/popular') return { data: { results: [] } }
    return { data: { results: [{ id: 42, title: 'Film' }] } }
  })
  await renderApp('/')
  expect(container.querySelector('a[href="/player/movie/42"]')).not.toBeNull()
  expect(container.querySelector('[aria-label="Add Film to Watchlist"]')).not.toBeNull()
  for (const status of ['loading', 'anonymous']) {
    await renderApp('/', { status, user: null })
    expect(container.querySelector('a[href="/player/movie/42"]')).toBeNull()
    expect(container.querySelector('.watchlist-control')).toBeNull()
    expect(container.querySelector('a[href="/movie/42"]')).not.toBeNull()
  }
})

it('loads saved TV details and allows removal if details fail', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [{ id: 8, tmdb_id: 42, media_type: 'tv' }] }
    if (url === '/history') return { data: [] }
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

it('shows the subscription prompt when adding without an active subscription', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [] }
    if (url === '/movies/42/cast') return { data: { cast: [] } }
    return { data: { id: 42, title: 'Film' } }
  })
  const post = vi.spyOn(api, 'post').mockRejectedValue({ response: { status: 403 } })
  await renderApp('/movie/42')

  await act(async () => container.querySelector('[aria-label="Add Film to Watchlist"]').click())

  expect(post).toHaveBeenCalledOnce()
  expect(container.textContent).toContain('Subscription required')
  expect(container.textContent).toContain('An active subscription is required to add titles to your watchlist.')
  expect(container.querySelector('main a[href="/subscription"]').textContent).toBe('View plans')
})

it('shows saved details and clears a previous user’s list when the session changes', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/watchlist') {
      return { data: config.headers.Authorization === 'Bearer token-a'
        ? [{ id: 8, tmdb_id: 42, media_type: 'tv' }]
        : [] }
    }
    if (url === '/history') return { data: [] }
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
  let watchlistCalls = 0
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/history') return { data: [] }
    if (url === '/watchlist' && watchlistCalls++ === 0) throw new Error('offline')
    return { data: [] }
  })
  await renderApp('/watchlist')
  expect(container.textContent).toContain('Unable to load your watchlist.')
  await act(async () => container.querySelector('.retry-button').click())
  expect(container.textContent).toContain('Your watchlist is empty.')
  expect(get.mock.calls.filter(([url]) => url === '/watchlist')).toHaveLength(2)
})

const sampleUrl = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'
const movieHistory = {
  id: 1, tmdb_id: 42, media_type: 'movie', source_key: 'sample:flower',
  position_seconds: 12, duration_seconds: 30,
}

function mockHistory(entries, stream = {
  kind: 'sample', source_key: 'sample:flower', sample_url: sampleUrl,
}) {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [] }
    if (url === '/history') return { data: entries }
    if (url === '/movies/42') return { data: { id: 42, title: 'Film' } }
    if (url === '/tv/42') return { data: { id: 42, name: 'Show' } }
    if (url.startsWith('/stream/')) return { data: stream }
    throw new Error(`Unexpected request: ${url}`)
  })
}

it('shows latest history per title and lets viewers continue the recorded sample', async () => {
  mockHistory([
    movieHistory,
    { ...movieHistory, id: 2, source_key: 'youtube:abcdefghijk', position_seconds: 8 },
    { ...movieHistory, id: 3, media_type: 'tv', position_seconds: 30 },
  ], {
    kind: 'youtube', source_key: 'youtube:abcdefghijk', video_id: 'abcdefghijk', sample_url: sampleUrl,
  })
  await renderApp('/watchlist')
  expect(container.textContent).toContain('Watch history')
  expect(container.textContent).toContain('40% watched')
  expect(container.querySelectorAll('[aria-label="Continue watching Film"]')).toHaveLength(1)
  expect(container.querySelector('[aria-label="Continue watching Show"]')).toBeNull()
  expect(container.querySelector('[aria-label="Watch Show again"]')).not.toBeNull()
  await act(async () => container.querySelector('[aria-label="Continue watching Film"]').click())
  const video = container.querySelector('video')
  expect(video).not.toBeNull()
  Object.defineProperty(video, 'duration', { configurable: true, value: 30 })
  await act(async () => video.dispatchEvent(new Event('loadedmetadata')))
  expect(video.currentTime).toBe(12)
})

it('shows full progress when the final second is treated as completed', async () => {
  mockHistory([
    { ...movieHistory, position_seconds: 29.2 },
    { ...movieHistory, id: 2, media_type: 'tv', position_seconds: 28.9 },
  ])
  await renderApp('/watchlist')
  const completed = container.querySelector('[aria-label="Film progress"]')
  expect(completed.value).toBe(30)
  expect(completed.max).toBe(30)
  expect(completed.parentElement.textContent).toContain('100% watched')
  expect(container.querySelector('[aria-label="Continue watching Film"]')).toBeNull()
  expect(container.querySelector('[aria-label="Continue watching Show"]')).not.toBeNull()
  expect(container.querySelector('[aria-label="Show progress"]').value).toBe(28.9)
})

it('does not show 100% for resumable or unstarted history', async () => {
  mockHistory([
    { ...movieHistory, position_seconds: 2998.5, duration_seconds: 3000 },
    { ...movieHistory, id: 2, media_type: 'tv', position_seconds: 0 },
  ])
  await renderApp('/watchlist')
  expect(container.querySelector('[aria-label="Film progress"]').parentElement.textContent).toContain('99% watched')
  expect(container.querySelector('[aria-label="Continue watching Film"]')).not.toBeNull()
  expect(container.querySelector('[aria-label="Show progress"]').parentElement.textContent).toContain('0% watched')
  expect(container.querySelector('[aria-label="Continue watching Show"]')).toBeNull()
})

it('starts watch again from the beginning instead of restoring saved progress', async () => {
  mockHistory([movieHistory], {
    kind: 'youtube', source_key: 'youtube:abcdefghijk', video_id: 'abcdefghijk', sample_url: sampleUrl,
  })
  const post = vi.spyOn(api, 'post').mockResolvedValue({})
  await renderApp('/watchlist')
  await act(async () => container.querySelector('[aria-label="Watch Film again"]').click())
  const video = container.querySelector('video')
  Object.defineProperty(video, 'duration', { configurable: true, value: 30 })
  await act(async () => video.dispatchEvent(new Event('loadedmetadata')))
  expect(video.currentTime).toBe(0)
  await act(async () => video.dispatchEvent(new Event('play')))
  expect(post).toHaveBeenCalledWith('/history', expect.objectContaining({ position_seconds: 0 }), expect.anything())
})

it('shows history errors independently and retries failed title details', async () => {
  let historyCalls = 0
  let detailsCalls = 0
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/watchlist') return { data: [] }
    if (url === '/history') {
      if (historyCalls++ === 0) throw new Error('offline')
      return { data: [movieHistory] }
    }
    if (url === '/movies/42') {
      if (detailsCalls++ === 0) throw new Error('offline')
      return { data: { id: 42, title: 'Film' } }
    }
    throw new Error(`Unexpected request: ${url}`)
  })
  await renderApp('/watchlist')
  expect(container.textContent).toContain('Your watchlist is empty.')
  expect(container.textContent).toContain('Unable to load your watch history.')
  await act(async () => container.querySelector('.watch-history .retry-button').click())
  expect(container.textContent).toContain('Unable to load title details.')
  expect(container.querySelector('[aria-label="Watch movie 42 again"]')).not.toBeNull()
  await act(async () => container.querySelector('.history-detail-error button').click())
  expect(container.querySelector('[aria-label="Watch Film again"]')).not.toBeNull()
})

it('does not show the previous user’s history when the session changes', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/watchlist') return { data: [] }
    if (url === '/history') return { data: config.headers.Authorization === 'Bearer token-a' ? [movieHistory] : [] }
    if (url === '/movies/42') return { data: { id: 42, title: 'Film' } }
    throw new Error(`Unexpected request: ${url}`)
  })
  await renderApp('/watchlist')
  expect(container.querySelector('[aria-label="Watch Film again"]')).not.toBeNull()
  await renderApp('/watchlist', { status: 'authenticated', token: 'token-b', user: { id: 2 } })
  expect(container.querySelector('[aria-label="Watch Film again"]')).toBeNull()
  expect(container.textContent).toContain('You have not watched anything yet.')
})
