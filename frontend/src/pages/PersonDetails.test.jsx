// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../services/api'
import { AuthContext } from '../auth/authContext'
import WatchlistProvider from '../watchlist/WatchlistProvider'
import PersonDetails from './PersonDetails'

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
      <AuthContext.Provider value={{ status: 'anonymous' }}><WatchlistProvider><MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/person/:personId" element={<PersonDetails />} /></Routes>
      </MemoryRouter></WatchlistProvider></AuthContext.Provider>,
    )
  })
}

it('shows biography and a deduplicated filmography sorted by newest', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (endpoint) => (
    endpoint === '/people/9/credits'
      ? {
        data: {
          cast: [
            { id: 1, media_type: 'movie', title: 'Old Film', release_date: '1999-01-01', character: 'A' },
            { id: 2, media_type: 'tv', name: 'New Show', first_air_date: '2022-05-05', character: 'B' },
            { id: 2, media_type: 'tv', name: 'New Show', first_air_date: '2022-05-05', character: 'B' },
          ],
        },
      }
      : { data: { id: 9, name: 'Ann Actor', biography: 'Born to act.', birthday: '1970-01-02', place_of_birth: 'Oslo', known_for_department: 'Acting' } }
  ))

  await renderAt('/person/9')

  const text = container.textContent
  expect(text).toContain('Ann Actor')
  expect(text).toContain('Born to act.')
  expect(text).toContain('1970-01-02, Oslo')
  expect(text.indexOf('New Show')).toBeLessThan(text.indexOf('Old Film'))
  expect(text.match(/New Show/g)).toHaveLength(1)
  expect(container.querySelector('a[href="/tv/2"]')).not.toBeNull()
  expect(container.querySelector('a[href="/movie/1"]')).not.toBeNull()
  expect(container.querySelector('.watchlist-control')).toBeNull()
})

it('still shows the biography when the filmography fails', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (endpoint) => {
    if (endpoint.endsWith('/credits')) throw new Error('Network error')
    return { data: { id: 9, name: 'Ann Actor' } }
  })

  await renderAt('/person/9')

  expect(container.textContent).toContain('No biography available.')
  expect(container.textContent).toContain('Unable to load the filmography.')
})

it('handles 404 and invalid ids', async () => {
  const get = vi.spyOn(api, 'get').mockRejectedValue({ response: { status: 404 } })
  await renderAt('/person/999')
  expect(container.textContent).toContain('Person not found.')

  get.mockClear()
  await renderAt('/person/abc')
  expect(get).not.toHaveBeenCalled()
})
