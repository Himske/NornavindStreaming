// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AuthProvider from './AuthProvider'
import { useAuth } from './authContext'
import { getCurrentUser, loginRequest } from '../services/auth'

vi.mock('../services/auth', () => ({
  getCurrentUser: vi.fn(),
  loginRequest: vi.fn(),
}))

const user = { id: 1, username: 'alice', email: 'alice@example.com', email_confirmed: true }
let container
let root
let auth

function Consumer() {
  const context = useAuth()
  useEffect(() => {
    auth = context
  }, [context])
  return <span>{context.status}</span>
}

async function mount() {
  root = createRoot(container)
  await act(async () => {
    root.render(<AuthProvider><Consumer /></AuthProvider>)
  })
}

async function unmount() {
  await act(async () => root.unmount())
  root = null
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  sessionStorage.clear()
  vi.resetAllMocks()
  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(async () => {
  if (root) await unmount()
  container.remove()
  sessionStorage.clear()
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
})

describe('authentication session', () => {
  it('revalidates a saved login after a refresh and removes it on logout', async () => {
    loginRequest.mockResolvedValue({ access_token: 'token', token_type: 'bearer', expires_in: 1800 })
    getCurrentUser.mockResolvedValue(user)
    await mount()
    expect(auth.status).toBe('anonymous')

    await act(async () => auth.login({ username: 'alice', password: 'password' }))
    expect(auth.user).toEqual(user)
    expect(sessionStorage.getItem('nornavind.session')).toContain('token')
    await unmount()
    await mount()
    expect(auth.status).toBe('authenticated')
    expect(auth.user).toEqual(user)
    expect(getCurrentUser).toHaveBeenCalledTimes(2)
    expect(getCurrentUser.mock.calls[1][0]).toBe('token')

    await act(async () => auth.logout())
    expect(auth.status).toBe('anonymous')
    expect(sessionStorage.getItem('nornavind.session')).toBeNull()
    await unmount()
    await mount()
    expect(auth.status).toBe('anonymous')
  })

  it('clears rejected or expired sessions without trusting saved user data', async () => {
    sessionStorage.setItem('nornavind.session', JSON.stringify({
      token: 'bad', expiresAt: Date.now() + 10000, status: 'authenticated', user,
    }))
    getCurrentUser.mockRejectedValue({ response: { status: 401 } })
    await mount()
    expect(auth.status).toBe('anonymous')
    expect(sessionStorage.getItem('nornavind.session')).toBeNull()
    await unmount()

    sessionStorage.setItem('nornavind.session', JSON.stringify({ token: 'expired', expiresAt: Date.now() - 1 }))
    getCurrentUser.mockClear()
    await mount()
    expect(auth.status).toBe('anonymous')
    expect(getCurrentUser).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('nornavind.session')).toBeNull()
  })

  it('preserves the token and offers retry if session restoration fails temporarily', async () => {
    sessionStorage.setItem('nornavind.session', JSON.stringify({ token: 'token', expiresAt: Date.now() + 10000 }))
    getCurrentUser.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce(user)
    await mount()
    expect(auth.status).toBe('error')
    expect(sessionStorage.getItem('nornavind.session')).not.toBeNull()

    await act(async () => auth.retry())
    expect(auth.status).toBe('authenticated')
    expect(auth.user).toEqual(user)
  })
})
