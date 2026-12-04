import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import { confirmEmail, getCurrentUser, loginRequest, registerRequest } from './auth'

afterEach(() => vi.restoreAllMocks())

describe('authentication API', () => {
  it('sends registration, confirmation, and login requests to the auth endpoints', async () => {
    const post = vi.spyOn(api, 'post')
      .mockResolvedValueOnce({ data: { user: { id: 1 }, confirmation_token: 'confirmation' } })
      .mockResolvedValueOnce({ status: 204 })
      .mockResolvedValueOnce({ data: { access_token: 'token', token_type: 'bearer', expires_in: 1800 } })
    const details = { username: 'alice', email: 'alice@example.com', password: 'password' }
    const credentials = { username: 'alice', password: 'password' }

    await expect(registerRequest(details)).resolves.toMatchObject({ user: { id: 1 } })
    await confirmEmail(1, 'confirmation')
    await expect(loginRequest(credentials)).resolves.toMatchObject({ access_token: 'token' })
    expect(post).toHaveBeenNthCalledWith(1, '/auth/register', details)
    expect(post).toHaveBeenNthCalledWith(2, '/auth/confirm-email', { user_id: 1, token: 'confirmation' })
    expect(post).toHaveBeenNthCalledWith(3, '/auth/login', credentials)
  })

  it('sends the bearer token and rejects invalid or unconfirmed user responses', async () => {
    const user = { id: 1, username: 'alice', email: 'alice@example.com', email_confirmed: true }
    const get = vi.spyOn(api, 'get').mockResolvedValueOnce({ data: user })
      .mockResolvedValueOnce({ data: { ...user, email_confirmed: false } })
      .mockRejectedValueOnce(new Error('Unauthorized'))
    const signal = new AbortController().signal

    await expect(getCurrentUser('token', signal)).resolves.toEqual(user)
    expect(get).toHaveBeenCalledWith('/auth/me', { headers: { Authorization: 'Bearer token' }, signal })
    await expect(getCurrentUser('token')).rejects.toThrow('Invalid current user response.')
    await expect(getCurrentUser('token')).rejects.toThrow('Unauthorized')
  })
})
