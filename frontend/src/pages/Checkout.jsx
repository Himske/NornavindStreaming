import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import { getPlans, getSubscription, requestError, subscribeToPlan } from '../services/subscription'

export default function Checkout() {
  const { planId } = useParams()
  const { token } = useAuth()
  const navigate = useNavigate()
  const [state, setState] = useState({ plan: null, loading: true, error: '' })
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [payError, setPayError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([getPlans(controller.signal), getSubscription(token, controller.signal)])
      .then(([plans, subscription]) => {
        if (controller.signal.aborted) return
        if (subscription) {
          setState({ plan: null, subscription, loading: false, error: '' })
          return
        }
        const plan = plans.find((item) => String(item.id) === planId)
        setState(plan ? { plan, loading: false, error: '' } : { plan: null, loading: false, error: 'Plan not found.' })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setState({ plan: null, loading: false, error: requestError(error, 'Unable to load the plan. Please try again.') })
      })
    return () => controller.abort()
  }, [planId, token, attempt])

  async function confirm() {
    setPayError('')
    setBusy(true)
    try {
      const result = await subscribeToPlan(token, state.plan.id)
      navigate('/payment-success', { replace: true, state: { result } })
    } catch (error) {
      setPayError(requestError(error, 'The simulated payment failed. Please try again.'))
      setBusy(false)
    }
  }

  const { plan } = state

  if (state.subscription) return <Navigate to="/subscription" replace />

  return (
    <section className="auth-page">
      <div className="auth-panel">
        <p className="eyebrow">CHECKOUT</p>
        <h1>Confirm your plan</h1>
        {state.loading ? <LoadingSpinner label="Loading plan..." />
          : state.error ? (
            <>
              <ErrorMessage message={state.error} onRetry={plan === null && state.error !== 'Plan not found.' ? () => {
                setState({ plan: null, loading: true, error: '' })
                setAttempt((value) => value + 1)
              } : undefined} />
              <p><Link to="/subscription">Back to plans</Link></p>
            </>
          ) : (
            <>
              <dl className="account-details">
                <dt>Plan</dt><dd>{plan.name}</dd>
                <dt>Quality</dt><dd>{plan.quality}</dd>
                <dt>Price</dt><dd>{plan.price} kr / {plan.duration_days} days</dd>
              </dl>
              <p className="simulated-notice" role="note">
                <strong>Simulated payment — test mode.</strong> No real payment is made and no card details are
                collected. Confirming records a test transaction and activates your subscription.
              </p>
              {payError && <p className="form-error" role="alert">{payError}</p>}
              <button type="button" className="primary-action" onClick={confirm} disabled={busy}>
                {busy ? 'Processing...' : `Confirm simulated payment (${plan.price} kr)`}
              </button>
              <p><Link className="hero-action hero-action-info" to="/subscription">Cancel</Link></p>
            </>
          )}
      </div>
    </section>
  )
}
