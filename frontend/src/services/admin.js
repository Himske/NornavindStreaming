import { api } from './api'

const config = (token, signal) => ({ headers: { Authorization: `Bearer ${token}` }, signal })

export async function getAdminUsers(token, offset, signal) {
  const { data } = await api.get('/admin/users', { ...config(token, signal), params: { offset, limit: 50 } })
  if (!Array.isArray(data) || data.some((user) => (
    !Number.isInteger(user.id) || typeof user.username !== 'string' || typeof user.email !== 'string'
    || typeof user.is_admin !== 'boolean' || typeof user.email_confirmed !== 'boolean'
  ))) throw new Error('Invalid user list')
  return data
}

export async function grantAdmin(token, id) {
  await api.put(`/admin/users/${id}/admin`, null, config(token))
}

export async function updatePlan(token, id, plan) {
  const { data } = await api.put(`/admin/plans/${id}`, plan, config(token))
  if (!data || data.id !== id || typeof data.name !== 'string' || !Number.isInteger(data.price)
    || typeof data.quality !== 'string' || !Number.isInteger(data.duration_days)) {
    throw new Error('Invalid plan response')
  }
  return data
}
