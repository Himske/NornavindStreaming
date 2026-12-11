// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthContext } from '../auth/authContext'
import Navbar from '../components/Navbar'
import { api } from '../services/api'

let root
let container
const admin = { id: 1, username: 'admin', is_admin: true }
const users = [
  { id: 1, username: 'admin', email: 'admin@example.com', email_confirmed: true, is_admin: true },
  { id: 2, username: 'alice', email: 'alice@example.com', email_confirmed: true, is_admin: false },
]
const plan = { id: 1, name: 'Bronze', price: 79, quality: '720p', duration_days: 30 }
let total = users.length

beforeEach(() => {
  total = users.length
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

async function renderApp(path, user = admin) {
  await act(async () => {
    root.render(<MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={{ status: 'authenticated', token: 'token-a', user }}>
        <App />
      </AuthContext.Provider>
    </MemoryRouter>)
  })
}

function mockGet() {
  return vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/admin/users') return { data: users, headers: { 'x-total-count': String(total) } }
    if (url === '/plans') return { data: [plan] }
    if (url === '/watchlist') return { data: [] }
    throw new Error(`Unexpected request: ${url}`)
  })
}

it('denies the admin pages to regular users without requesting user data', async () => {
  const get = mockGet()
  await renderApp('/admin/users', { id: 2, username: 'alice', is_admin: false })
  expect(container.textContent).toContain('Admin access required')
  expect(get.mock.calls.some(([url]) => url === '/admin/users')).toBe(false)
  expect(container.querySelector('a[href="/admin/users"]')).toBeNull()
})

it('jumps to the last page of users', async () => {
  total = 120
  const get = mockGet()
  await renderApp('/admin/users')
  await act(async () => container.querySelector('[aria-label="Last page"]').click())
  expect(get).toHaveBeenLastCalledWith('/admin/users', expect.objectContaining({ params: { offset: 100, limit: 50 } }))
})

it('shows account, admin and log out in the username dropdown', async () => {
  mockGet()
  await renderApp('/watchlist')
  const links = () => [...container.querySelectorAll('.nav-links a')].map((a) => a.textContent)
  expect(links()).toEqual(['Home', 'Subscriptions', 'Watchlist'])
  expect([...container.querySelector('.navbar').children].map((element) => element.className))
    .toEqual(['brand', 'nav-links', 'search-bar', 'nav-links'])
  expect(container.querySelector('.user-menu-list')).toBeNull()
  await act(async () => container.querySelector('.user-menu-toggle').click())
  expect(container.querySelector('.user-menu-toggle').textContent).toContain('admin')
  expect([...container.querySelectorAll('.user-menu-list a, .user-menu-list button')].map((e) => e.textContent))
    .toEqual(['Account', 'Admin', 'Log out'])
})

it('shows public navigation and registration to signed-out users', async () => {
  await act(async () => {
    root.render(<MemoryRouter>
      <AuthContext.Provider value={{ status: 'anonymous', user: null }}>
        <Navbar />
      </AuthContext.Provider>
    </MemoryRouter>)
  })
  expect([...container.querySelectorAll('.nav-links a')].map((link) => [link.textContent, link.getAttribute('href')]))
    .toEqual([['Home', '/'], ['Subscriptions', '/subscription'], ['Sign in', '/login'], ['Register', '/register']])
  expect(container.querySelector('.user-menu')).toBeNull()
})

it('lists users and grants the admin role', async () => {
  mockGet()
  const put = vi.spyOn(api, 'put').mockResolvedValue({})
  await renderApp('/admin/users')
  expect(container.textContent).toContain('alice@example.com')
  await act(async () => container.querySelector('[aria-label="Grant admin to alice"]').click())
  expect(put).toHaveBeenCalledWith('/admin/users/2/admin', null, expect.objectContaining({
    headers: { Authorization: 'Bearer token-a' },
  }))
  expect(container.querySelector('[aria-label="Grant admin to alice"]')).toBeNull()
  expect(container.querySelectorAll('.admin-user-list li')[1].textContent).toContain('Admin')
})

it('shows grant errors without displaying a successful role change', async () => {
  mockGet()
  vi.spyOn(api, 'put').mockRejectedValue(new Error('offline'))
  await renderApp('/admin/users')
  await act(async () => container.querySelector('[aria-label="Grant admin to alice"]').click())
  expect(container.textContent).toContain('Unable to grant admin access')
  expect(container.querySelector('[aria-label="Grant admin to alice"]')).not.toBeNull()
})

it('edits a subscription plan and displays the saved result', async () => {
  mockGet()
  const put = vi.spyOn(api, 'put').mockResolvedValue({ data: { ...plan, price: 99 } })
  await renderApp('/admin/plans')
  const input = container.querySelector('input[name="price"]')
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  await act(async () => {
    setter.call(input, '99')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => container.querySelector('.admin-plan').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(put).toHaveBeenCalledWith('/admin/plans/1', {
    name: 'Bronze', price: 99, quality: '720p', duration_days: 30,
  }, expect.objectContaining({ headers: { Authorization: 'Bearer token-a' } }))
  expect(container.textContent).toContain('Plan saved.')
})

it('shows an error when saving a plan fails', async () => {
  mockGet()
  vi.spyOn(api, 'put').mockRejectedValue({ response: { data: { detail: 'Admin access required' } } })
  await renderApp('/admin/plans')
  await act(async () => container.querySelector('.admin-plan').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(container.textContent).toContain('Admin access required')
  expect(container.textContent).not.toContain('Plan saved.')
})
