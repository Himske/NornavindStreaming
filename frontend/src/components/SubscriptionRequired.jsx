import { Link } from 'react-router'

export default function SubscriptionRequired({ feature }) {
  return (
    <section className="player-page">
      <h1>Subscription required</h1>
      <p>An active subscription is required to {feature}.</p>
      <Link className="primary-action" to="/subscription">View plans</Link>
    </section>
  )
}
