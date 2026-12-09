// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthContext } from '../auth/authContext'
import { api } from '../services/api'

const sampleUrl = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'
const sample = { kind: 'sample', source_key: 'sample:flower', sample_url: sampleUrl }
const trailer = { kind: 'youtube', source_key: 'youtube:abcdefghijk', video_id: 'abcdefghijk', sample_url: sampleUrl }
let container
let root

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  document.querySelector('script[data-youtube-player-api]')?.remove()
  delete window.YT
  vi.restoreAllMocks()
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
})

function renderPlayer(path = '/player/movie/42', status = 'authenticated') {
  return act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider value={{ status, token: 'token-a', user: { id: 1 } }}>
          <App />
        </AuthContext.Provider>
      </MemoryRouter>,
    )
  })
}

function setup(stream, history = []) {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url.startsWith('/stream/')) {
      if (stream instanceof Error) throw stream
      return { data: stream }
    }
    if (url === '/history') return { data: history }
    return { data: [] }
  })
}

it('blocks playback without a subscription', async () => {
  const error = new Error('Forbidden')
  error.response = { status: 403 }
  setup(error)
  await renderPlayer()
  expect(container.textContent).toContain('Subscription required')
  expect(container.querySelector('video')).toBeNull()
  expect(container.querySelector('a[href="/subscription"]')).not.toBeNull()
})

it('resumes and saves HTML5 progress, and stops on subscription expiry', async () => {
  setup(sample, [{
    tmdb_id: 42, media_type: 'movie', source_key: 'sample:flower', position_seconds: 12, duration_seconds: 30,
  }])
  const post = vi.spyOn(api, 'post').mockResolvedValue({})
  await renderPlayer()
  const video = container.querySelector('video')
  expect(video.controls).toBe(true)
  expect(video.src).toBe(sampleUrl)
  Object.defineProperty(video, 'duration', { configurable: true, value: 30 })
  await act(async () => video.dispatchEvent(new Event('loadedmetadata')))
  expect(video.currentTime).toBe(12)
  await act(async () => video.dispatchEvent(new Event('play')))
  video.currentTime = 20
  await act(async () => video.dispatchEvent(new Event('pause')))
  expect(post).toHaveBeenLastCalledWith('/history', {
    tmdb_id: 42, media_type: 'movie', source_key: 'sample:flower', position_seconds: 20, duration_seconds: 30,
  }, expect.objectContaining({ headers: { Authorization: 'Bearer token-a' } }))
  post.mockRejectedValueOnce({ response: { status: 403 } })
  await act(async () => video.dispatchEvent(new Event('play')))
  expect(container.textContent).toContain('Subscription required')
  expect(container.querySelector('video')).toBeNull()
})

it('uses a TMDB trailer, tracks progress, and falls back when it cannot play', async () => {
  setup(trailer, [{
    tmdb_id: 42, media_type: 'tv', source_key: 'youtube:abcdefghijk', position_seconds: 12, duration_seconds: 60,
  }])
  const post = vi.spyOn(api, 'post').mockResolvedValue({})
  let events
  const player = {
    getCurrentTime: () => 17,
    getDuration: () => 60,
    seekTo: vi.fn(),
    destroy: vi.fn(),
  }
  window.YT = { Player: vi.fn(function (_target, options) {
    events = options.events
    return player
  }) }
  await renderPlayer('/player/tv/42')
  expect(window.YT.Player).toHaveBeenCalledOnce()
  await act(async () => events.onReady({ target: player }))
  expect(player.seekTo).toHaveBeenCalledWith(12, true)
  await act(async () => events.onStateChange({ data: 1, target: player }))
  expect(post).toHaveBeenCalledWith('/history', expect.objectContaining({
    media_type: 'tv', source_key: 'youtube:abcdefghijk', position_seconds: 17,
  }), expect.any(Object))
  await act(async () => events.onError())
  expect(container.textContent).toContain('trailer is unavailable')
  expect(container.querySelector('video').src).toBe(sampleUrl)
  expect(player.destroy).toHaveBeenCalledOnce()
})

it('shows save failures and retries without losing progress', async () => {
  setup(sample)
  const post = vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('network')).mockResolvedValue({})
  await renderPlayer()
  const video = container.querySelector('video')
  Object.defineProperty(video, 'duration', { configurable: true, value: 30 })
  video.currentTime = 8
  await act(async () => video.dispatchEvent(new Event('play')))
  expect(container.textContent).toContain('Unable to save viewing progress')
  const retry = [...container.querySelectorAll('button')].find((item) => item.textContent.includes('Try again'))
  await act(async () => retry.click())
  expect(post).toHaveBeenCalledTimes(2)
  expect(container.textContent).not.toContain('Unable to save viewing progress')
})

it('starts from the beginning and explains when the requested source has changed', async () => {
  setup(sample, [{
    tmdb_id: 42, media_type: 'movie', source_key: 'sample:flower', position_seconds: 12, duration_seconds: 30,
  }])
  await renderPlayer({ pathname: '/player/movie/42', state: { sourceKey: 'youtube:abcdefghijk' } })
  expect(container.textContent).toContain('previously watched video is unavailable')
  const video = container.querySelector('video')
  Object.defineProperty(video, 'duration', { configurable: true, value: 30 })
  await act(async () => video.dispatchEvent(new Event('loadedmetadata')))
  expect(video.currentTime).toBe(0)
})
