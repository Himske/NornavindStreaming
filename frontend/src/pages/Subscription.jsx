import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import { cancelSubscription, getPlans, getSubscription, requestError } from '../services/subscription'

export default function Subscription() {
  const { token } = useAuth()
  const navigate = useNavigate()
  const [state, setState] = useState({ plans: [], subscription: null, loading: true, error: '' })
  const [attempt, setAttempt] = useState(0)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([getPlans(controller.signal), getSubscription(token, controller.signal)])
      .then(([plans, subscription]) => {
        if (!controller.signal.aborted) setState({ plans, subscription, loading: false, error: '' })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ plans: [], subscription: null, loading: false, error: requestError(error, 'Unable to load subscription plans. Please try again.') })
        }
      })
    return () => controller.abort()
  }, [token, attempt])

  const retry = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    setAttempt((value) => value + 1)
  }, [])

  async function cancel() {
    setCancelError('')
    setCancelling(true)
    try {
      await cancelSubscription(token)
      setState((current) => ({ ...current, subscription: null }))
    } catch (error) {
      setCancelError(requestError(error, 'Unable to cancel your subscription. Please try again.'))
    } finally {
      setCancelling(false)
    }
  }

  const { plans, subscription } = state
  const currentPlanId = subscription?.plan.id

  return (
    <section className="subscription-page" aria-labelledby="subscription-heading">
      <p className="eyebrow">MEMBERSHIP</p>
      <h1 id="subscription-heading">Choose your plan</h1>
      {state.loading ? <LoadingSpinner label="Loading plans..." />
        : state.error ? <ErrorMessage message={state.error} onRetry={retry} />
          : (
            <>
              <div className="subscription-status" role="status">
                {subscription ? (
                  <>
                    <p><strong>Status: Active</strong> — {subscription.plan.name} ({subscription.plan.quality})</p>
                    <p>Renews until {subscription.end_date}</p>
                    <button type="button" className="retry-button" onClick={cancel} disabled={cancelling}>
                      {cancelling ? 'Cancelling...' : 'Cancel subscription'}
                    </button>
                    {cancelError && <p className="form-error" role="alert">{cancelError}</p>}
                  </>
                ) : <p><strong>Status: No active subscription</strong></p>}
              </div>
              <ul className="plan-grid">
                {plans.map((plan) => (
                  <li key={plan.id} className={`plan-card${plan.id === currentPlanId ? ' current' : ''}`}>
                    <h2>{plan.name}</h2>
                    <p className="plan-price">{plan.price} kr<span> / {plan.duration_days} days</span></p>
                    <dl>
                      <dt>Video quality</dt><dd>{plan.quality}</dd>
                    </dl>
                    {plan.id === currentPlanId
                      ? <p className="plan-current">Your current plan</p>
                      : (
                        <button type="button" className="primary-action" onClick={() => navigate(`/checkout/${plan.id}`)}>
                          {subscription ? `Switch to ${plan.name}` : `Select ${plan.name}`}
                        </button>
                      )}
                  </li>
                ))}
              </ul>
              <p className="row-state"><Link to="/account">Back to account</Link></p>
            </>
          )}
    </section>
  )
}
