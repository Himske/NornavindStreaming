import { api } from './api'

export async function registerRequest(details) {
  const { data } = await api.post('/auth/register', details)
  return data
}

export async function confirmEmail(userId, token) {
  await api.post('/auth/confirm-email', { user_id: userId, token })
}

export async function loginRequest(credentials) {
  const { data } = await api.post('/auth/login', credentials)
  return data
}

export async function getCurrentUser(token, signal) {
  const { data } = await api.get('/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  if (!data || typeof data.id !== 'number' || typeof data.username !== 'string'
    || typeof data.email !== 'string' || data.email_confirmed !== true) {
    throw new Error('Invalid current user response.')
  }
  return data
}

export function authError(error, fallback) {
  return typeof error.response?.data?.detail === 'string' ? error.response.data.detail : fallback
}
