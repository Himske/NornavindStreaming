import { api } from './api'

const authConfig = (token, signal) => ({ headers: { Authorization: `Bearer ${token}` }, signal })

function validPlan(plan) {
  return plan && Number.isInteger(plan.id) && typeof plan.name === 'string' && Number.isInteger(plan.price)
    && typeof plan.quality === 'string' && Number.isInteger(plan.duration_days)
}

function validSubscription(data) {
  return data && validPlan(data.plan) && typeof data.end_date === 'string' && typeof data.start_date === 'string'
    && typeof data.auto_renew === 'boolean' && (data.next_plan === null || validPlan(data.next_plan))
}

export async function getPlans(signal) {
  const { data } = await api.get('/plans', { signal })
  if (!Array.isArray(data) || !data.every(validPlan)) throw new Error('Invalid plans response')
  return data
}

export async function getSubscription(token, signal) {
  const { data } = await api.get('/subscription', authConfig(token, signal))
  if (data === null) return null
  if (!validSubscription(data)) throw new Error('Invalid subscription response')
  return data
}

export async function schedulePlanChange(token, planId) {
  const { data } = await api.put('/subscription/plan', { plan_id: planId }, authConfig(token))
  if (!validSubscription(data)) throw new Error('Invalid subscription response')
  return data
}

// Simulated checkout: the backend records a test transaction. No card details are ever sent.
export async function subscribeToPlan(token, planId) {
  const { data } = await api.post('/subscription', { plan_id: planId, simulated_payment: true }, authConfig(token))
  if (!data || !validPlan(data.plan) || typeof data.payment?.reference !== 'string') {
    throw new Error('Invalid subscription response')
  }
  return data
}

export async function cancelSubscription(token) {
  await api.delete('/subscription', authConfig(token))
}

export function requestError(error, fallback) {
  const detail = error?.response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}
