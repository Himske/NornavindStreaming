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

const plans = [
  { id: 1, name: 'Bronze', price: 79, quality: '720p', duration_days: 30 },
  { id: 2, name: 'Silver', price: 119, quality: '1080p', duration_days: 30 },
  { id: 3, name: 'Gold', price: 159, quality: '4K', duration_days: 30 },
]
const active = { id: 9, plan: plans[0], start_date: '2026-12-01', end_date: '2026-12-31', status: 'active' }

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

function mockGet(subscription) {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/plans') return { data: plans }
    if (url === '/subscription') return { data: subscription }
    return { data: [] }
  })
}

function renderApp(path) {
  return act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider value={{ status: 'authenticated', token: 'token-a', user: { id: 1 } }}><App /></AuthContext.Provider>
      </MemoryRouter>,
    )
  })
}

const button = (text) => [...container.querySelectorAll('button')].find((item) => item.textContent.includes(text))

it('shows plan comparison, checks out with a simulated payment and shows success', async () => {
  mockGet(null)
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: {
      ...active, plan: plans[1], payment: { reference: 'ref-1', amount: 119, currency: 'SEK', is_simulated: true, status: 'simulated_success' },
    },
  })
  await renderApp('/subscription')
  expect(container.textContent).toContain('No active subscription')
  expect(container.textContent).toMatch(/79 kr.*720p.*119 kr.*1080p.*159 kr.*4K/)

  await act(async () => button('Select Silver').click())
  expect(container.textContent).toContain('Simulated payment')
  expect(container.querySelector('main input')).toBeNull()

  await act(async () => button('Confirm simulated payment').click())
  expect(post).toHaveBeenCalledWith(
    '/subscription', { plan_id: 2, simulated_payment: true }, { headers: { Authorization: 'Bearer token-a' } },
  )
  expect(container.textContent).toContain('Silver subscription (1080p) is active')
  expect(container.textContent).toContain('ref-1')
})

it('shows the active subscription and cancels it', async () => {
  mockGet(active)
  const remove = vi.spyOn(api, 'delete').mockResolvedValue({})
  await renderApp('/subscription')
  expect(container.textContent).toContain('Status: Active')
  expect(container.textContent).toContain('Your current plan')

  await act(async () => button('Cancel subscription').click())
  expect(remove).toHaveBeenCalledWith('/subscription', { headers: { Authorization: 'Bearer token-a' }, signal: undefined })
  expect(container.textContent).toContain('No active subscription')
})

it('shows an error when the simulated payment fails', async () => {
  mockGet(null)
  vi.spyOn(api, 'post').mockRejectedValue({ response: { data: { detail: 'Plan not found' } } })
  await renderApp('/checkout/3')
  await act(async () => button('Confirm simulated payment').click())
  expect(container.querySelector('[role="alert"]').textContent).toBe('Plan not found')
})
