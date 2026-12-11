import { useCallback, useEffect, useState } from 'react'
import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Button } from '@mui/material'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/authContext'
import ErrorMessage from '../components/ErrorMessage'
import LoadingSpinner from '../components/LoadingSpinner'
import { cancelSubscription, getPlans, getSubscription, requestError, schedulePlanChange } from '../services/subscription'

export default function Subscription() {
  const { status, token, error: sessionError, retry: retrySession } = useAuth()
  const navigate = useNavigate()
  const [state, setState] = useState({ plans: [], subscription: null, loading: true, error: '', sessionKey: null })
  const [attempt, setAttempt] = useState(0)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selectedPlan, setSelectedPlan] = useState(null)
  const [changing, setChanging] = useState(false)
  const [changeError, setChangeError] = useState('')
  const sessionKey = status === 'authenticated' ? token : status

  useEffect(() => {
    if (status !== 'authenticated' && status !== 'anonymous') return undefined
    const controller = new AbortController()
    Promise.all([
      getPlans(controller.signal),
      status === 'authenticated' ? getSubscription(token, controller.signal) : Promise.resolve(null),
    ])
      .then(([plans, subscription]) => {
        if (!controller.signal.aborted) setState({ plans, subscription, loading: false, error: '', sessionKey })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ plans: [], subscription: null, loading: false, sessionKey, error: requestError(error, 'Unable to load subscription plans. Please try again.') })
        }
      })
    return () => controller.abort()
  }, [status, token, sessionKey, attempt])

  const retry = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    setAttempt((value) => value + 1)
  }, [])

  async function cancel() {
    setCancelError('')
    setCancelling(true)
    try {
      await cancelSubscription(token)
      setState((current) => ({
        ...current,
        subscription: current.sessionKey === sessionKey && current.subscription
          ? { ...current.subscription, auto_renew: false, next_plan: null } : current.subscription,
      }))
    } catch (error) {
      setCancelError(requestError(error, 'Unable to cancel your subscription. Please try again.'))
    } finally {
      setCancelling(false)
    }
  }

  function choosePlan(plan) {
    if (status !== 'authenticated') {
      setDialogOpen(true)
    } else if (subscription) {
      setChangeError('')
      setSelectedPlan(plan)
    } else {
      navigate(`/checkout/${plan.id}`)
    }
  }

  async function confirmChange() {
    setChanging(true)
    setChangeError('')
    try {
      const updated = await schedulePlanChange(token, selectedPlan.id)
      setState((current) => current.sessionKey === sessionKey ? { ...current, subscription: updated } : current)
      setSelectedPlan(null)
    } catch (error) {
      setChangeError(requestError(error, 'Unable to schedule the plan change. Please try again.'))
    } finally {
      setChanging(false)
    }
  }

  const { plans, subscription } = state
  const currentPlanId = subscription?.plan.id
  const loading = status === 'loading' || state.loading || state.sessionKey !== sessionKey

  return (
    <section className="subscription-page" aria-labelledby="subscription-heading">
      <p className="eyebrow">MEMBERSHIP</p>
      <h1 id="subscription-heading">Choose your plan</h1>
      {status === 'error' ? <ErrorMessage message={sessionError} onRetry={retrySession} />
        : loading ? <LoadingSpinner label="Loading plans..." />
          : state.error ? <ErrorMessage message={state.error} onRetry={retry} />
            : (
              <>
                {status === 'authenticated' && (
                  <div className="subscription-status" role="status">
                    {subscription ? (
                      <>
                        <p><strong>Status: Active</strong> — {subscription.plan.name} ({subscription.plan.quality})</p>
                        <p>{subscription.auto_renew ? 'Renews after' : 'Active until'} {subscription.end_date}</p>
                        {subscription.next_plan && <p>Next renewal: {subscription.next_plan.name} ({subscription.next_plan.quality})</p>}
                        {subscription.auto_renew && <button type="button" className="retry-button" onClick={cancel} disabled={cancelling}>
                          {cancelling ? 'Cancelling...' : 'Cancel subscription'}
                        </button>}
                        {cancelError && <p className="form-error" role="alert">{cancelError}</p>}
                      </>
                    ) : <p><strong>Status: No active subscription</strong></p>}
                  </div>
                )}
                <ul className="plan-grid">
                  {plans.map((plan) => (
                    <li key={plan.id} className={`plan-card${plan.id === currentPlanId ? ' current' : ''}`}>
                      <h2>{plan.name}</h2>
                      <p className="plan-price">{plan.price} kr<span> / {plan.duration_days} days</span></p>
                      <dl>
                        <dt>Video quality</dt><dd>{plan.quality}</dd>
                      </dl>
                      {plan.id === currentPlanId
                        ? <>
                          <p className="plan-current">Your current plan</p>
                          {(subscription.next_plan || !subscription.auto_renew) && (
                            <button type="button" className="primary-action" disabled={cancelling}
                              onClick={() => choosePlan(plan)}>
                              {subscription.auto_renew ? `Keep ${plan.name}` : `Resume ${plan.name}`}
                            </button>
                          )}
                        </>
                        : (
                          plan.id === subscription?.next_plan?.id
                            ? <p className="plan-current">Selected for next renewal</p>
                            : <button type="button" className="primary-action" disabled={cancelling}
                              onClick={() => choosePlan(plan)}>
                              {subscription ? `Switch to ${plan.name}` : `Select ${plan.name}`}
                            </button>
                        )}
                    </li>
                  ))}
                </ul>
                <p className="row-state">Plans automatically renew unless cancelled before the expiration date.
                  Cancelled plans are not refunded and remain active until the expiration date.</p>
              </>
            )}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} aria-labelledby="plan-login-title">
        <DialogTitle id="plan-login-title">Sign in to choose a plan</DialogTitle>
        <DialogContent>
          <DialogContentText>You must be registered and logged in to choose a plan.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Close</Button>
          <Button component={Link} to="/register">Register</Button>
          <Button component={Link} to="/login" state={{ from: '/subscription' }}>Sign in</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(selectedPlan)} onClose={() => { if (!changing) setSelectedPlan(null) }}
        aria-labelledby="plan-change-title" aria-describedby="plan-change-description">
        <DialogTitle id="plan-change-title">Change your plan?</DialogTitle>
        <DialogContent>
          <DialogContentText id="plan-change-description">
            Your current {subscription?.plan.name} plan remains active until {subscription?.end_date}.
            {selectedPlan?.id === currentPlanId
              ? ` ${selectedPlan?.name} will continue at your next renewal.`
              : ` ${selectedPlan?.name} will start when your subscription renews.`}
            {' '}The simulated payment is recorded at renewal, not now, using the plan price at that time.
            {subscription && !subscription.auto_renew && ' Continuing will re-enable automatic renewal.'}
          </DialogContentText>
          {changeError && <p className="form-error" role="alert">{changeError}</p>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedPlan(null)} disabled={changing}>Cancel</Button>
          <Button onClick={confirmChange} disabled={changing}>{changing ? 'Saving...' : 'Continue'}</Button>
        </DialogActions>
      </Dialog>
    </section>
  )
}
