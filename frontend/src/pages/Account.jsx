import { Link } from 'react-router'
import { useAuth } from '../auth/authContext'

export default function Account() {
  const { user } = useAuth()
  return (
    <section className="auth-page">
      <div className="auth-panel">
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h1>Account</h1>
        <dl className="account-details">
          <dt>Username</dt><dd>{user.username}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
        </dl>
        <p><Link to="/subscription">Manage subscription</Link></p>
      </div>
    </section>
  )
}
