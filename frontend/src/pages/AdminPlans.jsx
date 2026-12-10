import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import { updatePlan } from '../services/admin'
import { getPlans, requestError } from '../services/subscription'

function PlanForm({ plan, token }) {
  const [title, setTitle] = useState(plan.name)
  const [fields, setFields] = useState({
    name: plan.name, price: String(plan.price), quality: plan.quality, duration_days: String(plan.duration_days),
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  function change(event) {
    setSaved(false)
    setFields((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  async function submit(event) {
    event.preventDefault()
    const price = Number(fields.price)
    const duration = Number(fields.duration_days)
    if (!fields.name.trim() || !fields.quality.trim() || !/^\d+$/.test(fields.price)
      || !/^\d+$/.test(fields.duration_days) || !Number.isSafeInteger(price) || price > 1000000
      || !Number.isSafeInteger(duration) || duration < 1 || duration > 3650) {
      setError('Enter a name, quality, a whole price from 0 to 1000000, and a duration from 1 to 3650 days.')
      return
    }
    setError('')
    setSaved(false)
    setBusy(true)
    try {
      const result = await updatePlan(token, plan.id, {
        name: fields.name.trim(), price, quality: fields.quality.trim(), duration_days: duration,
      })
      setFields({ name: result.name, price: String(result.price), quality: result.quality, duration_days: String(result.duration_days) })
      setTitle(result.name)
      setSaved(true)
    } catch (requestFailure) {
      setError(requestError(requestFailure, 'Unable to save the plan. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="admin-plan auth-form" onSubmit={submit}>
      <h2>{title}</h2>
      <label>Name<input name="name" value={fields.name} onChange={change} maxLength={255} required /></label>
      <label>Price (kr)<input name="price" type="number" min="0" max="1000000" step="1" value={fields.price} onChange={change} required /></label>
      <label>Quality<input name="quality" value={fields.quality} onChange={change} maxLength={10} required /></label>
      <label>Duration (days)<input name="duration_days" type="number" min="1" max="3650" step="1" value={fields.duration_days} onChange={change} required /></label>
      {error && <ErrorMessage message={error} />}
      {saved && <p role="status">Plan saved.</p>}
      <button className="primary-action" type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save plan'}</button>
    </form>
  )
}

export default function AdminPlans() {
  const { token } = useAuth()
  const [state, setState] = useState({ loading: true, plans: [], error: '' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    getPlans(controller.signal)
      .then((plans) => {
        if (!controller.signal.aborted) setState({ loading: false, plans, error: '' })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ loading: false, plans: [], error: requestError(error, 'Unable to load plans. Please try again.') })
        }
      })
    return () => controller.abort()
  }, [attempt])

  return (
    <section className="admin-page">
      <p className="eyebrow">ADMINISTRATION</p>
      <h1>Edit subscription plans</h1>
      <nav className="admin-nav" aria-label="Administration"><Link to="/admin/users">Manage users</Link></nav>
      <p>Changes to plan details are also displayed on existing subscriptions. Existing end dates and recorded payments do not change.</p>
      {state.loading ? <LoadingSpinner label="Loading plans..." />
        : state.error ? <ErrorMessage message={state.error} onRetry={() => {
          setState((current) => ({ ...current, loading: true, error: '' }))
          setAttempt((value) => value + 1)
        }} />
          : <div className="admin-plan-grid">{state.plans.map((plan) => <PlanForm key={plan.id} plan={plan} token={token} />)}</div>}
    </section>
  )
}
