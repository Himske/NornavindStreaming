// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../services/api'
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

async function renderAt(path) {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>\n          <Route path="/movie/:movieId" element={<TitleDetails />} />\n          <Route path="/tv/:tvId" element={<TitleDetails kind="tv" />} />\n        </Routes>
      </MemoryRouter>,
    )
  })
}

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

it('shows a TV specific not found message', async () => {
  vi.spyOn(api, 'get').mockRejectedValue({ response: { status: 404 } })

  await renderAt('/tv/999')

  expect(container.textContent).toContain('TV show not found.')
})