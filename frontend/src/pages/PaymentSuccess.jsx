import { useEffect } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'

const REDIRECT_DELAY_MS = 5000

export default function PaymentSuccess() {
  const result = useLocation().state?.result
  const navigate = useNavigate()

  useEffect(() => {
    if (!result) return undefined
    const timer = setTimeout(() => navigate('/', { replace: true }), REDIRECT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [result, navigate])

  if (!result) return <Navigate to="/subscription" replace />

  return (
    <section className="auth-page">
      <div className="auth-panel" role="status">
        <p className="eyebrow">PAYMENT SUCCESSFUL</p>
        <h1>You're all set</h1>
        <p>Your {result.plan.name} subscription ({result.plan.quality}) is active until {result.end_date}.</p>
        <p className="simulated-notice">
          Simulated test payment of {result.payment.amount} {result.payment.currency}. Reference: {result.payment.reference}
        </p>
        <p>Redirecting to the homepage...</p>
        <Link className="primary-action" to="/">Go to homepage now</Link>
      </div>
    </section>
  )
}
