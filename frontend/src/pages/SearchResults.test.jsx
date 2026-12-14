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

async function renderAt(path) {
  await act(async () => {
    root.render(
      <AuthContext.Provider value={{ status: 'anonymous', user: null, logout: vi.fn() }}>
        <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
      </AuthContext.Provider>,
    )
  })
}

it('searches from the navbar and shows linked movie, TV and person results', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      page: 1,
      total_pages: 3,
      results: [
        { id: 1, media_type: 'movie', title: 'Batman', release_date: '2020-01-01' },
        { id: 2, media_type: 'tv', name: 'Bat Show', first_air_date: '2018-01-01' },
        { id: 3, media_type: 'person', name: 'Bat Person', known_for_department: 'Acting' },
      ],
    },
  })

  await renderAt('/search?q=bat')

  expect(get).toHaveBeenCalledWith('/content/search', expect.objectContaining({ params: { q: 'bat', page: 1 } }))
  expect(container.querySelector('#site-search').value).toBe('bat')
  expect(container.querySelector('a[href="/movie/1"]')).not.toBeNull()
  expect(container.querySelector('a[href="/tv/2"]')).not.toBeNull()
  expect(container.querySelector('a[href="/person/3"]')).not.toBeNull()
  expect(container.querySelector('.watchlist-control')).toBeNull()
  expect(container.textContent).not.toContain('Sign in to add to Watchlist')
  expect(container.textContent).toContain('Page 1 of 3')
})

it('navigates to the results when the navbar form is submitted', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { results: [] } })
  await renderAt('/login')
  const input = container.querySelector('#site-search')
  const submit = container.querySelector('.search-bar button')
  expect(submit.disabled).toBe(true)

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ' dune ')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => container.querySelector('.search-bar').requestSubmit())

  expect(get).toHaveBeenCalledWith('/content/search', expect.objectContaining({ params: { q: 'dune', page: 1 } }))
  expect(container.textContent).toContain('No results found')
})

it.each([19, 20])('retains all %i results on a paginated search page', async (count) => {
  const results = Array.from({ length: count }, (_, index) => ({
    id: index + 1, media_type: 'movie', title: `Film ${index + 1}`,
  }))
  vi.spyOn(api, 'get').mockResolvedValue({ data: { results, page: 1, total_pages: 3 } })
  await renderAt('/search?q=film')
  const links = [...container.querySelectorAll('.search-grid .movie-card-link')]
  expect(links.map((link) => link.getAttribute('href'))).toEqual(results.map((item) => `/movie/${item.id}`))
  expect(container.querySelector('[aria-label="Last page"]')).not.toBeNull()
})

it.each([1, 3, 4])('uses the centered layout for %i single-page results', async (count) => {
  const results = Array.from({ length: count }, (_, index) => ({
    id: index + 1, media_type: 'movie', title: `Film ${index + 1}`,
  }))
  vi.spyOn(api, 'get').mockResolvedValue({ data: { results, page: 1, total_pages: 1 } })
  await renderAt('/search?q=film')
  const grid = container.querySelector('.search-grid.search-results-balanced')
  expect(grid.querySelectorAll('.movie-card-link')).toHaveLength(count)
  expect(grid.style.getPropertyValue('--search-card-width')).not.toBe('')
  expect(container.querySelector('[aria-label="Search pages"]')).toBeNull()
})

it.each([[9, 'calc(1350px + 4rem)'], [10, 'calc(750px + 2rem)']])(
  'uses the expected row width for %i results',
  async (count, gridWidth) => {
    const results = Array.from({ length: count }, (_, index) => ({
      id: index + 1, media_type: 'movie', title: `Film ${index + 1}`,
    }))
    vi.spyOn(api, 'get').mockResolvedValue({ data: { results, page: 1, total_pages: 2 } })

    await renderAt('/search?q=film')

    expect(container.querySelector('.search-grid').style.getPropertyValue('--search-grid-width')).toBe(gridWidth)
  },
)

it('shows an error with retry when the search fails', async () => {
  vi.spyOn(api, 'get').mockRejectedValue(new Error('Network error'))

  await renderAt('/search?q=bat')

  expect(container.textContent).toContain('Unable to search right now.')
  expect(container.textContent).toContain('Try again')
})

it('does not request anything without a query', async () => {
  const get = vi.spyOn(api, 'get')

  await renderAt('/search')

  expect(get).not.toHaveBeenCalled()
  expect(container.textContent).toContain('Enter a title or a name')
})
