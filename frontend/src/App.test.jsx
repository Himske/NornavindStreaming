// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import AuthProvider from './auth/AuthProvider'
import { AuthContext } from './auth/authContext'
import { api } from './services/api'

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
  sessionStorage.clear()
  vi.restoreAllMocks()
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
})

it.each(['/account', '/subscription'])('logs out from %s and returns home', async (path) => {
  sessionStorage.setItem('nornavind.session', JSON.stringify({
    token: 'token', expiresAt: Date.now() + 60000,
  }))
  vi.spyOn(api, 'get').mockImplementation(async (endpoint) => {
    if (endpoint === '/auth/me') {
      return { data: { id: 1, username: 'alice', email: 'alice@example.com', email_confirmed: true } }
    }
    if (endpoint === '/subscription') return { data: null }
    if (endpoint === '/plans') return { data: [] }
    return { data: { results: [] } }
  })

  await act(async () => {
    root.render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>)
  })
  await act(async () => container.querySelector('.user-menu-toggle').click())
  await act(async () => container.querySelector('.user-menu-list button').click())

  expect(container.textContent).toContain('Stories worth staying in for.')
  expect(container.querySelector('a[href="/login"]')).not.toBeNull()
  expect(sessionStorage.getItem('nornavind.session')).toBeNull()
})

it('loads the new rows independently and retries a failed top-rated request', async () => {
  let topRatedAttempts = 0
  const get = vi.spyOn(api, 'get').mockImplementation(async (endpoint) => {
    if (endpoint === '/movies/top-rated' && ++topRatedAttempts === 1) {
      throw new Error('Network error')
    }
    if (endpoint === '/tv/popular') {
      return { data: { results: [{ id: 3, name: 'Popular Show', first_air_date: '2023-01-01' }] } }
    }
    return { data: { results: [{ id: 1, title: endpoint === '/movies/top-rated' ? 'Top Movie' : 'Movie' }] } }
  })

  await act(async () => {
    root.render(
      <MemoryRouter>
        <AuthContext.Provider value={{ status: 'anonymous' }}><App /></AuthContext.Provider>
      </MemoryRouter>,
    )
  })
  expect(container.querySelector('#popular-tv').textContent).toContain('Popular Show')
  expect(container.querySelector('#popular-tv').textContent).toContain('2023')
  expect(container.querySelector('#top-rated').textContent).toContain('Unable to load movies.')
  expect(container.querySelector('#trending').textContent).toContain('Movie')

  await act(async () => container.querySelector('#top-rated button').click())
  expect(container.querySelector('#top-rated').textContent).toContain('Top Movie')
  expect(get.mock.calls.filter(([url]) => url === '/movies/top-rated')).toHaveLength(2)
  expect(get.mock.calls.filter(([url]) => url === '/tv/popular')).toHaveLength(1)
})
